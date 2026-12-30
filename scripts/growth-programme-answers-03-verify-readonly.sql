-- GROWTH PROGRAMME ANSWERS v1 - VERIFY (read-only; shows no personal data).
select
  (select data_type || ', nullable ' || is_nullable from information_schema.columns
   where table_schema = 'public' and table_name = 'contact_submissions' and column_name = 'application_answers') as column_added,
  (select count(*) from public.contact_submissions) as all_rows,
  (select relrowsecurity from pg_class where oid = 'public.contact_submissions'::regclass) as rls_on,
  has_column_privilege('anon', 'public.contact_submissions', 'application_answers', 'select') as public_can_read,
  has_column_privilege('authenticated', 'public.contact_submissions', 'application_answers', 'select') as admin_can_read,
  has_column_privilege('service_role', 'public.contact_submissions', 'application_answers', 'insert') as website_can_save;
