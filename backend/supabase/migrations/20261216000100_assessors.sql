-- =============================================================================
-- Only named people do assessment visits.
--   worker_profiles.does_assessments : ticked on the care worker's page.
--   Booking (or moving) an assessment to someone who isn't ticked is refused.
--   public.list_assessors() : the people the office can book.
-- Visits already booked stay with whoever has them.
-- =============================================================================

alter table public.worker_profiles add column if not exists does_assessments boolean not null default false;
comment on column public.worker_profiles.does_assessments is 'This person does assessment home visits (only they can be booked for them).';

create or replace function private.check_assessor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assessor_id is not null
     and (tg_op = 'INSERT' or new.assessor_id is distinct from old.assessor_id)
     and not exists (select 1 from public.worker_profiles w where w.worker_id = new.assessor_id and w.does_assessments) then
    raise exception 'This person is not set up to do assessments. Tick "Does assessment visits" on their care worker page first.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists care_assessments_check_assessor on public.care_assessments;
create trigger care_assessments_check_assessor before insert or update of assessor_id on public.care_assessments
  for each row execute function private.check_assessor();

create or replace function public.list_assessors()
returns table (id uuid, full_name text, is_active boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.has_permission('clients.view') or public.has_permission('care_ops.view')) then
    raise exception 'You do not have permission to see care workers' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, p.is_active
    from public.worker_profiles w
    join public.profiles p on p.id = w.worker_id
    where w.does_assessments
      and exists (select 1 from public.user_roles ur where ur.user_id = p.id and ur.role_key = 'worker')
    order by p.is_active desc, p.full_name;
end;
$$;
revoke all on function public.list_assessors() from public, anon;
grant execute on function public.list_assessors() to authenticated;
