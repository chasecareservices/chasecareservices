begin;
select plan(7);

create temp table ids on commit drop as
select (select id from auth.users where email = 'carer@chasecare.local') as carer,
       (select id from auth.users where email = 'carer2@chasecare.local') as carer2,
       (select id from auth.users where email = 'ops@chasecare.local') as ops;
grant select on ids to authenticated;

insert into public.care_clients (id, full_name) values ('00000000-0000-4000-8000-0000000000b1', 'Plan Client');
insert into public.care_assignments (client_id, worker_id) select '00000000-0000-4000-8000-0000000000b1', carer from ids;
insert into public.care_documents (id, client_id, drive_file_id, name, mime_type, size_bytes, category, uploaded_by)
select '00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000b1', 'drive-plan', 'Plan.pdf', 'application/pdf', 10, 'care_plan', ops from ids;
insert into public.care_documents (id, client_id, drive_file_id, name, mime_type, size_bytes, category, uploaded_by)
select '00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000000b1', 'drive-med', 'Hospital letter.pdf', 'application/pdf', 10, 'medical', ops from ids;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', (select carer from ids), 'role', 'authenticated')::text, true);
select is((select array_agg(name) from public.care_documents where client_id = '00000000-0000-4000-8000-0000000000b1'), array['Plan.pdf'],
  'the assigned caregiver sees the care plan document, not the medical letter');
select lives_ok($$ select public.confirm_care_plan_read('00000000-0000-4000-8000-0000000000b1') $$, 'and can confirm reading the care plan');
select is((select count(*)::int from public.care_plan_reads where client_id = '00000000-0000-4000-8000-0000000000b1'), 1, 'which is recorded');
select lives_ok($$ delete from public.care_documents where id = '00000000-0000-4000-8000-0000000000b2' $$, 'a delete by the caregiver is ignored (checked below)');

select set_config('request.jwt.claims', json_build_object('sub', (select carer2 from ids), 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.care_documents where client_id = '00000000-0000-4000-8000-0000000000b1'), 0, 'a caregiver not assigned to the client sees nothing');
select throws_ok($$ select public.confirm_care_plan_read('00000000-0000-4000-8000-0000000000b1') $$, '42501', null, 'and cannot confirm reading it');

reset role;
select is((select count(*)::int from public.care_documents where id = '00000000-0000-4000-8000-0000000000b2'), 1, 'the care plan document is still there');

select * from finish();
rollback;
