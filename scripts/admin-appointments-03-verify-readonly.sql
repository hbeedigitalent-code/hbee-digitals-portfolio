-- Consultation appointments -- VERIFY. READ ONLY: catalog facts and counts only, no personal data.
with checks as (
  select 'all three tables exist' as check_name,
         to_regclass('public.appointments') is not null and to_regclass('public.appointment_webhook_events') is not null
         and to_regclass('public.appointment_delivery_failures') is not null as ok
  union all
  select 'row level security is on for all three tables',
         (select count(*) = 3 and bool_and(relrowsecurity) from pg_class
           where oid in (to_regclass('public.appointments'), to_regclass('public.appointment_webhook_events'), to_regclass('public.appointment_delivery_failures')))
  union all
  select 'no policy exposes these tables',
         not exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('appointments', 'appointment_webhook_events', 'appointment_delivery_failures'))
  union all
  select 'anon and authenticated hold no table privilege',
         not exists (select 1 from information_schema.role_table_grants
                      where table_schema = 'public' and table_name in ('appointments', 'appointment_webhook_events', 'appointment_delivery_failures')
                        and grantee in ('anon', 'authenticated', 'PUBLIC'))
  union all
  select 'only the server may execute the four functions',
         (select bool_and(has_function_privilege('service_role', f, 'execute') and not has_function_privilege('anon', f, 'execute') and not has_function_privilege('authenticated', f, 'execute'))
            from unnest(array['public.apply_calendly_event(text, jsonb, timestamptz)', 'public.record_calendly_failure(text, text, text, text, text, timestamptz)',
                              'public.purge_expired_appointments(integer)', 'public.erase_appointment(uuid)']) as f)
  union all
  select 'the access probe was removed', not exists (select 1 from public.notifications where type = 'appointment_access_probe')
  union all
  select 'invitee URI is unique',
         exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'appointments' and indexdef ilike 'create unique index%calendly_invitee_uri%')
)
select case when ok then 'PASS' else 'FAIL' end as result, check_name from checks order by ok, check_name;

-- Operational view (run any time): deliveries whose notifications did not finish. Expect zero rows.
-- select event, change, attempts, received_at from public.appointment_webhook_events where state = 'received' order by received_at;
