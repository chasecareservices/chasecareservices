begin;
select plan(10);

create temp table ids on commit drop as
select (select id from auth.users where email = 'family@chasecare.local') as fam,
       (select id from auth.users where email = 'ops@chasecare.local') as ops,
       (select id from auth.users where email = 'editor@chasecare.local') as editor;
grant select on ids to authenticated;

insert into public.care_clients (id, full_name) values ('00000000-0000-4000-8000-0000000000c9', 'Family Location Client');
insert into public.care_clients (id, full_name) values ('00000000-0000-4000-8000-0000000000ca', 'Someone Else');
insert into public.care_family_links (client_id, user_id, relationship) select '00000000-0000-4000-8000-0000000000c9', fam, 'Child' from ids;
insert into public.care_documents (client_id, drive_file_id, name, mime_type, size_bytes, category, uploaded_by)
select '00000000-0000-4000-8000-0000000000c9', 'f-plan', 'Plan.pdf', 'application/pdf', 10, 'care_plan', ops from ids;
insert into public.care_documents (client_id, drive_file_id, name, mime_type, size_bytes, category, uploaded_by)
select '00000000-0000-4000-8000-0000000000c9', 'f-id', 'Ghana card.jpg', 'image/jpeg', 10, 'identity', ops from ids;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', (select fam from ids), 'role', 'authenticated')::text, true);
select is((select array_agg(name) from public.care_documents where client_id = '00000000-0000-4000-8000-0000000000c9'), array['Plan.pdf'],
  'the family sees the care plan document but not the ID document');
select is(public.family_submit_location('00000000-0000-4000-8000-0000000000c9', 'Blue gate, Spintex', 'GA-183-8164', 5.63, -0.11), 'saved',
  'with no location on record, the family''s location is saved straight away');
select is((select address || ' ' || digital_address || ' ' || home_lat from public.care_clients where id = '00000000-0000-4000-8000-0000000000c9'),
  'Blue gate, Spintex GA-183-8164 5.63', 'and is on the client record');
select is(public.family_submit_location('00000000-0000-4000-8000-0000000000c9', 'Green gate instead', null, null, null), 'sent',
  'a change to an existing location goes to the office');
select is((select address from public.care_clients where id = '00000000-0000-4000-8000-0000000000c9'), 'Blue gate, Spintex', 'without changing the record yet');
select throws_ok($$ select public.family_submit_location('00000000-0000-4000-8000-0000000000ca', 'x', null, null, null) $$, '42501', null,
  'a family member cannot set the location of someone else''s loved one');
select throws_ok($$ select public.family_submit_location('00000000-0000-4000-8000-0000000000c9', null, 'NOT-A-CODE', null, null) $$, '22023', null,
  'a badly written digital address is refused');

select set_config('request.jwt.claims', json_build_object('sub', (select editor from ids), 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok($$ select public.decide_location_request((select id from public.care_location_requests where status = 'pending' limit 1), true) $$, '42501', null,
  'staff without client access cannot approve');

select set_config('request.jwt.claims', json_build_object('sub', (select ops from ids), 'role', 'authenticated', 'aal', 'aal2')::text, true);
select lives_ok($$ select public.decide_location_request((select id from public.care_location_requests where client_id = '00000000-0000-4000-8000-0000000000c9' and status = 'pending'), true) $$,
  'the office approves the change');
select is((select address || ' ' || digital_address from public.care_clients where id = '00000000-0000-4000-8000-0000000000c9'), 'Green gate instead GA-183-8164',
  'which updates the address and keeps what wasn''t changed');

select * from finish();
rollback;
