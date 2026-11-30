begin;
select plan(13);

create temp table ids on commit drop as
select (select id from auth.users where email = 'learner@chasecare.local') as learner,
       (select id from auth.users where email = 'training@chasecare.local') as trainer;
grant select on ids to authenticated;

-- A practical course with one lesson, one knowledge check and one final question.
insert into public.courses (id, slug, title, status, online_enabled, pass_mark, practical_required, practical_description)
values ('00000000-0000-0000-0000-0000000e0001', 'test-practical-course', 'Test Practical Course', 'published', true, 100, true, 'CPR on a manikin');
insert into public.course_lessons (id, course_id, title, sort_order) values ('00000000-0000-0000-0000-0000000e0002', '00000000-0000-0000-0000-0000000e0001', 'Lesson one', 1);
insert into public.course_quiz_questions (course_id, lesson_id, question, options, correct_option, explanation, scenario)
values ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000e0002', 'Practice: what do you check first?', array['Danger', 'Lunch'], 0, 'Always check for danger first.', 'You find an older man on the floor.');
insert into public.course_quiz_questions (course_id, question, options, correct_option, explanation)
values ('00000000-0000-0000-0000-0000000e0001', 'Final: how many compressions?', array['30', '5'], 0, '30 compressions, then 2 breaths.');
insert into public.course_enrolments (id, course_id, user_id) select '00000000-0000-0000-0000-0000000e0003', '00000000-0000-0000-0000-0000000e0001', learner from ids;

-- ---------- The learner ----------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', (select learner from ids), 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is((select count(*)::int from public.course_quiz('00000000-0000-0000-0000-0000000e0001')), 1, 'the final assessment leaves out the lesson knowledge checks');
select is((select scenario from public.lesson_checks('00000000-0000-0000-0000-0000000e0002')), 'You find an older man on the floor.', 'knowledge checks come with their care scenario');
select is((select explanation from public.lesson_checks('00000000-0000-0000-0000-0000000e0002')), 'Always check for danger first.', 'and their explanation, for instant feedback');
select lives_ok($$ select public.complete_lesson('00000000-0000-0000-0000-0000000e0002') $$, 'finishing the lesson');

select is((select passed from public.submit_quiz('00000000-0000-0000-0000-0000000e0001', array[1])), false, 'a wrong answer fails');
select is((select explanation from public.quiz_review('00000000-0000-0000-0000-0000000e0001')), null, 'after a fail, the explanation (and answer) stay hidden');
select is((select is_correct from public.quiz_review('00000000-0000-0000-0000-0000000e0001')), false, 'but the learner sees which answers were wrong');

select results_eq($$ select passed, certificate_number is null, practical_pending from public.submit_quiz('00000000-0000-0000-0000-0000000e0001', array[0]) $$,
  $$ values (true, true, true) $$, 'passing the theory of a practical course gives no certificate yet');
select is((select explanation from public.quiz_review('00000000-0000-0000-0000-0000000e0001')), '30 compressions, then 2 breaths.', 'after a pass, explanations are shown');
select throws_ok($$ select public.record_practical('00000000-0000-0000-0000-0000000e0003', true) $$, '42501', null, 'learners cannot sign off their own practical');

-- ---------- The trainer ----------
select set_config('request.jwt.claims', json_build_object('sub', (select trainer from ids), 'role', 'authenticated', 'aal', 'aal2')::text, true);
select is((select public.record_practical('00000000-0000-0000-0000-0000000e0003', false, 'Needs more practice on hand position')), null, 'a "not yet" practical keeps the certificate back');
select isnt((select public.record_practical('00000000-0000-0000-0000-0000000e0003', true, 'Confident CPR')), null, 'signing off the practical issues the certificate');
reset role;
select is((select status from public.course_enrolments where id = '00000000-0000-0000-0000-0000000e0003'), 'completed', 'and completes the course');

select * from finish();
rollback;
