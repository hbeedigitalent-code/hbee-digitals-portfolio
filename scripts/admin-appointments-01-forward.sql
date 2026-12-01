-- =====================================================================================================================
-- Consultation appointments (Calendly Phase 02) -- FORWARD MIGRATION.  DRAFT -- NOT EXECUTED.  OWNER REVIEW ONLY.
--
-- Run admin-appointments-00-preflight-readonly.sql first and resolve every FAIL row.
--
-- WHAT THIS DOES (additive only):
--   * FIRST proves that browser roles (signed-out visitors and portal clients) cannot read Admin notifications, which
--     will carry appointment details. If any of them can, nothing is created;
--   * creates public.appointments            one row per Calendly invitee (booking), with Hbee's internal follow-up fields;
--   * creates public.appointment_webhook_events   one row per processed delivery, for idempotency (NO payload is stored);
--   * creates public.appointment_delivery_failures  signed deliveries that could not be processed, kept for recovery
--     (their content is removed once resolved, and after 30 days at the latest);
--   * creates public.apply_calendly_event()  the ONLY writer of Calendly-controlled booking state, atomic per invitee;
--   * creates the record_calendly_failure(), purge_expired_appointments() (12-month retention) and
--     erase_appointment() (deletion on request) functions;
--   * enables row level security on the new tables with NO policy and NO anon / authenticated grant: only the server's
--     service role reads or writes them. Admin screens go through routes that verify session, admin 2FA and membership.
--
-- WHAT THIS DOES NOT DO: no existing table, policy, grant, function or row is changed. The notification check inserts one
-- probe row and removes it again inside the same transaction. No Realtime policy (see 04).
-- Nothing is deleted by running this: retention acts only when the application calls purge_expired_appointments().
--
-- Idempotent: a second run changes nothing; an unexpected existing object of the same name aborts the transaction.
-- Rollback: admin-appointments-02-rollback.sql.   Verify: admin-appointments-03-verify-readonly.sql.
-- =====================================================================================================================
begin;

do $migration$
begin
  if to_regclass('public.appointments') is not null
     and coalesce(obj_description(to_regclass('public.appointments'), 'pg_class'), '') <> 'Hbee consultation appointments v1' then
    raise exception 'ABORT (nothing changed): public.appointments already exists and is not owned by this migration. Inspect it first.';
  end if;
  if to_regclass('public.appointment_webhook_events') is not null
     and coalesce(obj_description(to_regclass('public.appointment_webhook_events'), 'pg_class'), '') <> 'Hbee consultation appointments v1' then
    raise exception 'ABORT (nothing changed): public.appointment_webhook_events already exists and is not owned by this migration.';
  end if;
  if to_regclass('public.appointment_delivery_failures') is not null
     and coalesce(obj_description(to_regclass('public.appointment_delivery_failures'), 'pg_class'), '') <> 'Hbee consultation appointments v1' then
    raise exception 'ABORT (nothing changed): public.appointment_delivery_failures already exists and is not owned by this migration.';
  end if;
end
$migration$;

-- ── Gate: appointment details go into Admin notifications, so prove that no browser role can read those ──────────────
-- A behavioural check, whatever the policies say: one probe notification, shaped like a real Admin notification, is read
-- back as a signed-out visitor, as an unknown signed-in user and as every portal client who is not an admin.
do $gate$
declare
  v_probe uuid;
  v_user  uuid;
  v_role  text;
  v_seen  integer;
begin
  -- The probe below must not set anything off: only the verified updated_at trigger (UPDATE only) may exist. Same rule as
  -- the preflight.
  if exists (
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
                        || ' ?; ?return new ?; ?end ?;?$'))) then
    raise exception 'ABORT (nothing changed): public.notifications has a trigger that is not verified updated_at maintenance. Run the preflight and review its detail.';
  end if;

  insert into public.notifications (recipient_scope, recipient_id, type, title, message, link, entity_type, entity_id, idempotency_key, user_id, user_type, read)
  values ('admin', null, 'appointment_access_probe', 'Access check', 'Access check', null, 'appointment', null,
          'appointment_access_probe:' || gen_random_uuid()::text, null, 'admin', false)
  returning id into v_probe;

  for v_role, v_user in
    select 'anon', null::uuid
    union all select 'authenticated', gen_random_uuid()
    union all select 'authenticated', c.user_id from public.clients c
               where c.user_id is not null
                 and not exists (select 1 from public.admin_users a where a.user_id = c.user_id and a.is_active)
  loop
    perform set_config('request.jwt.claim.sub', coalesce(v_user::text, ''), true);
    perform set_config('request.jwt.claim.role', v_role, true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', v_role)::text, true);
    execute format('set local role %I', v_role);
    begin
      select count(*) into v_seen from public.notifications where id = v_probe;
    exception when insufficient_privilege then
      v_seen := 0;
    end;
    reset role;
    if v_seen > 0 then
      raise exception 'ABORT (nothing changed): the % role can read Admin notifications. Fix the policies on public.notifications first.', v_role;
    end if;
  end loop;

  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', '', true);
  perform set_config('request.jwt.claims', '', true);
  delete from public.notifications where id = v_probe;
end
$gate$;

create table if not exists public.appointments (
  id                            uuid primary key default gen_random_uuid(),
  -- Calendly-controlled booking data (written only by apply_calendly_event)
  calendly_invitee_uri          text not null unique check (calendly_invitee_uri ~ '^https://api\.calendly\.com/' and length(calendly_invitee_uri) <= 500),
  calendly_event_uri            text not null check (calendly_event_uri ~ '^https://api\.calendly\.com/' and length(calendly_event_uri) <= 500),
  status                        text not null default 'scheduled' check (status in ('scheduled', 'rescheduled', 'canceled')),
  event_name                    text check (length(event_name) <= 200),
  invitee_name                  text not null default '' check (length(invitee_name) <= 200),
  invitee_email                 text not null default '' check (length(invitee_email) <= 320),
  invitee_timezone              text check (length(invitee_timezone) <= 80),
  business_name                 text check (length(business_name) <= 200),
  website_url                   text check (length(website_url) <= 500),
  booking_answers               jsonb not null default '[]'::jsonb check (jsonb_typeof(booking_answers) = 'array' and length(booking_answers::text) <= 24000),
  starts_at                     timestamptz not null,
  ends_at                       timestamptz not null,
  location_type                 text check (length(location_type) <= 60),
  location_text                 text check (length(location_text) <= 500),
  meeting_url                   text check (meeting_url ~ '^https://[^[:space:]<>"'']+$' and length(meeting_url) <= 1000),
  reschedule_url                text check (reschedule_url ~ '^https://[^[:space:]<>"'']+$' and length(reschedule_url) <= 1000),
  cancel_url                    text check (cancel_url ~ '^https://[^[:space:]<>"'']+$' and length(cancel_url) <= 1000),
  rescheduled_from_invitee_uri  text check (length(rescheduled_from_invitee_uri) <= 500),
  rescheduled_to_invitee_uri    text check (length(rescheduled_to_invitee_uri) <= 500),
  canceled_at                   timestamptz,
  canceled_by                   text check (length(canceled_by) <= 200),
  canceler_type                 text check (length(canceler_type) <= 40),
  cancel_reason                 text check (length(cancel_reason) <= 1000),
  utm_source                    text check (length(utm_source) <= 120),
  utm_medium                    text check (length(utm_medium) <= 120),
  utm_campaign                  text check (length(utm_campaign) <= 120),
  utm_content                   text check (length(utm_content) <= 120),
  -- Hbee-managed consultation follow-up (never written by Calendly)
  outcome                       text not null default 'pending'
                                  check (outcome in ('pending', 'completed', 'no_show', 'follow_up', 'qualified', 'not_a_fit')),
  internal_notes                text not null default '' check (length(internal_notes) <= 5000),
  follow_up_on                  date,
  internal_updated_at           timestamptz,
  internal_updated_by           uuid,
  -- Retention: records are deleted 12 months after the call unless a documented, dated exception is in force.
  retention_hold_reason         text check (length(btrim(retention_hold_reason)) between 10 and 500),
  retention_hold_until          date,
  retention_hold_set_at         timestamptz,
  retention_hold_set_by         uuid,
  created_at                    timestamptz not null default now(),
  updated_at                    timestamptz not null default now(),
  constraint appointments_time_order check (ends_at > starts_at),
  constraint appointments_hold_complete check ((retention_hold_reason is null) = (retention_hold_until is null))
);

comment on table public.appointments is 'Hbee consultation appointments v1';

create index if not exists appointments_status_start_idx on public.appointments (status, starts_at);
create index if not exists appointments_status_end_idx on public.appointments (status, ends_at);
create index if not exists appointments_follow_up_idx on public.appointments (follow_up_on) where follow_up_on is not null;
create index if not exists appointments_email_idx on public.appointments (lower(invitee_email));
create index if not exists appointments_rescheduled_from_idx on public.appointments (rescheduled_from_invitee_uri) where rescheduled_from_invitee_uri is not null;
create index if not exists appointments_rescheduled_to_idx on public.appointments (rescheduled_to_invitee_uri) where rescheduled_to_invitee_uri is not null;
create index if not exists appointments_ends_idx on public.appointments (ends_at);

create table if not exists public.appointment_webhook_events (
  dedupe_key      text primary key check (length(dedupe_key) <= 600),
  event           text not null check (event in ('invitee.created', 'invitee.canceled')),
  appointment_id  uuid references public.appointments(id) on delete set null,
  change          text not null check (change in ('booked', 'rescheduled', 'canceled', 'none')),
  state           text not null default 'received' check (state in ('received', 'processed')),
  attempts        integer not null default 1,
  signed_at       timestamptz,
  received_at     timestamptz not null default now(),
  processed_at    timestamptz
);

comment on table public.appointment_webhook_events is 'Hbee consultation appointments v1';

create index if not exists appointment_webhook_events_pending_idx on public.appointment_webhook_events (received_at) where state = 'received';

-- Signed deliveries that could not be processed. The content is kept (server only) so processing can be repeated after a
-- fix; it is removed when the failure is resolved, and after 30 days at the latest.
create table if not exists public.appointment_delivery_failures (
  id                uuid primary key default gen_random_uuid(),
  delivery_hash     text not null unique check (delivery_hash ~ '^[0-9a-f]{64}$'),
  reason            text not null check (length(reason) <= 60),
  event             text check (length(event) <= 60),
  invitee_uri       text check (length(invitee_uri) <= 500),
  payload_base64    text check (length(payload_base64) <= 400000),
  signed_at         timestamptz,
  attempts          integer not null default 1,
  received_at       timestamptz not null default now(),
  last_received_at  timestamptz not null default now(),
  resolved_at       timestamptz,
  resolution        text check (resolution in ('processed', 'handled')),
  resolution_note   text check (length(resolution_note) <= 500),
  resolved_by       uuid,
  constraint appointment_failures_resolved_complete check ((resolved_at is null) = (resolution is null))
);

comment on table public.appointment_delivery_failures is 'Hbee consultation appointments v1';

create index if not exists appointment_delivery_failures_open_idx on public.appointment_delivery_failures (received_at) where resolved_at is null;

create or replace function public.appointments_touch_updated_at()
returns trigger language plpgsql security invoker set search_path = public, pg_temp
as $fn$
begin
  new.updated_at := now();
  return new;
end
$fn$;

drop trigger if exists appointments_touch_updated_at on public.appointments;
create trigger appointments_touch_updated_at before update on public.appointments
  for each row execute function public.appointments_touch_updated_at();

-- ---------------------------------------------------------------------------------------------------------------------
-- Applies one verified invitee.created / invitee.canceled delivery.
--
--   * Idempotent: one delivery per (event, invitee) changes data once. A repeat returns the first result.
--   * Order independent: 'canceled' and 'rescheduled' are final; a late 'created' never revives a booking.
--   * A reschedule (canceled old + created new, in either order) yields exactly ONE 'rescheduled' change.
-- Returns {duplicate, state, change, appointment_id}. The caller sends notifications, then marks the event processed.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.apply_calendly_event(p_event text, p_invitee jsonb, p_signed_at timestamptz)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $fn$
declare
  v_uri     text := p_invitee ->> 'invitee_uri';
  v_old     text := nullif(p_invitee ->> 'old_invitee_uri', '');
  v_new     text := nullif(p_invitee ->> 'new_invitee_uri', '');
  v_moved   boolean := coalesce((p_invitee ->> 'rescheduled')::boolean, false);
  v_key     text;
  v_lock    text;
  v_seen    public.appointment_webhook_events%rowtype;
  v_row     public.appointments%rowtype;
  v_found   boolean;
  v_prev    text;
  v_next    text;
  v_status  text;
  v_change  text := 'none';
  v_id      uuid;
begin
  if p_event not in ('invitee.created', 'invitee.canceled') or v_uri is null then
    raise exception 'apply_calendly_event: unsupported event' using errcode = '22023';
  end if;
  v_key := p_event || ':' || v_uri;

  -- Serialize deliveries that touch the same booking or its reschedule partner; sorted order prevents deadlocks.
  for v_lock in select distinct u from unnest(array[v_uri, v_old, v_new]) as u where u is not null order by u loop
    perform pg_advisory_xact_lock(hashtextextended(v_lock, 0));
  end loop;

  select * into v_seen from public.appointment_webhook_events where dedupe_key = v_key for update;
  if found then
    update public.appointment_webhook_events set attempts = attempts + 1 where dedupe_key = v_key;
    return jsonb_build_object('duplicate', true, 'state', v_seen.state, 'change', v_seen.change, 'appointment_id', v_seen.appointment_id);
  end if;

  select * into v_row from public.appointments where calendly_invitee_uri = v_uri for update;
  v_found := found;

  if p_event = 'invitee.created' then
    if v_found then
      -- Already known (its cancellation arrived first). Record the link only; never revive it.
      update public.appointments
         set rescheduled_from_invitee_uri = coalesce(rescheduled_from_invitee_uri, v_old)
       where id = v_row.id;
      v_id := v_row.id;
    else
      v_prev := coalesce(v_old, (select calendly_invitee_uri from public.appointments where rescheduled_to_invitee_uri = v_uri limit 1));
      -- A later booking already replaced this one (deliveries far out of order).
      v_next := (select calendly_invitee_uri from public.appointments where rescheduled_from_invitee_uri = v_uri limit 1);
      v_status := case when v_next is null then 'scheduled' else 'rescheduled' end;
    end if;
  else
    v_status := case when v_moved then 'rescheduled' else 'canceled' end;
    if v_found then
      if v_row.status = 'scheduled' or (v_row.status = 'canceled' and v_moved) then
        if not v_moved then v_change := 'canceled'; end if;
      else
        v_status := v_row.status;
      end if;
      update public.appointments
         set status = v_status,
             rescheduled_to_invitee_uri = coalesce(v_new, rescheduled_to_invitee_uri),
             canceled_at = coalesce((p_invitee ->> 'canceled_at')::timestamptz, canceled_at, now()),
             canceled_by = coalesce(p_invitee ->> 'canceled_by', canceled_by),
             canceler_type = coalesce(p_invitee ->> 'canceler_type', canceler_type),
             cancel_reason = coalesce(p_invitee ->> 'cancel_reason', cancel_reason)
       where id = v_row.id;
      v_id := v_row.id;
    else
      if not v_moved then v_change := 'canceled'; end if;
      v_prev := v_old;
      v_next := v_new;
    end if;
  end if;

  if not v_found then
    insert into public.appointments (
      calendly_invitee_uri, calendly_event_uri, status, event_name, invitee_name, invitee_email, invitee_timezone,
      business_name, website_url, booking_answers, starts_at, ends_at, location_type, location_text, meeting_url,
      reschedule_url, cancel_url, rescheduled_from_invitee_uri, rescheduled_to_invitee_uri,
      canceled_at, canceled_by, canceler_type, cancel_reason, utm_source, utm_medium, utm_campaign, utm_content)
    values (
      v_uri, p_invitee ->> 'event_uri', v_status, p_invitee ->> 'event_name',
      coalesce(p_invitee ->> 'name', ''), coalesce(p_invitee ->> 'email', ''), p_invitee ->> 'timezone',
      p_invitee ->> 'business_name', p_invitee ->> 'website_url', coalesce(p_invitee -> 'answers', '[]'::jsonb),
      (p_invitee ->> 'starts_at')::timestamptz, (p_invitee ->> 'ends_at')::timestamptz,
      p_invitee ->> 'location_type', p_invitee ->> 'location_text', p_invitee ->> 'meeting_url',
      p_invitee ->> 'reschedule_url', p_invitee ->> 'cancel_url', v_prev, v_next,
      case when p_event = 'invitee.canceled' then coalesce((p_invitee ->> 'canceled_at')::timestamptz, now()) end,
      p_invitee ->> 'canceled_by', p_invitee ->> 'canceler_type', p_invitee ->> 'cancel_reason',
      p_invitee ->> 'utm_source', p_invitee ->> 'utm_medium', p_invitee ->> 'utm_campaign', p_invitee ->> 'utm_content')
    returning id into v_id;

    if p_event = 'invitee.created' then
      if v_prev is not null then
        update public.appointments
           set status = 'rescheduled', rescheduled_to_invitee_uri = v_uri
         where calendly_invitee_uri = v_prev;
        if v_status = 'scheduled' then v_change := 'rescheduled'; end if;
      elsif v_status = 'scheduled' then
        v_change := 'booked';
      end if;
    end if;
  end if;

  -- The replacement may already be stored: link it back to the booking it replaced.
  if p_event = 'invitee.canceled' and v_new is not null then
    update public.appointments
       set rescheduled_from_invitee_uri = coalesce(rescheduled_from_invitee_uri, v_uri)
     where calendly_invitee_uri = v_new;
  end if;

  insert into public.appointment_webhook_events (dedupe_key, event, appointment_id, change, state, signed_at, processed_at)
  values (v_key, p_event, v_id, v_change,
          case when v_change = 'none' then 'processed' else 'received' end,
          p_signed_at,
          case when v_change = 'none' then now() end);

  return jsonb_build_object('duplicate', false,
                            'state', case when v_change = 'none' then 'processed' else 'received' end,
                            'change', v_change, 'appointment_id', v_id);
end
$fn$;

comment on function public.apply_calendly_event(text, jsonb, timestamptz) is 'Hbee consultation appointments v1';

-- ── a delivery that could not be processed: stored once per distinct body, repeats counted ──────────────────────────
create or replace function public.record_calendly_failure(
  p_hash text, p_reason text, p_event text, p_invitee_uri text, p_payload_base64 text, p_signed_at timestamptz)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $fn$
declare
  v_row public.appointment_delivery_failures%rowtype;
begin
  insert into public.appointment_delivery_failures (delivery_hash, reason, event, invitee_uri, payload_base64, signed_at)
  values (p_hash, p_reason, p_event, p_invitee_uri, p_payload_base64, p_signed_at)
  on conflict (delivery_hash) do update
    set attempts = public.appointment_delivery_failures.attempts + 1,
        last_received_at = now(),
        signed_at = excluded.signed_at
  returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'resolved', v_row.resolved_at is not null);
end
$fn$;

-- ── retention: 12 months after the scheduled call, unless a documented hold is in force ─────────────────────────────
create or replace function public.purge_expired_appointments(p_limit integer default 500)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $fn$
declare
  v_ids           uuid[];
  v_notifications integer := 0;
  v_deleted       integer := 0;
  v_cleared       integer := 0;
begin
  select coalesce(array_agg(x.id), '{}') into v_ids
    from (select id from public.appointments
           where ends_at < now() - interval '12 months'
             and (retention_hold_until is null or retention_hold_until < current_date)
           order by ends_at
           limit greatest(1, least(coalesce(p_limit, 500), 1000))
             for update skip locked) x;

  delete from public.notifications where entity_type = 'appointment' and entity_id = any (v_ids);
  get diagnostics v_notifications = row_count;
  delete from public.appointment_webhook_events where appointment_id = any (v_ids);
  delete from public.appointments where id = any (v_ids);
  get diagnostics v_deleted = row_count;

  -- Markers left behind by deletions on request: kept past any possible redelivery, then removed.
  delete from public.appointment_webhook_events where appointment_id is null and received_at < now() - interval '30 days';

  update public.appointment_delivery_failures set payload_base64 = null
   where payload_base64 is not null and received_at < now() - interval '30 days';
  get diagnostics v_cleared = row_count;
  delete from public.appointment_delivery_failures where received_at < now() - interval '12 months';

  return jsonb_build_object('deleted', v_deleted, 'notifications_deleted', v_notifications, 'failure_contents_cleared', v_cleared);
end
$fn$;

-- ── deletion on request. An upcoming call must be canceled in Calendly first, or Calendly would report it again. ────
create or replace function public.erase_appointment(p_id uuid)
returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $fn$
declare
  v_row public.appointments%rowtype;
begin
  select * into v_row from public.appointments where id = p_id for update;
  if not found then return 'not_found'; end if;
  if v_row.status = 'scheduled' and v_row.ends_at > now() then return 'upcoming'; end if;

  delete from public.notifications where entity_type = 'appointment' and entity_id = p_id;
  delete from public.appointment_delivery_failures where invitee_uri = v_row.calendly_invitee_uri;
  -- The delivery markers stay (they hold no contact details), so a late redelivery cannot recreate the record.
  delete from public.appointments where id = p_id;
  return 'deleted';
end
$fn$;

comment on function public.record_calendly_failure(text, text, text, text, text, timestamptz) is 'Hbee consultation appointments v1';
comment on function public.purge_expired_appointments(integer) is 'Hbee consultation appointments v1';
comment on function public.erase_appointment(uuid) is 'Hbee consultation appointments v1';

-- ── access: server only ───────────────────────────────────────────────────────────────────────────────────────────
alter table public.appointments enable row level security;
alter table public.appointment_webhook_events enable row level security;
alter table public.appointment_delivery_failures enable row level security;

revoke all on public.appointments from public, anon, authenticated;
revoke all on public.appointment_webhook_events from public, anon, authenticated;
revoke all on public.appointment_delivery_failures from public, anon, authenticated;
grant select, insert, update, delete on public.appointments to service_role;
grant select, insert, update, delete on public.appointment_webhook_events to service_role;
grant select, insert, update, delete on public.appointment_delivery_failures to service_role;

revoke all on function public.apply_calendly_event(text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.apply_calendly_event(text, jsonb, timestamptz) to service_role;
revoke all on function public.record_calendly_failure(text, text, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.record_calendly_failure(text, text, text, text, text, timestamptz) to service_role;
revoke all on function public.purge_expired_appointments(integer) from public, anon, authenticated;
grant execute on function public.purge_expired_appointments(integer) to service_role;
revoke all on function public.erase_appointment(uuid) from public, anon, authenticated;
grant execute on function public.erase_appointment(uuid) to service_role;
revoke all on function public.appointments_touch_updated_at() from public, anon, authenticated;

commit;
