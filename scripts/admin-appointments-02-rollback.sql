-- =====================================================================================================================
-- Consultation appointments -- ROLLBACK.  DRAFT -- NOT EXECUTED.
--
-- DESTRUCTIVE: drops the appointment records and internal notes. It refuses to run while any appointment exists unless
-- you first state, in the same session:  set hbee.confirm_drop_appointments = 'yes';
-- Export what you need first. Delete the Calendly webhook subscription and roll back the application before running it.
-- Touches only objects created by admin-appointments-01-forward.sql (and the 04 policy if present: run 05 for that).
-- =====================================================================================================================
begin;

do $rollback$
declare v_rows bigint := 0;
begin
  if to_regclass('public.appointments') is not null then
    if coalesce(obj_description(to_regclass('public.appointments'), 'pg_class'), '') <> 'Hbee consultation appointments v1' then
      raise exception 'ABORT (nothing changed): public.appointments is not owned by this migration.';
    end if;
    execute 'select count(*) from public.appointments' into v_rows;
    if v_rows > 0 and coalesce(current_setting('hbee.confirm_drop_appointments', true), '') <> 'yes' then
      raise exception 'ABORT (nothing changed): % appointment row(s) exist. Export them, then set hbee.confirm_drop_appointments = ''yes''.', v_rows;
    end if;
  end if;
  if to_regclass('public.appointment_delivery_failures') is not null then
    execute 'select count(*) from public.appointment_delivery_failures where resolved_at is null' into v_rows;
    if v_rows > 0 and coalesce(current_setting('hbee.confirm_drop_appointments', true), '') <> 'yes' then
      raise exception 'ABORT (nothing changed): % unresolved booking delivery failure(s) exist. Resolve them, then set hbee.confirm_drop_appointments = ''yes''.', v_rows;
    end if;
  end if;
end
$rollback$;

drop function if exists public.apply_calendly_event(text, jsonb, timestamptz);
drop function if exists public.record_calendly_failure(text, text, text, text, text, timestamptz);
drop function if exists public.purge_expired_appointments(integer);
drop function if exists public.erase_appointment(uuid);
drop table if exists public.appointment_delivery_failures;
drop table if exists public.appointment_webhook_events;
drop table if exists public.appointments;
drop function if exists public.appointments_touch_updated_at();

commit;
