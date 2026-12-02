-- =============================================================================
-- Family portal:
--   * Families can read (view only) their loved one's documents filed as "Care plan".
--   * Families can add the home location (address, Ghana Post digital address, map
--     pin). If the office hasn't set one, it is saved straight away; if one is
--     already set, the change goes to the office to approve, so a wrong pin can't
--     mislead caregivers.
-- Safe to run more than once.
-- =============================================================================

drop policy if exists "care_documents: family read care plans" on public.care_documents;
create policy "care_documents: family read care plans" on public.care_documents
  for select to authenticated
  using (client_id is not null and category = 'care_plan' and public.is_family_of(client_id));

create table if not exists public.care_location_requests (
  id               uuid primary key default gen_random_uuid(),
  client_id        uuid not null references public.care_clients (id) on delete cascade,
  requested_by     uuid not null references public.profiles (id) on delete cascade,
  address          text check (char_length(address) <= 300),
  digital_address  text check (digital_address ~ '^[A-Z]{2}-[0-9]{3,4}-[0-9]{4}$'),
  home_lat         double precision check (home_lat between -90 and 90),
  home_lng         double precision check (home_lng between -180 and 180),
  status           text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at       timestamptz not null default now(),
  decided_by       uuid references auth.users (id) on delete set null,
  decided_at       timestamptz,
  constraint care_location_requests_pin check ((home_lat is null) = (home_lng is null))
);
comment on table public.care_location_requests is 'Home location changes sent by family members, waiting for the office to approve.';
create index if not exists care_location_requests_pending_idx on public.care_location_requests (client_id) where status = 'pending';

alter table public.care_location_requests enable row level security;
drop policy if exists "care_location_requests: office" on public.care_location_requests;
create policy "care_location_requests: office" on public.care_location_requests
  for select to authenticated using (public.has_permission('clients.view'));
drop policy if exists "care_location_requests: own" on public.care_location_requests;
create policy "care_location_requests: own" on public.care_location_requests
  for select to authenticated using (requested_by = (select auth.uid()));
revoke all on public.care_location_requests from anon, authenticated;
grant select on public.care_location_requests to authenticated;
grant all on public.care_location_requests to service_role;

-- A family member adds or updates the home location. Returns 'saved' or 'sent'.
create or replace function public.family_submit_location(client uuid, new_address text default null, new_digital text default null, lat double precision default null, lng double precision default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.care_clients;
  addr text := nullif(left(btrim(coalesce(new_address, '')), 300), '');
  digi text := nullif(upper(btrim(coalesce(new_digital, ''))), '');
begin
  if not public.is_family_of(client) then
    raise exception 'You can only update your own family member''s details' using errcode = '42501';
  end if;
  if addr is null and digi is null and lat is null then
    raise exception 'Add an address, digital address or map pin' using errcode = '22023';
  end if;
  if (lat is null) <> (lng is null) or lat not between -90 and 90 or lng not between -180 and 180 then
    raise exception 'The map pin is not valid' using errcode = '22023';
  end if;
  if digi is not null and digi !~ '^[A-Z]{2}-[0-9]{3,4}-[0-9]{4}$' then
    raise exception 'The digital address should look like GA-183-8164' using errcode = '22023';
  end if;
  select * into c from public.care_clients x where x.id = client for update;
  -- Nothing on record yet: save it straight away.
  if c.home_lat is null and coalesce(c.address, '') = '' and c.digital_address is null then
    update public.care_clients
    set address = coalesce(addr, address), digital_address = coalesce(digi, digital_address),
        home_lat = coalesce(lat, home_lat), home_lng = coalesce(lng, home_lng), updated_by = (select auth.uid())
    where id = c.id;
    return 'saved';
  end if;
  -- Otherwise the office approves it. A newer request replaces this person's earlier one.
  delete from public.care_location_requests where client_id = c.id and requested_by = (select auth.uid()) and status = 'pending';
  insert into public.care_location_requests (client_id, requested_by, address, digital_address, home_lat, home_lng)
  values (c.id, (select auth.uid()), addr, digi, lat, lng);
  return 'sent';
end;
$$;

-- The office approves or rejects a family member's location change.
create or replace function public.decide_location_request(request uuid, approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.care_location_requests;
begin
  if not public.has_permission('clients.edit') then
    raise exception 'You don''t have permission to change client details' using errcode = '42501';
  end if;
  select * into r from public.care_location_requests x where x.id = request and x.status = 'pending' for update;
  if not found then raise exception 'That request has already been dealt with' using errcode = 'P0002'; end if;
  if approve then
    update public.care_clients
    set address = coalesce(r.address, address), digital_address = coalesce(r.digital_address, digital_address),
        home_lat = coalesce(r.home_lat, home_lat), home_lng = coalesce(r.home_lng, home_lng), updated_by = (select auth.uid())
    where id = r.client_id;
  end if;
  update public.care_location_requests
  set status = case when approve then 'approved' else 'rejected' end, decided_by = (select auth.uid()), decided_at = now()
  where id = r.id;
end;
$$;

create or replace function public.pending_location_requests_count()
returns bigint
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*) from public.care_location_requests where status = 'pending';
$$;

revoke all on function public.family_submit_location(uuid, text, text, double precision, double precision), public.decide_location_request(uuid, boolean), public.pending_location_requests_count() from public;
grant execute on function public.family_submit_location(uuid, text, text, double precision, double precision), public.decide_location_request(uuid, boolean), public.pending_location_requests_count() to authenticated;
