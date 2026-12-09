-- Part 5: overdue payment reminders.
--   * a daily job emails and notifies the paying family member about overdue bills:
--     the day after the due date, then every 7 days, at most 4 times
--   * the office can pause reminders for a client (e.g. a payment plan was agreed)
--   * the same job makes the bills that are due, so nobody has to press a button

alter table public.care_bills add column if not exists reminders_sent integer not null default 0 check (reminders_sent between 0 and 4);
alter table public.care_bills add column if not exists last_reminder_at timestamptz;

alter table public.care_clients add column if not exists billing_reminders_paused boolean not null default false;
alter table public.care_clients add column if not exists billing_reminders_note text check (char_length(billing_reminders_note) <= 300);

-- The daily job runs with the service key; staff need the Payments permission.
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
  if current_user not in ('service_role', 'postgres') then
    if not public.has_permission('payments.create') then
      raise exception 'Not allowed.' using errcode = '42501';
    end if;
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
    if f.frequency = 'monthly' then
      d := make_date(extract(year from f.start_date)::int, extract(month from f.start_date)::int, f.due_day);
      if d < f.start_date then d := (d + interval '1 month')::date; end if;
    else
      d := f.start_date;
    end if;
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

-- Names for payments staff, now with whether reminders are paused.
drop function if exists public.billing_clients();
create function public.billing_clients()
returns table (id uuid, full_name text, preferred_name text, is_active boolean, billing_reminders_paused boolean, billing_reminders_note text)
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
    select c.id, c.full_name, c.preferred_name, c.is_active, c.billing_reminders_paused, c.billing_reminders_note
    from public.care_clients c order by c.is_active desc, c.full_name;
end;
$$;

-- Pausing and restarting reminders (Payments edit; no access to the rest of the client record needed).
create or replace function public.set_billing_reminders(client uuid, paused boolean, note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('payments.edit') then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  update public.care_clients
     set billing_reminders_paused = paused,
         billing_reminders_note = case when paused then nullif(btrim(left(note, 300)), '') else null end
   where id = client;
  if not found then
    raise exception 'Client not found.' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.billing_clients(), public.set_billing_reminders(uuid, boolean, text), public.create_due_bills(date) from public, anon;
grant execute on function public.billing_clients(), public.set_billing_reminders(uuid, boolean, text), public.create_due_bills(date) to authenticated, service_role;
