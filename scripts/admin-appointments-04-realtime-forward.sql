-- =====================================================================================================================
-- Admin live notification signal -- FORWARD.  DRAFT -- NOT EXECUTED.  OWNER REVIEW ONLY.
--
-- Lets an ACTIVE admin receive Broadcast messages on the private channel 'admin:notifications'. The server sends an
-- EMPTY message there when an admin notification is created; the browser then re-reads through the protected API,
-- which still requires session + 2FA + active admin. So this policy exposes no notification content.
--
-- Receive only: no insert (send) policy is created, so no browser can publish to the channel.
-- Also in Supabase: Realtime settings -> turn OFF "Allow public access" so only private channels are accepted
-- (the application uses no public channel). Without this script the Admin keeps working by polling.
-- Rollback: admin-appointments-05-realtime-rollback.sql
-- =====================================================================================================================
begin;

do $migration$
begin
  if to_regclass('realtime.messages') is null then
    raise exception 'ABORT (nothing changed): realtime.messages does not exist on this project.';
  end if;
  if to_regclass('public.admin_users') is null then
    raise exception 'ABORT (nothing changed): public.admin_users does not exist.';
  end if;
end
$migration$;

drop policy if exists hbee_admin_notifications_receive on realtime.messages;
create policy hbee_admin_notifications_receive on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'admin:notifications'
    and exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()) and a.is_active)
  );

commit;

-- Verify (read only): one row, SELECT, role authenticated.
-- select policyname, cmd, roles from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'hbee_admin_notifications_receive';
