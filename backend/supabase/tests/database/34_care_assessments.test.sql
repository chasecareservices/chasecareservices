-- Care assessments: templates, booking, the nurse fills in and submits, the office reviews.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'nurse@assess.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'ops@assess.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'other-nurse@assess.test'),
  ('00000000-0000-0000-0000-0000000000a4', 'editor@assess.test');
insert into public.user_roles (user_id, role_key) values
  ('00000000-0000-0000-0000-0000000000a1', 'worker'),
  ('00000000-0000-0000-0000-0000000000a2', 'operations_manager'),
  ('00000000-0000-0000-0000-0000000000a3', 'worker'),
  ('00000000-0000-0000-0000-0000000000a4', 'content_editor');
insert into public.worker_profiles (worker_id, does_assessments) values
  ('00000000-0000-0000-0000-0000000000a1', true), ('00000000-0000-0000-0000-0000000000a3', true);
update private.security_settings set require_staff_mfa = true;

-- Starter templates exist for each service.
select is((select count(distinct service)::int from public.assessment_templates where kind = 'assessment' and is_active and service in ('elderly', 'autism', 'disability', 'respite')), 4,
  'there is a starter assessment template for each of the four services');
select ok((select bool_and(private.valid_form_sections(sections)) from public.assessment_templates), 'the starter templates are well formed');

select ok(not private.valid_form_sections('[{"id": "s1", "title": "A", "questions": [{"id": "q1", "label": "Pick", "type": "choice"}]}]'),
  'a multiple-choice question needs options');
select ok(not private.valid_form_sections('[{"id": "s1", "title": "A", "questions": [{"id": "s1", "label": "X", "type": "short"}]}]'),
  'ids must be unique');
select ok(not private.valid_form_sections('[{"id": "s1", "title": "A", "questions": [{"id": "q1", "label": "X", "type": "html"}]}]'),
  'unknown question types are refused');

set local role authenticated;

-- Office edits a template: the version goes up only when the questions change.
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated", "aal": "aal2"}';
update public.assessment_templates set description = 'Changed' where name = 'Elderly Care Assessment';
select is((select version from public.assessment_templates where name = 'Elderly Care Assessment'), 1, 'changing the description keeps the version');
update public.assessment_templates
   set sections = '[{"id": "s1", "title": "About", "questions": [{"id": "q1", "label": "Name", "type": "short", "required": true}, {"id": "q2", "label": "Mobility", "type": "choice", "options": ["Walks", "Wheelchair"]}]}]'
 where name = 'Elderly Care Assessment';
select is((select version from public.assessment_templates where name = 'Elderly Care Assessment'), 2, 'changing the questions makes a new version');

-- Office books an assessment with the nurse (questions copied in).
select lives_ok($$
  insert into public.care_assessments (id, template_id, template_name, template_version, service, sections, person_name, assessor_id, visit_at)
  select '00000000-0000-4000-8000-0000000000e1', t.id, t.name, t.version, t.service, t.sections, 'Auntie Akosua', '00000000-0000-0000-0000-0000000000a1', now() + interval '1 day'
  from public.assessment_templates t where t.name = 'Elderly Care Assessment' $$, 'the office can book an assessment');

-- Other staff (content editor) cannot see assessments or templates.
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a4", "role": "authenticated", "aal": "aal2"}';
select is_empty($$ select id from public.care_assessments $$, 'content editors cannot see assessments');
select is_empty($$ select id from public.assessment_templates $$, 'content editors cannot see templates');

-- Another nurse sees nothing and cannot save.
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a3", "role": "authenticated", "aal": "aal1"}';
select is_empty($$ select id from public.care_assessments $$, 'a nurse cannot see someone else''s assessment');
select throws_ok($$ select public.save_assessment_answers('00000000-0000-4000-8000-0000000000e1', '{"q1": "x"}') $$, '42501', null,
  'a nurse cannot fill in someone else''s assessment');

-- The assigned nurse fills it in, cannot edit the table directly, and submits with a signature.
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal1"}';
select results_eq($$ select person_name from public.my_assessments() $$, array['Auntie Akosua'], 'the nurse sees her assessment in the app');
select lives_ok($$ select public.save_assessment_answers('00000000-0000-4000-8000-0000000000e1', '{"q1": "Akosua", "q2": "Walks"}') $$, 'the nurse saves answers as she goes');
select is((select status from public.care_assessments where id = '00000000-0000-4000-8000-0000000000e1'), 'in_progress', 'saving marks it in progress');
select is_empty($$ update public.care_assessments set person_name = 'Changed' returning id $$, 'the nurse cannot change the booking details');
select throws_ok($$ select public.submit_assessment('00000000-0000-4000-8000-0000000000e1', '') $$, '22023', null, 'submitting needs the nurse''s signature');
select lives_ok($$ select public.submit_assessment('00000000-0000-4000-8000-0000000000e1', 'data:image/png;base64,AAAA', 'Kofi (son)', 'data:image/png;base64,BBBB') $$,
  'the nurse signs and submits');
select throws_ok($$ select public.save_assessment_answers('00000000-0000-4000-8000-0000000000e1', '{"q1": "late change"}') $$, '42501', null,
  'after submitting, the nurse can no longer change the answers');

-- Office approves; the nurse no longer sees it.
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated", "aal": "aal2"}';
update public.care_assessments set status = 'approved', approved_at = now(), approved_by = '00000000-0000-0000-0000-0000000000a2'
 where id = '00000000-0000-4000-8000-0000000000e1';
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated", "aal": "aal1"}';
select is_empty($$ select id from public.care_assessments $$, 'once approved, the assessment is office-only');

select * from finish();
rollback;
