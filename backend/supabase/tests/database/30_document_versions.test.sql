begin;
select plan(8);

create temp table ids on commit drop as
select (select id from auth.users where email = 'ops@chasecare.local') as ops,
       (select id from auth.users where email = 'editor@chasecare.local') as editor,
       (select id from auth.users where email = 'carer@chasecare.local') as carer;
grant select on ids to authenticated;

insert into public.care_clients (id, full_name) values ('00000000-0000-4000-8000-0000000000a9', 'Document Client');
insert into public.care_documents (id, client_id, drive_file_id, name, mime_type, size_bytes, category, uploaded_by)
select '00000000-0000-4000-8000-0000000000aa', '00000000-0000-4000-8000-0000000000a9', 'drive-v1', 'Care plan.docx',
       'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 1000, 'care_plan', ops from ids;

set local role authenticated;

-- Staff without client access, and care workers, cannot change documents.
select set_config('request.jwt.claims', json_build_object('sub', (select editor from ids), 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok($$ select public.replace_document_file('00000000-0000-4000-8000-0000000000aa', 'drive-x', 'x.docx', 'text/plain', 10) $$,
  '42501', null, 'staff without client access cannot replace a document');
select set_config('request.jwt.claims', json_build_object('sub', (select carer from ids), 'role', 'authenticated')::text, true);
select throws_ok($$ select public.update_document_details('00000000-0000-4000-8000-0000000000aa', 'Hacked', 'other') $$,
  '42501', null, 'care workers cannot rename documents');

-- Office staff can edit, and the old file is kept.
select set_config('request.jwt.claims', json_build_object('sub', (select ops from ids), 'role', 'authenticated', 'aal', 'aal2')::text, true);
select lives_ok($$ select public.replace_document_file('00000000-0000-4000-8000-0000000000aa', 'drive-v2', 'Care plan.docx',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 1200) $$, 'office staff can save a new version');
select is((select drive_file_id from public.care_documents where id = '00000000-0000-4000-8000-0000000000aa'), 'drive-v2', 'the document now points to the new file');
select is((select array_agg(drive_file_id) from public.care_document_versions where document_id = '00000000-0000-4000-8000-0000000000aa'),
  array['drive-v1'], 'and the old file is kept as a previous version');
select lives_ok($$ select public.update_document_details('00000000-0000-4000-8000-0000000000aa', 'Care plan Dec.docx', 'assessment') $$, 'and rename it');
select is((select name || '|' || category from public.care_documents where id = '00000000-0000-4000-8000-0000000000aa'), 'Care plan Dec.docx|assessment', 'with the new name and category');

-- Nobody can write versions directly.
select throws_ok($$ insert into public.care_document_versions (document_id, drive_file_id, name, mime_type, size_bytes)
  values ('00000000-0000-4000-8000-0000000000aa', 'fake', 'fake', 'text/plain', 1) $$, '42501', null, 'versions can only be added by saving a document');

select * from finish();
rollback;
