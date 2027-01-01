-- GROWTH PROGRAMME ANSWERS v1 - ROLLBACK. Run only if the owner decides to remove the column.
--
-- Drops ONLY public.contact_submissions.application_answers. No row is deleted, and every answer also remains as plain text in
-- `message`. The website does not need this to be rolled back: older code simply ignores the column.
begin;
alter table public.contact_submissions drop column if exists application_answers;
commit;

notify pgrst, 'reload schema';
