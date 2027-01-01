-- GROWTH PROGRAMME ANSWERS v1 - FORWARD (additive). Run in the Supabase SQL Editor by the owner.
--
-- Adds exactly ONE optional column: public.contact_submissions.application_answers jsonb (no default, NULL allowed).
--   * Every existing row stays as it is, with NULL here. No UPDATE, no backfill, no table rewrite.
--   * Other public forms do not name the column, so they keep working unchanged.
--   * No grant, policy, trigger or function change: the table's existing RLS policies and table-level grants cover it.
--   * The application works before, during and after this: without the column it stores the same answers in `message`.
-- Safe to re-run. An existing column of another type stops the script and changes nothing.
-- ROLLBACK: scripts/growth-programme-answers-02-rollback.sql   VERIFY: scripts/growth-programme-answers-03-verify-readonly.sql
begin;

do $guard$
declare v_type text;
begin
  if to_regclass('public.contact_submissions') is null then
    raise exception 'public.contact_submissions does not exist';
  end if;
  select data_type into v_type from information_schema.columns
  where table_schema = 'public' and table_name = 'contact_submissions' and column_name = 'application_answers';
  if v_type is not null and v_type <> 'jsonb' then
    raise exception 'contact_submissions.application_answers already exists as % and needs review', v_type;
  end if;
end $guard$;

alter table public.contact_submissions add column if not exists application_answers jsonb;
comment on column public.contact_submissions.application_answers is 'Hbee growth programme answers v1: structured application answers, NULL for every other form';

commit;

-- Lets the API see the new column straight away.
notify pgrst, 'reload schema';
