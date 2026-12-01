begin;
select plan(19);

create temp table ids on commit drop as
select (select id from auth.users where email = 'carer@chasecare.local') as carer,
       (select id from auth.users where email = 'carer2@chasecare.local') as carer2,
       (select id from auth.users where email = 'ops@chasecare.local') as ops,
       (select id from auth.users where email = 'learner@chasecare.local') as learner,
       (select id from auth.users where email = 'training@chasecare.local') as trainer,
       (select id from public.courses where slug = 'care-beyond-care') as cbc,
       (select id from public.courses where slug = 'first-aid') as open_course;
grant select on ids to anon, authenticated;

-- Fixtures (as the database owner).
delete from public.course_registrations;
delete from public.job_openings;
update public.courses set status = 'published' where id = (select cbc from ids);
insert into public.care_clients (id, full_name, home_lat, home_lng, guardian_name, guardian_relationship)
values ('00000000-0000-4000-8000-0000000000f1', 'Arrival Client', 5.6037, -0.1870, 'Margaret Yeboah', 'Spouse');
insert into public.care_assignments (client_id, worker_id) select '00000000-0000-4000-8000-0000000000f1', carer from ids;
insert into public.care_shifts (id, client_id, worker_id, shift_date, start_time, end_time)
select '00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000f1', carer, (now() at time zone 'utc')::date, '00:00', '23:59' from ids;
insert into public.care_shifts (id, client_id, worker_id, shift_date, start_time, end_time)
select '00000000-0000-4000-8000-0000000000f3', '00000000-0000-4000-8000-0000000000f1', carer, (now() at time zone 'utc')::date + 1, '09:00', '11:00' from ids;
insert into public.job_openings (title, status) values ('Open caregiver job', 'published'), ('Draft job', 'draft');
insert into public.job_openings (title, status, closing_date) values ('Closed job', 'published', current_date - 1);
insert into public.course_links (course_id, whatsapp_group_url, materials_url)
select cbc, 'https://chat.whatsapp.com/AbCdEf', 'https://drive.google.com/x' from ids;
insert into public.course_enrolments (course_id, user_id) select open_course, learner from ids on conflict do nothing;
insert into public.course_links (course_id, whatsapp_group_url) select open_course, 'https://chat.whatsapp.com/Open' from ids;

-- ---------- Arrival check-in ----------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', (select carer2 from ids), 'role', 'authenticated')::text, true);
select throws_ok($$ select * from public.check_in_visit('00000000-0000-4000-8000-0000000000f2', 'captured', 5.6037, -0.1870, 10) $$,
  '42501', null, 'a care worker cannot check in to someone else''s visit');

select set_config('request.jwt.claims', json_build_object('sub', (select carer from ids), 'role', 'authenticated')::text, true);
select throws_ok($$ select * from public.check_in_visit('00000000-0000-4000-8000-0000000000f3', 'captured', 5.6037, -0.1870, 10) $$,
  '55000', null, 'or check in on another day');
select is((select distance_m from public.check_in_visit('00000000-0000-4000-8000-0000000000f2', 'captured', 5.6046, -0.1870, 12)), 100,
  'checking in records the distance from the home (about 100 m)');
select is((select arrival_status from public.care_shifts where id = '00000000-0000-4000-8000-0000000000f2'), 'captured', 'with the location');
select is((select distance_m from public.check_in_visit('00000000-0000-4000-8000-0000000000f2', 'denied')), 100,
  'checking in again keeps the first arrival');
select is((select visit_status from public.care_shift_status where id = '00000000-0000-4000-8000-0000000000f2'), 'in_progress',
  'the visit shows as happening');
select is((select guardian_name from public.care_clients where id = '00000000-0000-4000-8000-0000000000f1'), 'Margaret Yeboah',
  'the assigned care worker can see the patient''s guardian');

select set_config('request.jwt.claims', json_build_object('sub', (select ops from ids), 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok($$ update public.care_shifts set arrived_at = now() - interval '3 hours' where id = '00000000-0000-4000-8000-0000000000f2' $$,
  '42501', null, 'not even the office can change the arrival');
select lives_ok($$ update public.care_shifts set notes = 'Bring gloves' where id = '00000000-0000-4000-8000-0000000000f2' $$,
  'the office can still edit the visit');

-- ---------- Medication answers ----------
select set_config('request.jwt.claims', json_build_object('sub', (select carer from ids), 'role', 'authenticated')::text, true);
select lives_ok($$ insert into public.care_reports (client_id, worker_id, visit_date, mood, concern_level, summary, medication, location_status)
  select '00000000-0000-4000-8000-0000000000f1', carer, current_date, 'good', 'none', 'Good visit today.', 'taken', 'denied' from ids $$,
  'a daily log can say medication was taken');

-- ---------- Job vacancies ----------
reset role;
set local role anon;
select is((select array_agg(title) from public.job_openings), array['Open caregiver job'], 'the public sees only open, published jobs');
select throws_ok($$ insert into public.job_openings (title) values ('Spam') $$, '42501', null, 'and cannot add jobs');

-- ---------- Courses limited to professions ----------
select throws_ok($$ select public.register_for_course((select cbc from ids), 'Ama Owusu', true, email => 'ama@example.com') $$,
  '22023', 'This course is only for professional health workers and teachers', 'Care Beyond Care needs a profession');
select throws_ok($$ select public.register_for_course((select cbc from ids), 'Ama Owusu', true, email => 'ama@example.com', profession => 'student') $$,
  '22023', null, 'other professions are refused');
select lives_ok($$ select public.register_for_course((select cbc from ids), 'Ama Owusu', true, email => 'ama@example.com', profession => 'teacher') $$,
  'a teacher can register');
select lives_ok($$ select public.register_for_course((select open_course from ids), 'Kofi Mensah', true, email => 'kofi@example.com') $$,
  'open courses need no profession');
select throws_ok($$ select count(*) from public.course_links $$, '42501', null, 'the public cannot read course WhatsApp links');

-- ---------- Course links for learners ----------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', (select learner from ids), 'role', 'authenticated')::text, true);
select is((select whatsapp_group_url from public.my_course_links((select open_course from ids))), 'https://chat.whatsapp.com/Open',
  'an enrolled learner sees the course WhatsApp group');
select is((select count(*)::int from public.my_course_links((select cbc from ids))), 0, 'but not for courses they are not on');

select * from finish();
rollback;
