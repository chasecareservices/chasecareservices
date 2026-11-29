begin;
select plan(13);

create temp table ids on commit drop as
select (select id from auth.users where email = 'training@chasecare.local') as trainer,
       (select id from auth.users where email = 'editor@chasecare.local') as editor,
       (select id from public.courses where slug = 'first-aid') as published,
       (select id from public.courses where slug = 'care-beyond-care') as draft;
grant select on ids to anon, authenticated;
-- Start from no registrations (rolled back at the end).
delete from public.course_registrations;

-- ---------- The website form (no sign-in) ----------
set local role anon;
select isnt((select public.register_for_course((select published from ids), 'Ama Mensah', true, email => 'ama@example.com', phone => '+233 20 000 0000', whatsapp => true, learner_type => 'parent')), null,
  'anyone can register for a published course');
select throws_ok($$ select public.register_for_course((select published from ids), 'Ama Mensah', true, email => 'AMA@example.com') $$,
  '23505', 'You are already registered for this course', 'the same email cannot register twice for one course');
select throws_ok($$ select public.register_for_course((select draft from ids), 'Kofi Asare', true, email => 'kofi@example.com') $$,
  'P0002', null, 'a course that is not published cannot be registered for');
select throws_ok($$ select public.register_for_course((select published from ids), 'Kofi Asare', false, email => 'kofi@example.com') $$,
  '22023', 'Consent is required', 'consent is required');
select throws_ok($$ select public.register_for_course((select published from ids), 'Kofi Asare', true) $$,
  '22023', null, 'an email address or phone number is required');
select isnt((select public.register_for_course((select published from ids), 'Spam Bot', true, email => 'bot@example.com', website => 'http://spam')), null,
  'the spam trap pretends to succeed');
select lives_ok($$ select public.register_for_course((select published from ids), 'Grace Clinic', true, phone => '0244000000', learner_type => 'organisation', group_size => 12, attend_mode => 'online') $$,
  'an organisation can register a group by phone');
select throws_ok($$ select count(*) from public.course_registrations $$, '42501', null, 'the public cannot read registrations');

reset role;
select is((select count(*)::int from public.course_registrations where email = 'bot@example.com'), 0, 'nothing is saved from the spam trap');
select is((select attend_mode || '/' || group_size from public.course_registrations where organisation is null and phone = '0244000000'),
  'in_person/12', 'an in-person-only course is saved as in person');
select is((select group_size from public.course_registrations where email = 'ama@example.com'), 1, 'only organisations register more than one person');

-- ---------- Staff ----------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', (select trainer from ids), 'role', 'authenticated', 'aal', 'aal2')::text, true);
select is((select (public.course_registration_counts() ->> 'new')::int), 2, 'the training coordinator sees the new registrations');

select set_config('request.jwt.claims', json_build_object('sub', (select editor from ids), 'role', 'authenticated', 'aal', 'aal2')::text, true);
select is((select count(*)::int from public.course_registrations), 0, 'staff without academy access see no registrations');

select * from finish();
rollback;
