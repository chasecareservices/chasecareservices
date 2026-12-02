-- =============================================================================
-- Care plans in the caregiver app.
--   * Caregivers assigned to a client can read that client's documents filed as
--     "Care plan" (only that category: medical letters, IDs and the rest stay
--     office-only). They cannot change or delete them.
--   * Caregivers confirm they have read the care plan. The office sees who has read
--     the latest version; caregivers are asked again after it changes.
-- Safe to run more than once.
-- =============================================================================

drop policy if exists "care_documents: assigned caregivers read care plans" on public.care_documents;
create policy "care_documents: assigned caregivers read care plans" on public.care_documents
  for select to authenticated
  using (client_id is not null and category = 'care_plan' and public.is_care_worker() and public.is_assigned_to(client_id));

create table if not exists public.care_plan_reads (
  client_id  uuid not null references public.care_clients (id) on delete cascade,
  worker_id  uuid not null references public.profiles (id) on delete cascade,
  read_at    timestamptz not null default now(),
  primary key (client_id, worker_id)
);
comment on table public.care_plan_reads is 'When each caregiver last confirmed reading a client''s care plan.';

alter table public.care_plan_reads enable row level security;
drop policy if exists "care_plan_reads: own" on public.care_plan_reads;
create policy "care_plan_reads: own" on public.care_plan_reads
  for select to authenticated using (worker_id = (select auth.uid()));
drop policy if exists "care_plan_reads: office" on public.care_plan_reads;
create policy "care_plan_reads: office" on public.care_plan_reads
  for select to authenticated using (public.has_permission('clients.view') or public.has_permission('care_ops.view'));
revoke all on public.care_plan_reads from anon, authenticated;
grant select on public.care_plan_reads to authenticated;
grant all on public.care_plan_reads to service_role;

-- "I've read the care plan" (only for a client the caregiver is assigned to).
create or replace function public.confirm_care_plan_read(client uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if not public.is_care_worker() or not public.is_assigned_to(client) then
    raise exception 'You are not assigned to this client' using errcode = '42501';
  end if;
  insert into public.care_plan_reads (client_id, worker_id, read_at) values (client, me, now())
  on conflict (client_id, worker_id) do update set read_at = excluded.read_at;
  return now();
end;
$$;
revoke all on function public.confirm_care_plan_read(uuid) from public;
grant execute on function public.confirm_care_plan_read(uuid) to authenticated;
