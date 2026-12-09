-- Part 4: fees, bills, payments and receipts.
--   * each client has one or more fees (amount, currency GHS/GBP/USD, how often, due day, who pays)
--   * bills are made from the fees (or one-off), numbered CCS-INV-2026-0001
--   * payments are recorded against a bill, each with a receipt CCS-RCT-2026-0001
--   * nothing is deleted: bills and payments are made void with a reason
--   * the family member who pays sees their bills and receipts in the family portal

-- Operations / Care Managers may also record payments (as agreed with the owner).
insert into public.role_permissions (role_key, permission_key)
select 'operations_manager', p.key from public.permissions p
where p.section = 'payments' and p.action in ('view', 'create', 'edit', 'export')
on conflict do nothing;

-- ---------- Numbering: gap-free per year ----------
create table if not exists private.document_counters (
  kind text not null,
  year integer not null,
  last integer not null default 0,
  primary key (kind, year)
);

create or replace function private.next_document_number(doc_kind text, prefix text, on_date date default current_date)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  y integer := extract(year from coalesce(on_date, current_date))::int;
  n integer;
begin
  insert into private.document_counters as c (kind, year, last) values (doc_kind, y, 1)
  on conflict on constraint document_counters_pkey do update set last = c.last + 1
  returning c.last into n;
  return prefix || '-' || y || '-' || lpad(n::text, 4, '0');
end;
$$;
revoke all on function private.next_document_number(text, text, date) from public;

-- ---------- Fees ----------
create table if not exists public.care_fees (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references public.care_clients (id) on delete cascade,
  description    text not null check (char_length(description) between 2 and 200),
  amount         numeric(12, 2) not null check (amount > 0 and amount < 100000000),
  currency       text not null check (currency in ('GHS', 'GBP', 'USD')),
  frequency      text not null check (frequency in ('monthly', 'weekly', 'one_off')),
  due_day        integer check (due_day between 1 and 28),
  start_date     date not null,
  end_date       date,
  payer_user_id  uuid references public.profiles (id) on delete set null,
  is_active      boolean not null default true,
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  check (frequency <> 'monthly' or due_day is not null)
);
comment on table public.care_fees is 'What each client pays: amount, currency, how often and who pays. Bills are made from these.';
create index if not exists care_fees_client_idx on public.care_fees (client_id);
drop trigger if exists care_fees_set_updated_at on public.care_fees;
create trigger care_fees_set_updated_at before update on public.care_fees for each row execute function private.set_updated_at();

-- ---------- Bills ----------
create table if not exists public.care_bills (
  id             uuid primary key default gen_random_uuid(),
  number         text not null unique,
  client_id      uuid not null references public.care_clients (id) on delete cascade,
  fee_id         uuid references public.care_fees (id) on delete set null,
  period_key     text,
  description    text not null check (char_length(description) between 2 and 300),
  amount         numeric(12, 2) not null check (amount > 0 and amount < 100000000),
  currency       text not null check (currency in ('GHS', 'GBP', 'USD')),
  issue_date     date not null default current_date,
  due_date       date not null,
  status         text not null default 'open' check (status in ('open', 'paid', 'void')),
  paid_amount    numeric(12, 2) not null default 0,
  payer_user_id  uuid references public.profiles (id) on delete set null,
  voided_at      timestamptz,
  void_reason    text check (char_length(void_reason) <= 500),
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (fee_id, period_key)
);
comment on table public.care_bills is 'Bills (invoices) for a client. Status and paid amount follow the payments recorded against them.';
create index if not exists care_bills_client_idx on public.care_bills (client_id, due_date desc);
create index if not exists care_bills_open_idx on public.care_bills (due_date) where status = 'open';
drop trigger if exists care_bills_set_updated_at on public.care_bills;
create trigger care_bills_set_updated_at before update on public.care_bills for each row execute function private.set_updated_at();


-- ---------- Payments ----------
create table if not exists public.care_payments (
  id              uuid primary key default gen_random_uuid(),
  receipt_number  text not null unique,
  client_id       uuid not null references public.care_clients (id) on delete cascade,
  bill_id         uuid references public.care_bills (id) on delete set null,
  amount          numeric(12, 2) not null check (amount > 0 and amount < 100000000),
  currency        text not null check (currency in ('GHS', 'GBP', 'USD')),
  method          text not null check (method in ('cash', 'mobile_money', 'bank_transfer', 'card', 'cheque', 'other')),
  reference       text check (char_length(reference) <= 120),
  paid_on         date not null default current_date,
  payer_name      text not null check (char_length(payer_name) between 2 and 120),
  payer_user_id   uuid references public.profiles (id) on delete set null,
  notes           text check (char_length(notes) <= 1000),
  recorded_by     uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  emailed_at      timestamptz,
  voided_at       timestamptz,
  voided_by       uuid references public.profiles (id) on delete set null,
  void_reason     text check (char_length(void_reason) <= 500),
  check (voided_at is null or void_reason is not null)
);
comment on table public.care_payments is 'Payments received, each with its own receipt number. Never deleted: a mistaken payment is made void.';
create index if not exists care_payments_client_idx on public.care_payments (client_id, paid_on desc);
create index if not exists care_payments_bill_idx on public.care_payments (bill_id);

create or replace function private.before_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.care_bills;
begin
  if tg_op = 'INSERT' then
    if new.bill_id is not null then
      select * into b from public.care_bills where id = new.bill_id;
      if not found or b.client_id <> new.client_id then
        raise exception 'That bill belongs to another client.' using errcode = '22023';
      end if;
      if b.status = 'void' then
        raise exception 'That bill is void.' using errcode = '22023';
      end if;
      if b.currency <> new.currency then
        raise exception 'The payment must be in the bill''s currency (%).', b.currency using errcode = '22023';
      end if;
      new.payer_user_id := coalesce(new.payer_user_id, b.payer_user_id);
    end if;
    if new.paid_on > current_date + 1 then
      raise exception 'The payment date can''t be in the future.' using errcode = '22023';
    end if;
    new.receipt_number := private.next_document_number('receipt', 'CCS-RCT', new.paid_on);
    new.recorded_by := coalesce((select auth.uid()), new.recorded_by);
    new.voided_at := null;
    new.void_reason := null;
    return new;
  end if;
  -- Only voiding (once) and noting that the receipt was emailed are allowed afterwards.
  if old.voided_at is not null then
    raise exception 'This payment is void.' using errcode = '42501';
  end if;
  if (new.receipt_number, new.client_id, new.bill_id, new.amount, new.currency, new.method, coalesce(new.reference, ''), new.paid_on, new.payer_name, new.recorded_by)
     is distinct from (old.receipt_number, old.client_id, old.bill_id, old.amount, old.currency, old.method, coalesce(old.reference, ''), old.paid_on, old.payer_name, old.recorded_by) then
    raise exception 'A payment can''t be changed. Make it void and record it again.' using errcode = '42501';
  end if;
  if new.voided_at is not null then
    if char_length(coalesce(btrim(new.void_reason), '')) < 3 then
      raise exception 'Say why this payment is being made void.' using errcode = '22023';
    end if;
    new.voided_at := now();
    new.voided_by := (select auth.uid());
  end if;
  return new;
end;
$$;
drop trigger if exists care_payments_before on public.care_payments;
create trigger care_payments_before before insert or update on public.care_payments for each row execute function private.before_payment();

-- A bill's paid amount and status follow its (non-void) payments.
create or replace function private.after_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  total numeric(12, 2);
begin
  if new.bill_id is null then return new; end if;
  select coalesce(sum(amount), 0) into total from public.care_payments where bill_id = new.bill_id and voided_at is null;
  update public.care_bills
     set paid_amount = total,
         status = case when total >= amount then 'paid' else 'open' end
   where id = new.bill_id and status <> 'void';
  return new;
end;
$$;
drop trigger if exists care_payments_after on public.care_payments;
create trigger care_payments_after after insert or update on public.care_payments for each row execute function private.after_payment();

-- Bills: numbered on creation; after that the paid amount and status follow the payments.
create or replace function private.before_bill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.number := private.next_document_number('bill', 'CCS-INV', new.issue_date);
    new.status := 'open';
    new.paid_amount := 0;
    new.created_by := coalesce((select auth.uid()), new.created_by);
    return new;
  end if;
  if new.number <> old.number or new.client_id <> old.client_id or new.currency <> old.currency then
    raise exception 'A bill''s number, client and currency can''t be changed.' using errcode = '42501';
  end if;
  if old.status = 'void' then
    raise exception 'This bill is void.' using errcode = '42501';
  end if;
  -- Updates from the payment trigger (pg_trigger_depth > 1) set paid_amount and status.
  if pg_trigger_depth() <= 1 then
    new.paid_amount := old.paid_amount;
    if new.status = 'paid' and old.status <> 'paid' then
      raise exception 'A bill is marked paid by recording a payment.' using errcode = '42501';
    end if;
    if new.status = 'open' and old.status = 'paid' then
      new.status := 'paid';
    end if;
    if new.amount <> old.amount and old.paid_amount > 0 then
      raise exception 'The amount can''t be changed after a payment. Make the payment void first.' using errcode = '42501';
    end if;
    if new.status = 'void' then
      if old.paid_amount > 0 then
        raise exception 'This bill has payments. Make them void first.' using errcode = '42501';
      end if;
      if char_length(coalesce(btrim(new.void_reason), '')) < 3 then
        raise exception 'Say why this bill is being made void.' using errcode = '22023';
      end if;
      new.voided_at := now();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists care_bills_before on public.care_bills;
create trigger care_bills_before before insert or update on public.care_bills for each row execute function private.before_bill();

-- ---------- Making bills from fees ----------
-- Creates the bills that are due up to a date (default: a week ahead) and haven't been made yet.
create or replace function public.create_due_bills(up_to date default current_date + 7)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  f public.care_fees;
  d date;
  k text;
  label text;
  made integer := 0;
  n integer;
begin
  if not public.has_permission('payments.create') then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  for f in select * from public.care_fees where is_active loop
    n := 0;
    if f.frequency = 'one_off' then
      d := f.start_date;
      if d <= up_to then
        insert into public.care_bills (client_id, fee_id, period_key, description, amount, currency, due_date, payer_user_id)
        values (f.client_id, f.id, 'once', f.description, f.amount, f.currency, d, f.payer_user_id)
        on conflict (fee_id, period_key) do nothing;
        if found then made := made + 1; end if;
      end if;
      continue;
    end if;
    -- First due date on or after the start date.
    if f.frequency = 'monthly' then
      d := make_date(extract(year from f.start_date)::int, extract(month from f.start_date)::int, f.due_day);
      if d < f.start_date then d := (d + interval '1 month')::date; end if;
    else
      d := f.start_date;
    end if;
    -- Never go back more than a year, and at most 60 bills per fee in one run.
    while d < current_date - 366 loop
      d := (d + case f.frequency when 'monthly' then interval '1 month' else interval '7 days' end)::date;
    end loop;
    while d <= up_to and (f.end_date is null or d <= f.end_date) and n < 60 loop
      if f.frequency = 'monthly' then
        k := to_char(d, 'YYYY-MM');
        label := trim(to_char(d, 'FMMonth YYYY'));
      else
        k := to_char(d, 'IYYY-"W"IW');
        label := 'week of ' || trim(to_char(d, 'FMDD FMMon YYYY'));
      end if;
      insert into public.care_bills (client_id, fee_id, period_key, description, amount, currency, due_date, payer_user_id)
      values (f.client_id, f.id, k, f.description || ' – ' || label, f.amount, f.currency, d, f.payer_user_id)
      on conflict (fee_id, period_key) do nothing;
      if found then made := made + 1; end if;
      n := n + 1;
      d := (d + case f.frequency when 'monthly' then interval '1 month' else interval '7 days' end)::date;
    end loop;
  end loop;
  return made;
end;
$$;
grant execute on function public.create_due_bills(date) to authenticated;

-- ---------- Access ----------
alter table public.care_fees enable row level security;
alter table public.care_bills enable row level security;
alter table public.care_payments enable row level security;

drop policy if exists "care_fees: office read" on public.care_fees;
create policy "care_fees: office read" on public.care_fees for select to authenticated using (public.has_permission('payments.view'));
drop policy if exists "care_fees: office insert" on public.care_fees;
create policy "care_fees: office insert" on public.care_fees for insert to authenticated with check (public.has_permission('payments.create'));
drop policy if exists "care_fees: office update" on public.care_fees;
create policy "care_fees: office update" on public.care_fees for update to authenticated
  using (public.has_permission('payments.edit')) with check (public.has_permission('payments.edit'));

drop policy if exists "care_bills: office read" on public.care_bills;
create policy "care_bills: office read" on public.care_bills for select to authenticated using (public.has_permission('payments.view'));
drop policy if exists "care_bills: payer read" on public.care_bills;
create policy "care_bills: payer read" on public.care_bills for select to authenticated
  using (payer_user_id = (select auth.uid()) and status <> 'void' and public.is_family_of(client_id));
drop policy if exists "care_bills: office insert" on public.care_bills;
create policy "care_bills: office insert" on public.care_bills for insert to authenticated with check (public.has_permission('payments.create'));
drop policy if exists "care_bills: office update" on public.care_bills;
create policy "care_bills: office update" on public.care_bills for update to authenticated
  using (public.has_permission('payments.edit')) with check (public.has_permission('payments.edit'));

drop policy if exists "care_payments: office read" on public.care_payments;
create policy "care_payments: office read" on public.care_payments for select to authenticated using (public.has_permission('payments.view'));
drop policy if exists "care_payments: payer read" on public.care_payments;
create policy "care_payments: payer read" on public.care_payments for select to authenticated
  using (payer_user_id = (select auth.uid()) and public.is_family_of(client_id));
drop policy if exists "care_payments: office insert" on public.care_payments;
create policy "care_payments: office insert" on public.care_payments for insert to authenticated with check (public.has_permission('payments.create'));
drop policy if exists "care_payments: office update" on public.care_payments;
create policy "care_payments: office update" on public.care_payments for update to authenticated
  using (public.has_permission('payments.edit')) with check (public.has_permission('payments.edit'));

revoke all on public.care_fees, public.care_bills, public.care_payments from anon, authenticated;
grant select, insert, update on public.care_fees, public.care_bills, public.care_payments to authenticated;
grant all on public.care_fees, public.care_bills, public.care_payments to service_role;

drop trigger if exists audit_row_change on public.care_fees;
select private.enable_audit('public.care_fees');
drop trigger if exists audit_row_change on public.care_bills;
select private.enable_audit('public.care_bills');
drop trigger if exists audit_row_change on public.care_payments;
select private.enable_audit('public.care_payments');

-- ---------- Lookups for payments staff ----------
-- Bookings & Finance staff don't see client records (health details); they get names only.
create or replace function public.billing_clients()
returns table (id uuid, full_name text, preferred_name text, is_active boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('payments.view') then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  return query select c.id, c.full_name, c.preferred_name, c.is_active from public.care_clients c order by c.is_active desc, c.full_name;
end;
$$;

-- The family members who can be set as the payer for a client.
create or replace function public.billing_payers(client uuid)
returns table (user_id uuid, full_name text, email text, relationship text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('payments.view') then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  return query
    select l.user_id, p.full_name, u.email::text, l.relationship
    from public.care_family_links l
    join public.profiles p on p.id = l.user_id
    join auth.users u on u.id = l.user_id
    where l.client_id = client and l.is_active
    order by p.full_name;
end;
$$;
revoke all on function public.billing_clients(), public.billing_payers(uuid), public.create_due_bills(date) from public, anon;
grant execute on function public.billing_clients(), public.billing_payers(uuid), public.create_due_bills(date) to authenticated;
