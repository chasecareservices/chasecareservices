begin;
select plan(12);

create temp table ids on commit drop as
select (select id from auth.users where email = 'training@chasecare.local') as trainer_user,
       (select id from auth.users where email = 'editor@chasecare.local') as editor,
       (select id from public.courses where slug = 'first-aid') as course,
       (select id from public.courses where slug = 'dementia-care') as other_course;
grant select on ids to anon, authenticated;

-- Fixtures (as the database owner).
delete from public.course_registrations;
delete from public.course_sessions;
delete from public.course_trainers;
insert into public.team_members (id, kind, full_name, position, status) values
  ('00000000-0000-0000-0000-00000000a001', 'trainer', 'Grace Mensah', 'Lead trainer', 'published'),
  ('00000000-0000-0000-0000-00000000a002', 'trainer', 'Hidden Trainer', 'Trainer', 'draft');
insert into public.course_trainers (course_id, trainer_id) select course, '00000000-0000-0000-0000-00000000a001' from ids;
insert into public.course_trainers (course_id, trainer_id) select course, '00000000-0000-0000-0000-00000000a002' from ids;

-- ---------- Staff ----------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', (select trainer_user from ids), 'role', 'authenticated', 'aal', 'aal2')::text, true);
select lives_ok($$ insert into public.course_sessions (id, course_id, starts_on, places, location, trainer_id)
  select '00000000-0000-0000-0000-00000000b001', course, current_date + 14, 3, 'Accra training room', '00000000-0000-0000-0000-00000000a001' from ids $$,
  'the training coordinator can add a course date');
select lives_ok($$ insert into public.course_sessions (id, course_id, starts_on, status) select '00000000-0000-0000-0000-00000000b002', course, current_date + 30, 'cancelled' from ids $$,
  'and a cancelled one');
select lives_ok($$ insert into public.course_sessions (id, course_id, starts_on) select '00000000-0000-0000-0000-00000000b003', other_course, current_date + 10 from ids $$,
  'and a date for another course');

select set_config('request.jwt.claims', json_build_object('sub', (select editor from ids), 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok($$ insert into public.course_sessions (course_id, starts_on) select course, current_date + 5 from ids $$, '42501', null,
  'staff without academy access cannot add dates');

-- ---------- The public ----------
set local role anon;
select throws_ok($$ select count(*) from public.course_sessions $$, '42501', null, 'the public cannot read the dates table directly');
select is((select count(*)::int from public.course_dates((select course from ids))), 1, 'course pages list only open, upcoming dates');
select is((select places_left from public.course_dates((select course from ids))), 3, 'with the places left');
select is((select array_agg(full_name) from public.course_trainer_profiles((select course from ids))), array['Grace Mensah'], 'only published trainers are shown');

select lives_ok($$ select public.register_for_course((select course from ids), 'Akua Asante', true, email => 'akua@example.com',
  learner_type => 'organisation', group_size => 2, session => '00000000-0000-0000-0000-00000000b001') $$, 'registering for a date');
select is((select places_left from public.course_dates((select course from ids))), 1, 'takes places');
select throws_ok($$ select public.register_for_course((select course from ids), 'Kojo Badu', true, email => 'kojo@example.com',
  learner_type => 'organisation', group_size => 2, session => '00000000-0000-0000-0000-00000000b001') $$, '53400', null,
  'a date cannot be overbooked');
select throws_ok($$ select public.register_for_course((select course from ids), 'Esi Boateng', true, email => 'esi@example.com',
  session => '00000000-0000-0000-0000-00000000b003') $$, 'P0002', null, 'a date from another course is refused');

select * from finish();
rollback;
