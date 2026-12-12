-- Assessment visits by link: no password, name entered by the assessor, sent to the office.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c3', 'ops@links.test');
insert into public.user_roles (user_id, role_key) values ('00000000-0000-0000-0000-0000000000c3', 'operations_manager');

insert into public.care_assessments (id, template_id, template_name, template_version, service, sections, person_name, visit_at, link_token, link_expires_at)
select '00000000-0000-4000-8000-0000000000c1', t.id, t.name, t.version, t.service, t.sections, 'Auntie Esi', now() + interval '1 day',
       'linkTokenForTestsOnly_0123456789abcd', now() + interval '7 days'
from public.assessment_templates t where t.kind = 'assessment' limit 1;
insert into public.care_assessments (id, template_id, template_name, template_version, service, sections, person_name, link_token, link_expires_at)
select '00000000-0000-4000-8000-0000000000c2', t.id, t.name, t.version, t.service, t.sections, 'Mr Boateng',
       'expiredTokenForTestsOnly_0123456789ab', now() - interval '1 minute'
from public.assessment_templates t where t.kind = 'assessment' limit 1;

select throws_ok($$ update public.care_assessments set link_token = 'short' where id = '00000000-0000-4000-8000-0000000000c1' $$,
  '23514', null, 'link codes must be long and random');

set local role anon;
select is((select person_name from public.assessment_by_link('linkTokenForTestsOnly_0123456789abcd')), 'Auntie Esi', 'the link opens the visit without signing in');
select is_empty($$ select * from public.assessment_by_link('wrongTokenForTestsOnly_0123456789abcd') $$, 'a wrong link opens nothing');
select is_empty($$ select * from public.assessment_by_link('expiredTokenForTestsOnly_0123456789ab') $$, 'an expired link opens nothing');
select throws_ok($$ select id from public.care_assessments $$, '42501', null, 'visitors still cannot read assessments directly');

select lives_ok($$ select public.save_assessment_by_link('linkTokenForTestsOnly_0123456789abcd', '{"q1": "Walks with a stick"}') $$, 'answers save as they go');
select throws_ok($$ select public.submit_assessment_by_link('linkTokenForTestsOnly_0123456789abcd', '', 'data:image/png;base64,AAAA') $$,
  '22023', null, 'the assessor must enter their name');
select throws_ok($$ select public.submit_assessment_by_link('linkTokenForTestsOnly_0123456789abcd', 'Nurse Abena Asante', '') $$,
  '22023', null, 'the assessor must sign');
select lives_ok($$ select public.submit_assessment_by_link('linkTokenForTestsOnly_0123456789abcd', 'Nurse Abena Asante', 'data:image/png;base64,AAAA') $$,
  'the assessor sends the form to the office');
select is_empty($$ select * from public.assessment_by_link('linkTokenForTestsOnly_0123456789abcd') $$, 'the link stops working once sent');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c3", "role": "authenticated", "aal": "aal2"}';
select results_eq($$ select status, assessor_name, answers->>'q1' from public.care_assessments where id = '00000000-0000-4000-8000-0000000000c1' $$,
  $$ values ('submitted'::text, 'Nurse Abena Asante'::text, 'Walks with a stick'::text) $$, 'the office sees it, with the name the assessor entered');
select is((select public.assessments_to_review()), (select count(*)::int from public.care_assessments where status = 'submitted'), 'it is counted as waiting for review');

select * from finish();
rollback;
