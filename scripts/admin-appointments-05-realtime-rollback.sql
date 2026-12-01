-- Admin live notification signal -- ROLLBACK. Removes only the policy created by 04; the Admin falls back to polling.
-- If you turned off "Allow public access" in Realtime settings only for this feature, you may restore it.
begin;
drop policy if exists hbee_admin_notifications_receive on realtime.messages;
commit;
