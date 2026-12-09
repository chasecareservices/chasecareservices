-- Part 5: overdue payment reminders.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a2', 'ops@reminders.test'),
  ('00000000-0000-0000-0000-0000000000a4', 'editor@reminders.test');
insert into public.user_roles (user_id, role_key) values
  ('00000000-0000-0000-0000-0000000000a2', 'operations_manager'),
  ('00000000-0000-0000-0000-0000000000a4', 'content_editor');
insert into public.care_clients (id, full_name) values ('00000000-0000-4000-8000-0000000000a1', 'Yaw Mensah');
insert into public.care_fees (client_id, description, amount, currency, frequency, due_day, start_date)
  values ('00000000-0000-4000-8000-0000000000a1', 'Home care', 900, 'GBP', 'monthly', 3, current_date - 40);

-- The daily job (service key) can make bills
set local role service_role;
select ok(public.create_due_bills() >= 1, 'the daily job can make the bills that are due');
select ok((select reminders_sent = 0 and last_reminder_at is null from public.care_bills where client_id = '00000000-0000-4000-8000-0000000000a1' limit 1),
  'new bills have had no reminders');
select throws_ok($$ update public.care_bills set reminders_sent = 5 where client_id = '00000000-0000-4000-8000-0000000000a1' $$,
  '23514', null, 'at most 4 reminders');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated", "aal": "aal2"}';
select lives_ok($$ select public.set_billing_reminders('00000000-0000-4000-8000-0000000000a1', true, 'Paying in two parts, agreed by phone') $$,
  'payments staff can pause reminders');
select results_eq($$ select billing_reminders_paused, billing_reminders_note from public.billing_clients() where id = '00000000-0000-4000-8000-0000000000a1' $$,
  $$ values (true, 'Paying in two parts, agreed by phone') $$, 'the pause and its note are shown');
select lives_ok($$ select public.set_billing_reminders('00000000-0000-4000-8000-0000000000a1', false) $$, 'and restart them');
select is((select billing_reminders_note from public.billing_clients() where id = '00000000-0000-4000-8000-0000000000a1'), null, 'restarting clears the note');

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a4", "role": "authenticated", "aal": "aal2"}';
select throws_ok($$ select public.set_billing_reminders('00000000-0000-4000-8000-0000000000a1', true) $$, '42501', null, 'other staff cannot pause reminders');

select * from finish();
rollback;
