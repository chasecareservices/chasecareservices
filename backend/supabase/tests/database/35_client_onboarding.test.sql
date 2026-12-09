-- Part 3: care plan templates, service agreements and family signing.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'daughter@onboard.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'ops@onboard.test'),
  ('00000000-0000-0000-0000-0000000000b3', 'stranger@onboard.test'),
  ('00000000-0000-0000-0000-0000000000b4', 'editor@onboard.test');
insert into public.user_roles (user_id, role_key) values
  ('00000000-0000-0000-0000-0000000000b1', 'client'),
  ('00000000-0000-0000-0000-0000000000b2', 'operations_manager'),
  ('00000000-0000-0000-0000-0000000000b3', 'client'),
  ('00000000-0000-0000-0000-0000000000b4', 'content_editor');
insert into public.care_clients (id, full_name) values ('00000000-0000-4000-8000-0000000000c1', 'Esi Boateng');
insert into public.care_family_links (client_id, user_id, relationship) values ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'Son');

-- Starters
select is((select count(*)::int from public.care_plan_templates where service in ('elderly', 'autism', 'disability', 'respite')), 4, 'a starter care plan template for each service');
select is((select count(*)::int from public.agreement_templates), 1, 'a starter service agreement');
select ok((select sections::text like '%"plan": "visit_tasks"%' from public.assessment_templates where name = 'Elderly Care Assessment'),
  'starter assessment questions are tagged for the care plan');
select ok(not private.valid_form_sections('[{"id": "s1", "title": "A", "questions": [{"id": "q1", "label": "X", "type": "short", "plan": "fees"}]}]'),
  'only known care plan fields can be tagged');
select ok(private.valid_form_sections('[{"id": "s1", "title": "A", "questions": [{"id": "q1", "label": "X", "type": "short", "plan": "risks"}]}]'),
  'a care plan field tag is accepted');

set local role authenticated;

-- Office creates and sends an agreement
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated", "aal": "aal2"}';
select lives_ok($$ insert into public.service_agreements (id, client_id, title, body, family_user_id)
  values ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000c1', 'Care Services Agreement', 'This agreement is between us and you. Care starts Monday.', '00000000-0000-0000-0000-0000000000b1') $$,
  'the office can draft an agreement');
select throws_ok($$ insert into public.service_agreements (client_id, title, body, status, signer_name, signature, signed_at)
  values ('00000000-0000-4000-8000-0000000000c1', 'Fake', 'Pretending it was signed already.', 'signed', 'X Y', 'data:image/png;base64,AAAA', now()) $$,
  '42501', null, 'the office cannot create an already signed agreement');
update public.service_agreements set body = 'This agreement is between us and you. Care starts on Tuesday.' where id = '00000000-0000-4000-8000-0000000000d1';
select ok((select body like '%Tuesday%' from public.service_agreements where id = '00000000-0000-4000-8000-0000000000d1'), 'a draft can be edited');
update public.service_agreements set status = 'sent', sent_at = now() where id = '00000000-0000-4000-8000-0000000000d1';
select throws_ok($$ update public.service_agreements set body = 'Changed after sending, which is not allowed.' where id = '00000000-0000-4000-8000-0000000000d1' $$,
  '42501', null, 'the wording is fixed once sent');
select throws_ok($$ update public.service_agreements set status = 'signed', signer_name = 'Office', signature = 'data:image/png;base64,AAAA', signed_at = now() where id = '00000000-0000-4000-8000-0000000000d1' $$,
  '42501', null, 'the office cannot sign for the family');

-- Content editor sees nothing
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b4", "role": "authenticated", "aal": "aal2"}';
select is_empty($$ select id from public.service_agreements $$, 'other staff cannot see agreements');
select is_empty($$ select id from public.care_plan_templates $$, 'other staff cannot see care plan templates');

-- Another family cannot see or sign
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b3", "role": "authenticated", "aal": "aal1"}';
select is_empty($$ select id from public.service_agreements $$, 'another family cannot see the agreement');
select throws_ok($$ select public.sign_service_agreement('00000000-0000-4000-8000-0000000000d1', 'Stranger', 'data:image/png;base64,AAAA') $$,
  '42501', null, 'another family cannot sign it');

-- The family member reads and signs
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated", "aal": "aal1"}';
select results_eq($$ select title from public.service_agreements $$, array['Care Services Agreement'], 'the family member sees the agreement sent to them');
select throws_ok($$ select public.sign_service_agreement('00000000-0000-4000-8000-0000000000d1', 'Kwame Boateng', 'not an image') $$,
  '22023', null, 'a signature is needed');
select lives_ok($$ select public.sign_service_agreement('00000000-0000-4000-8000-0000000000d1', 'Kwame Boateng', 'data:image/png;base64,iVBORw0KGgo=') $$,
  'the family member signs');
select throws_ok($$ select public.sign_service_agreement('00000000-0000-4000-8000-0000000000d1', 'Kwame Boateng', 'data:image/png;base64,iVBORw0KGgo=') $$,
  '42501', null, 'it cannot be signed twice');

-- Office can only make a signed agreement void
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated", "aal": "aal2"}';
select throws_ok($$ update public.service_agreements set status = 'sent' where id = '00000000-0000-4000-8000-0000000000d1' $$,
  '42501', null, 'a signed agreement cannot be reopened');
reset role;
select is((select count(*)::int from public.audit_log where table_name = 'service_agreements' and record_id = '00000000-0000-4000-8000-0000000000d1'), 3,
  'creating, sending and signing are recorded in the audit log');

select * from finish();
rollback;
