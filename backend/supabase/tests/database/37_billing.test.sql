-- Part 4: fees, bills, payments and receipts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'payer@billing.test'),
  ('00000000-0000-0000-0000-0000000000e2', 'ops@billing.test'),
  ('00000000-0000-0000-0000-0000000000e3', 'brother@billing.test'),
  ('00000000-0000-0000-0000-0000000000e4', 'editor@billing.test'),
  ('00000000-0000-0000-0000-0000000000e5', 'finance@billing.test');
insert into public.user_roles (user_id, role_key) values
  ('00000000-0000-0000-0000-0000000000e1', 'client'),
  ('00000000-0000-0000-0000-0000000000e2', 'operations_manager'),
  ('00000000-0000-0000-0000-0000000000e3', 'client'),
  ('00000000-0000-0000-0000-0000000000e4', 'content_editor'),
  ('00000000-0000-0000-0000-0000000000e5', 'bookings_finance');
insert into public.care_clients (id, full_name) values
  ('00000000-0000-4000-8000-0000000000f1', 'Kofi Asante'),
  ('00000000-0000-4000-8000-0000000000f2', 'Other Client');
insert into public.care_family_links (client_id, user_id, relationship) values
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-0000-0000-0000000000e1', 'Daughter'),
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-0000-0000-0000000000e3', 'Son');

select ok(exists (select 1 from public.role_permissions where role_key = 'operations_manager' and permission_key = 'payments.create'),
  'operations / care managers can record payments');

set local role authenticated;

-- Operations manager sets a monthly fee and makes the bills
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000e2", "role": "authenticated", "aal": "aal2"}';
select lives_ok($$ insert into public.care_fees (id, client_id, description, amount, currency, frequency, due_day, start_date, payer_user_id)
  values ('00000000-0000-4000-8000-00000000a001', '00000000-0000-4000-8000-0000000000f1', 'Home care', 1500, 'GHS', 'monthly', 5,
          (date_trunc('month', current_date) - interval '2 months')::date, '00000000-0000-0000-0000-0000000000e1') $$,
  'the office can set a monthly fee');
select throws_ok($$ insert into public.care_fees (client_id, description, amount, currency, frequency, due_day, start_date)
  values ('00000000-0000-4000-8000-0000000000f1', 'Bad', 10, 'EUR', 'monthly', 5, current_date) $$,
  '23514', null, 'only GHS, GBP and USD');
select throws_ok($$ insert into public.care_fees (client_id, description, amount, currency, frequency, start_date)
  values ('00000000-0000-4000-8000-0000000000f1', 'No day', 10, 'GHS', 'monthly', current_date) $$,
  '23514', null, 'a monthly fee needs a due day');

select ok(public.create_due_bills(current_date) >= 2, 'bills are made for the months due so far');
select is(public.create_due_bills(current_date), 0, 'running it again makes no duplicates');
select ok((select bool_and(number ~ '^CCS-INV-\d{4}-\d{4}$') from public.care_bills where client_id = '00000000-0000-4000-8000-0000000000f1'), 'bills are numbered CCS-INV-YYYY-NNNN');
select is((select count(distinct number)::int from public.care_bills), (select count(*)::int from public.care_bills where client_id = '00000000-0000-4000-8000-0000000000f1'), 'bill numbers are unique');
select ok((select bool_and(payer_user_id = '00000000-0000-0000-0000-0000000000e1' and status = 'open' and description like 'Home care – %') from public.care_bills where client_id = '00000000-0000-4000-8000-0000000000f1'),
  'bills carry the payer, start open and say which month');

-- Payments
create temporary table first_bill on commit drop as
  select id from public.care_bills where client_id = '00000000-0000-4000-8000-0000000000f1' order by due_date limit 1;
grant select on first_bill to authenticated;
select lives_ok($$ insert into public.care_payments (id, client_id, bill_id, amount, currency, method, payer_name, reference)
  values ('00000000-0000-4000-8000-00000000b001', '00000000-0000-4000-8000-0000000000f1', (select id from first_bill), 1000, 'GHS', 'mobile_money', 'Ama Asante', 'MOMO-123') $$,
  'the office can record a part payment');
select is((select status || ' ' || paid_amount from public.care_bills where id = (select id from first_bill)), 'open 1000.00', 'a part payment leaves the bill open');
select ok((select receipt_number ~ '^CCS-RCT-\d{4}-\d{4}$' and payer_user_id = '00000000-0000-0000-0000-0000000000e1' from public.care_payments where id = '00000000-0000-4000-8000-00000000b001'),
  'each payment gets a receipt number and the bill''s payer');
select throws_ok($$ insert into public.care_payments (client_id, bill_id, amount, currency, method, payer_name)
  values ('00000000-0000-4000-8000-0000000000f1', (select id from first_bill), 500, 'USD', 'cash', 'Ama Asante') $$,
  '22023', null, 'a payment must be in the bill''s currency');
select throws_ok($$ insert into public.care_payments (client_id, bill_id, amount, currency, method, payer_name)
  values ('00000000-0000-4000-8000-0000000000f2', (select id from first_bill), 500, 'GHS', 'cash', 'Ama Asante') $$,
  '22023', null, 'a payment can''t go against another client''s bill');
select lives_ok($$ insert into public.care_payments (id, client_id, bill_id, amount, currency, method, payer_name)
  values ('00000000-0000-4000-8000-00000000b002', '00000000-0000-4000-8000-0000000000f1', (select id from first_bill), 500, 'GHS', 'cash', 'Ama Asante') $$,
  'the rest is paid');
select is((select status from public.care_bills where id = (select id from first_bill)), 'paid', 'the bill is paid in full');

-- Never changed or deleted, only made void
select throws_ok($$ update public.care_payments set amount = 400 where id = '00000000-0000-4000-8000-00000000b002' $$,
  '42501', null, 'a payment can''t be changed');
select throws_ok($$ delete from public.care_payments where id = '00000000-0000-4000-8000-00000000b002' $$,
  '42501', null, 'payments can''t be deleted');
select throws_ok($$ update public.care_bills set status = 'void', void_reason = 'Wrong client' where id = (select id from first_bill) $$,
  '42501', null, 'a bill with payments can''t be made void');
update public.care_payments set voided_at = now(), void_reason = 'Entered twice' where id = '00000000-0000-4000-8000-00000000b002';
select is((select status || ' ' || paid_amount from public.care_bills where id = (select id from first_bill)), 'open 1000.00', 'voiding a payment reopens the bill');
select throws_ok($$ update public.care_payments set voided_at = null, void_reason = null where id = '00000000-0000-4000-8000-00000000b002' $$,
  '42501', null, 'a void payment stays void');
select throws_ok($$ update public.care_bills set status = 'paid' where id = (select id from first_bill) $$,
  '42501', null, 'a bill is only marked paid by recording a payment');

-- Bookings & Finance see names and payers, not client records
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000e5", "role": "authenticated", "aal": "aal2"}';
select ok(exists (select 1 from public.billing_clients() where id = '00000000-0000-4000-8000-0000000000f1' and full_name = 'Kofi Asante'), 'finance staff see client names');
select results_eq($$ select email from public.billing_payers('00000000-0000-4000-8000-0000000000f1') order by email $$,
  array['brother@billing.test', 'payer@billing.test'], 'finance staff see who can pay');

-- Content editor sees nothing
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000e4", "role": "authenticated", "aal": "aal2"}';
select throws_ok($$ select * from public.billing_clients() $$, '42501', null, 'other staff cannot list clients for billing');
select is_empty($$ select id from public.care_payments $$, 'other staff cannot see payments');

-- The paying family member sees their own bills and receipts; the other relative does not
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000e1", "role": "authenticated", "aal": "aal1"}';
select is((select count(*)::int from public.care_payments), 2, 'the payer sees their receipts');
select ok((select count(*) from public.care_bills) >= 2, 'the payer sees their bills');
select throws_ok($$ insert into public.care_payments (client_id, amount, currency, method, payer_name)
  values ('00000000-0000-4000-8000-0000000000f1', 10, 'GHS', 'cash', 'Me') $$,
  '42501', null, 'families cannot record payments');
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000e3", "role": "authenticated", "aal": "aal1"}';
select is_empty($$ select id from public.care_bills $$, 'a relative who does not pay sees no bills');

select * from finish();
rollback;
