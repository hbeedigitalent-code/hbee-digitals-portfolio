-- Consultation appointments -- PREFLIGHT. READ ONLY: selects catalog facts, changes nothing, reads no personal data.
-- Run in the Supabase SQL editor before admin-appointments-01-forward.sql. Resolve every FAIL row first.
with checks as (
  select 'appointments table is free or already ours' as check_name,
         to_regclass('public.appointments') is null
         or coalesce(obj_description(to_regclass('public.appointments'), 'pg_class'), '') = 'Hbee consultation appointments v1' as ok,
         '' as detail
  union all
  select 'webhook events table is free or already ours',
         to_regclass('public.appointment_webhook_events') is null
         or coalesce(obj_description(to_regclass('public.appointment_webhook_events'), 'pg_class'), '') = 'Hbee consultation appointments v1', ''
  union all
  select 'delivery failures table is free or already ours',
         to_regclass('public.appointment_delivery_failures') is null
         or coalesce(obj_description(to_regclass('public.appointment_delivery_failures'), 'pg_class'), '') = 'Hbee consultation appointments v1', ''
  union all
  -- Appointment details appear in Admin notifications. The forward script proves access by behaviour; these rows show why.
  select 'notifications has row level security on',
         coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.notifications')), false), ''
  union all
  select 'every browser read policy on notifications is limited to admins, the server or the owner of the row',
         not exists (
           select 1 from pg_policies p
            where p.schemaname = 'public' and p.tablename = 'notifications' and p.cmd in ('SELECT', 'ALL') and p.permissive = 'PERMISSIVE'
              and p.roles && array['public', 'anon', 'authenticated']::name[]
              and coalesce(p.qual, '') !~* 'admin_users|is_active_admin|service_role|current_client_id|auth[.]uid'),
         coalesce((select string_agg(policyname || ' [' || cmd || ' to ' || array_to_string(roles, ',') || ']: ' || coalesce(qual, '-'), ' | ' order by policyname)
                     from pg_policies where schemaname = 'public' and tablename = 'notifications'), 'no policies (server only)')
  union all
  select 'no view hands notifications to browser roles',
         not exists (
           select 1 from information_schema.view_table_usage u
             join information_schema.role_table_grants g on g.table_schema = u.view_schema and g.table_name = u.view_name
            where u.table_schema = 'public' and u.table_name = 'notifications' and g.grantee in ('anon', 'authenticated', 'PUBLIC')), ''
  union all
  -- The access check inserts and removes one probe row, so no unknown trigger may be able to react to it. One trigger is
  -- accepted, by name, and only if its live definition is plain updated_at maintenance: BEFORE UPDATE FOR EACH ROW (the
  -- probe never fires it), written in plpgsql, doing nothing but set new.updated_at to the current time and return the
  -- row. Anything else FAILs. The detail column shows every trigger and its function body for review.
  select 'notifications triggers are limited to verified updated_at maintenance (the access check inserts and removes one probe row)',
         not exists (
           select 1 from pg_trigger t
             join pg_proc p on p.oid = t.tgfoid
             join pg_language l on l.oid = p.prolang
            where t.tgrelid = to_regclass('public.notifications') and not t.tgisinternal
              and not (t.tgname = 'update_notifications_updated_at'
                       and t.tgtype = 19  -- 19 = row (1) + before (2) + update (16), and no other event
                       and l.lanname = 'plpgsql'
                       and btrim(regexp_replace(regexp_replace(regexp_replace(lower(p.prosrc), '/[*].*?[*]/', ' ', 'g'), '--[^\n]*', ' ', 'g'), '\s+', ' ', 'g'))
                           ~ ('^begin new[.]updated_at ?:?= ?'
                              || '(now[(][)]|current_timestamp|transaction_timestamp[(][)]|statement_timestamp[(][)]|clock_timestamp[(][)]'
                              || '|timezone[(] ?''utc''(::text)? ?, ?(now[(][)]|current_timestamp) ?[)]'
                              || '|[(]?(now[(][)]|current_timestamp) at time zone ''utc''(::text)?[)]?)'
                              || ' ?; ?return new ?; ?end ?;?$'))),
         coalesce((select string_agg(pg_get_triggerdef(t.oid) || '  =>  ' || regexp_replace(p.prosrc, '\s+', ' ', 'g'), ' | ' order by t.tgname)
                     from pg_trigger t join pg_proc p on p.oid = t.tgfoid
                    where t.tgrelid = to_regclass('public.notifications') and not t.tgisinternal), 'no triggers')
  union all
  select 'nothing blocks deleting notifications rows (retention deletes them)',
         not exists (select 1 from pg_constraint where contype = 'f' and confrelid = to_regclass('public.notifications') and confdeltype not in ('c', 'n')), ''
  union all
  select 'service_role may delete notifications',
         to_regclass('public.notifications') is not null and has_table_privilege('service_role', to_regclass('public.notifications'), 'delete'), ''
  union all
  select 'clients(user_id) and admin_users(user_id, is_active) exist',
         (select count(*) from information_schema.columns where table_schema = 'public'
           and ((table_name = 'clients' and column_name = 'user_id') or (table_name = 'admin_users' and column_name in ('user_id', 'is_active')))) = 3, ''
  union all
  select 'service_role exists', exists (select 1 from pg_roles where rolname = 'service_role'), ''
  union all
  select 'gen_random_uuid is available', to_regprocedure('gen_random_uuid()') is not null, ''
  union all
  -- The app writes admin notifications with new types (appointment_booked, appointment_rescheduled, appointment_canceled).
  select 'notifications table exists', to_regclass('public.notifications') is not null, ''
  union all
  select 'no CHECK constraint restricts notifications.type or entity_type',
         not exists (
           select 1 from pg_constraint c
            where c.conrelid = to_regclass('public.notifications') and c.contype = 'c'
              and pg_get_constraintdef(c.oid) ~* '\m(type|entity_type)\M'),
         coalesce((select string_agg(conname || ': ' || pg_get_constraintdef(oid), ' | ') from pg_constraint
                    where conrelid = to_regclass('public.notifications') and contype = 'c'), 'no check constraints')
  union all
  select 'notifications has a unique index on idempotency_key',
         exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'notifications'
                  and indexdef ilike 'create unique index%idempotency_key%'), ''
  union all
  select 'email outbox is present (email_events, claim_email_event, record_email_event_attempt)',
         to_regclass('public.email_events') is not null
         and exists (select 1 from pg_proc where proname = 'claim_email_event' and pronamespace = 'public'::regnamespace)
         and exists (select 1 from pg_proc where proname = 'record_email_event_attempt' and pronamespace = 'public'::regnamespace), ''
  union all
  -- Used to give overdue appointment emails another attempt when the next booking arrives.
  select 'email_events has event_key, status and next_attempt_at',
         (select count(*) from information_schema.columns
           where table_schema = 'public' and table_name = 'email_events' and column_name in ('event_key', 'status', 'next_attempt_at')) = 3, ''
  union all
  select 'no CHECK constraint restricts email_events.template_slug',
         not exists (select 1 from pg_constraint c where c.conrelid = to_regclass('public.email_events') and c.contype = 'c'
                      and pg_get_constraintdef(c.oid) ~* '\mtemplate_slug\M'), ''
)
select case when ok then 'PASS' else 'FAIL' end as result, check_name, detail from checks order by ok, check_name;
