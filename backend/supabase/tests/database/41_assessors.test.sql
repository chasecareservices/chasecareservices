-- Only people set up as assessors can be booked for assessment visits.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'assessor@assessors.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'carer@assessors.test'),
  ('00000000-0000-0000-0000-0000000000b3', 'ops@assessors.test');
insert into public.user_roles (user_id, role_key) values
  ('00000000-0000-0000-0000-0000000000b1', 'worker'),
  ('00000000-0000-0000-0000-0000000000b2', 'worker'),
  ('00000000-0000-0000-0000-0000000000b3', 'operations_manager');

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b3", "role": "authenticated", "aal": "aal2"}';

select lives_ok($$ insert into public.worker_profiles (worker_id, does_assessments) values ('00000000-0000-0000-0000-0000000000b1', true) $$,
  'the office can mark someone as doing assessments');
select ok(exists (select 1 from public.list_assessors() where id = '00000000-0000-0000-0000-0000000000b1'), 'they appear in the list of assessors');
select ok(not exists (select 1 from public.list_assessors() where id = '00000000-0000-0000-0000-0000000000b2'), 'other care workers do not');

select lives_ok($$
  insert into public.care_assessments (id, template_id, template_name, template_version, service, sections, person_name, assessor_id, visit_at)
  select '00000000-0000-4000-8000-0000000000b9', t.id, t.name, t.version, t.service, t.sections, 'Mr Mensah', '00000000-0000-0000-0000-0000000000b1', now() + interval '1 day'
  from public.assessment_templates t where t.kind = 'assessment' limit 1 $$, 'an assessor can be booked');
select throws_ok($$
  insert into public.care_assessments (template_id, template_name, template_version, service, sections, person_name, assessor_id, visit_at)
  select t.id, t.name, t.version, t.service, t.sections, 'Mrs Owusu', '00000000-0000-0000-0000-0000000000b2', now() + interval '1 day'
  from public.assessment_templates t where t.kind = 'assessment' limit 1 $$, '23514', null, 'a care worker who is not an assessor cannot be booked');
select throws_ok($$ update public.care_assessments set assessor_id = '00000000-0000-0000-0000-0000000000b2' where id = '00000000-0000-4000-8000-0000000000b9' $$,
  '23514', null, 'a visit cannot be moved to someone who is not an assessor');

-- Unticking someone leaves their booked visits with them.
update public.worker_profiles set does_assessments = false where worker_id = '00000000-0000-0000-0000-0000000000b1';
select lives_ok($$ update public.care_assessments set visit_address = 'House 4, East Legon' where id = '00000000-0000-4000-8000-0000000000b9' $$,
  'visits already booked can still be changed after unticking');

select * from finish();
rollback;
