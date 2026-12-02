-- =============================================================================
-- Management updates (1 Dec 2026):
--   * "Spouse" instead of "Husband"/"Wife" for family members.
--   * Daily log medication answers: "No medication" / "Taken as medication"
--     (older answers stay valid so past logs still read properly).
-- Safe to run more than once.
-- =============================================================================

-- ---------- Spouse ----------
update public.care_family_links set relationship = 'Spouse' where relationship in ('Husband', 'Wife');

-- ---------- Medication answers ----------
alter table public.care_reports drop constraint if exists care_reports_medication_check;
alter table public.care_reports add constraint care_reports_medication_check
  check (medication in ('none', 'taken', 'as_prescribed', 'partly', 'refused', 'missed', 'not_due', 'not_applicable'));

-- ---------- Job vacancies ----------
-- Open positions shown on /jobs. People apply with the worker application form,
-- with the job filled in; applications land in Recruitment as before.
create table if not exists public.job_openings (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (char_length(title) between 2 and 120),
  role          text check (char_length(role) <= 80),
  location      text check (char_length(location) <= 120),
  job_type      text check (char_length(job_type) <= 60),
  pay           text check (char_length(pay) <= 120),
  summary       text check (char_length(summary) <= 500),
  description   text check (char_length(description) <= 6000),
  requirements  text[] not null default '{}',
  closing_date  date,
  status        public.content_status not null default 'draft',
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on table public.job_openings is 'Job vacancies shown on the website (/jobs). Managed by recruitment staff (workforce.*).';
comment on column public.job_openings.role is 'Which role on the application form it matches, e.g. Caregiver.';
comment on column public.job_openings.closing_date is 'Last day to apply. The vacancy disappears from the website after this day.';

drop trigger if exists job_openings_set_updated_at on public.job_openings;
create trigger job_openings_set_updated_at before update on public.job_openings
  for each row execute function private.set_updated_at();
do $a$ begin perform private.enable_audit('public.job_openings'); exception when duplicate_object then null; end $a$;

alter table public.job_openings enable row level security;
drop policy if exists "job_openings: public read open" on public.job_openings;
create policy "job_openings: public read open" on public.job_openings
  for select to anon, authenticated
  using (status = 'published' and (closing_date is null or closing_date >= (now() at time zone 'utc')::date));
drop policy if exists "job_openings: staff read" on public.job_openings;
create policy "job_openings: staff read" on public.job_openings
  for select to authenticated using (public.has_permission('workforce.view'));
drop policy if exists "job_openings: staff create" on public.job_openings;
create policy "job_openings: staff create" on public.job_openings
  for insert to authenticated with check (public.has_permission('workforce.create'));
drop policy if exists "job_openings: staff edit" on public.job_openings;
create policy "job_openings: staff edit" on public.job_openings
  for update to authenticated
  using (public.has_permission('workforce.edit')) with check (public.has_permission('workforce.edit'));
drop policy if exists "job_openings: staff delete" on public.job_openings;
create policy "job_openings: staff delete" on public.job_openings
  for delete to authenticated using (public.has_permission('workforce.delete'));
revoke all on public.job_openings from anon, authenticated;
grant select on public.job_openings to anon;
grant select, insert, update, delete on public.job_openings to authenticated;
grant all on public.job_openings to service_role;

-- "Job vacancies" under Work With Us in the main menu.
insert into public.navigation_items (menu, label, href, parent_id, sort_order)
select 'main', 'Job vacancies', '/jobs', p.id, 15
from public.navigation_items p
where p.menu = 'main' and p.parent_id is null and p.label = 'Work With Us'
  and not exists (select 1 from public.navigation_items x where x.href = '/jobs');

-- ---------- Arrival check-in ----------
-- The care worker taps "I've arrived" when they start work. The time and the
-- phone's location are recorded once (with their permission) and the office sees
-- how far it was from the client's home. Like report locations, it is evidence:
-- only this function writes it, and it can't be changed afterwards.
alter table public.care_shifts
  add column if not exists arrived_at         timestamptz,
  add column if not exists arrival_status     text check (arrival_status in ('captured', 'denied', 'unavailable', 'not_supported')),
  add column if not exists arrival_lat        double precision check (arrival_lat between -90 and 90),
  add column if not exists arrival_lng        double precision check (arrival_lng between -180 and 180),
  add column if not exists arrival_accuracy_m real check (arrival_accuracy_m >= 0 and arrival_accuracy_m <= 100000),
  add column if not exists arrival_distance_m integer check (arrival_distance_m >= 0);
comment on column public.care_shifts.arrived_at is 'When the care worker checked in at the start of the visit.';
comment on column public.care_shifts.arrival_distance_m is 'How far the phone was from the client''s home pin at check-in, in metres.';

-- Straight-line distance in metres between two points (haversine).
create or replace function private.distance_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns integer
language sql
immutable
set search_path = ''
as $$
  select round(2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  )))::integer;
$$;

-- Only check_in_visit may set the arrival; the office can't edit it either.
create or replace function private.guard_shift_arrival()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('chasecare.checking_in', true) is distinct from 'on' and (
       new.arrived_at is distinct from old.arrived_at
    or new.arrival_status is distinct from old.arrival_status
    or new.arrival_lat is distinct from old.arrival_lat
    or new.arrival_lng is distinct from old.arrival_lng
    or new.arrival_accuracy_m is distinct from old.arrival_accuracy_m
    or new.arrival_distance_m is distinct from old.arrival_distance_m) then
    raise exception 'The arrival time and location cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists care_shifts_guard_arrival on public.care_shifts;
create trigger care_shifts_guard_arrival before update on public.care_shifts
  for each row execute function private.guard_shift_arrival();

create or replace function public.check_in_visit(
  shift uuid, loc_status text, lat double precision default null, lng double precision default null, accuracy real default null
)
returns table (arrived_at timestamptz, distance_m integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.care_shifts;
  c public.care_clients;
  d integer;
begin
  select * into s from public.care_shifts x where x.id = shift for update;
  if not found or s.worker_id is distinct from (select auth.uid()) then
    raise exception 'That visit is not yours' using errcode = '42501';
  end if;
  if s.status = 'cancelled' then raise exception 'This visit was cancelled' using errcode = '55000'; end if;
  if s.shift_date <> (now() at time zone 'utc')::date then
    raise exception 'You can only check in on the day of the visit' using errcode = '55000';
  end if;
  if s.arrived_at is not null then
    return query select s.arrived_at, s.arrival_distance_m;
    return;
  end if;
  if loc_status not in ('captured', 'denied', 'unavailable', 'not_supported') then
    raise exception 'Unknown location status' using errcode = '22023';
  end if;
  if loc_status = 'captured' and (lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180) then
    raise exception 'The location is incomplete' using errcode = '22023';
  end if;
  select * into c from public.care_clients x where x.id = s.client_id;
  if loc_status = 'captured' and c.home_lat is not null then
    d := private.distance_m(lat, lng, c.home_lat, c.home_lng);
  end if;
  perform set_config('chasecare.checking_in', 'on', true);
  update public.care_shifts x
  set arrived_at = now(),
      arrival_status = loc_status,
      arrival_lat = case when loc_status = 'captured' then lat end,
      arrival_lng = case when loc_status = 'captured' then lng end,
      arrival_accuracy_m = case when loc_status = 'captured' then least(greatest(accuracy, 0), 100000) end,
      arrival_distance_m = d
  where x.id = s.id;
  perform set_config('chasecare.checking_in', 'off', true);
  return query select now(), d;
end;
$$;
revoke all on function public.check_in_visit(uuid, text, double precision, double precision, real) from public;
grant execute on function public.check_in_visit(uuid, text, double precision, double precision, real) to authenticated;

-- Visits with their status. A visit counts as happening from check-in (even if
-- the worker is early), and the view now includes the arrival columns.
drop view if exists public.care_shift_status;
create view public.care_shift_status
with (security_invoker = true)
as
select
  s.*,
  r.id as report_id,
  r.reference as report_reference,
  case
    when s.status = 'cancelled' then 'cancelled'
    when r.id is not null then 'done'
    when (s.shift_date + s.end_time) + interval '2 hours' < now() then 'missed'
    when s.arrived_at is not null or (s.shift_date + s.start_time) <= now() then 'in_progress'
    else 'upcoming'
  end as visit_status
from public.care_shifts s
left join lateral (
  select cr.id, cr.reference
  from public.care_reports cr
  where cr.shift_id = s.id
     or (cr.shift_id is null and cr.worker_id = s.worker_id and cr.client_id = s.client_id and cr.visit_date = s.shift_date)
  order by (cr.shift_id = s.id) desc nulls last, cr.submitted_at
  limit 1
) r on true;
comment on view public.care_shift_status is 'Visits with their report, arrival check-in and status (upcoming, in_progress, done, missed, cancelled). Uses the reader''s own access rules.';
revoke all on public.care_shift_status from anon, authenticated;
grant select on public.care_shift_status to authenticated, service_role;

-- ---------- Patient and guardian ----------
-- Each client record (the patient) says who their guardian is: the family
-- member responsible for them, and how the patient is related to them.
-- Completed by the office; assigned care workers can read it with the address.
alter table public.care_clients
  add column if not exists guardian_name         text check (char_length(guardian_name) <= 120),
  add column if not exists guardian_phone        text check (char_length(guardian_phone) <= 40),
  add column if not exists guardian_relationship text check (char_length(guardian_relationship) <= 40);
comment on column public.care_clients.guardian_name is 'The patient''s guardian: the family member responsible for them.';
comment on column public.care_clients.guardian_relationship is 'How the patient is related to the guardian, e.g. Spouse, Child, Parent.';

-- ---------- Courses: who can join, WhatsApp group and materials ----------
-- A course can be limited to certain professions (Care Beyond Care: professional
-- health workers and teachers). Registrations must say which they are.
alter table public.courses
  add column if not exists eligible_professions text[] not null default '{}'
    check (eligible_professions <@ array['health_worker', 'teacher']::text[]);
comment on column public.courses.eligible_professions is 'Empty: open to everyone. Otherwise only these professions can register (health_worker, teacher).';

alter table public.course_registrations
  add column if not exists profession text check (profession in ('health_worker', 'teacher'));
comment on column public.course_registrations.profession is 'The profession the learner gave, for courses limited to certain professions.';

update public.courses set eligible_professions = array['health_worker', 'teacher']
where slug = 'care-beyond-care' and eligible_professions = '{}';

-- The course WhatsApp group and materials folder (slides, handouts, recordings).
-- Kept out of the public courses table: only Academy staff and enrolled learners see them.
create table if not exists public.course_links (
  course_id          uuid primary key references public.courses (id) on delete cascade,
  whatsapp_group_url text check (whatsapp_group_url ~* '^https://(chat\.whatsapp\.com|wa\.me)/' and char_length(whatsapp_group_url) <= 300),
  materials_url      text check (materials_url ~* '^https://' and char_length(materials_url) <= 500),
  updated_at         timestamptz not null default now()
);
comment on table public.course_links is 'Private links for a course: its WhatsApp group and materials folder. Shown to enrolled learners only.';
drop trigger if exists course_links_set_updated_at on public.course_links;
create trigger course_links_set_updated_at before update on public.course_links
  for each row execute function private.set_updated_at();
alter table public.course_links enable row level security;
drop policy if exists "course_links: staff read" on public.course_links;
create policy "course_links: staff read" on public.course_links
  for select to authenticated using (public.has_permission('academy.view'));
drop policy if exists "course_links: manage" on public.course_links;
create policy "course_links: manage" on public.course_links
  for all to authenticated using (public.has_permission('academy.edit')) with check (public.has_permission('academy.edit'));
revoke all on public.course_links from anon, authenticated;
grant select, insert, update, delete on public.course_links to authenticated;
grant all on public.course_links to service_role;

-- For a learner: the links of a course they are enrolled on (nothing otherwise).
create or replace function public.my_course_links(course uuid)
returns table (whatsapp_group_url text, materials_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select l.whatsapp_group_url, l.materials_url
  from public.course_links l
  where l.course_id = course
    and ((private.my_enrolment(course)).id is not null or public.has_permission('academy.view'));
$$;
revoke all on function public.my_course_links(uuid) from public;
grant execute on function public.my_course_links(uuid) to authenticated;

-- Registration now takes the learner's profession and enforces the course's limit.
drop function if exists public.register_for_course(uuid, text, boolean, text, text, boolean, text, text, text, integer, text, text, text, uuid);
create or replace function public.register_for_course(
  course        uuid,
  full_name     text,
  consent_given boolean,
  email         text default null,
  phone         text default null,
  whatsapp      boolean default false,
  attend_mode   text default 'either',
  learner_type  text default 'individual',
  organisation  text default null,
  group_size    integer default 1,
  location      text default null,
  needs         text default null,
  website       text default null,  -- honeypot
  session       uuid default null,  -- the date chosen, if any
  profession    text default null   -- health_worker / teacher, for limited courses
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c          public.courses;
  new_id     uuid;
  clean_mail text := nullif(lower(trim(email)), '');
  clean_tel  text := nullif(trim(phone), '');
  mode       text := coalesce(nullif(attend_mode, ''), 'either');
  kind       text := coalesce(nullif(learner_type, ''), 'individual');
  people     integer := coalesce(group_size, 1);
  job        text := nullif(trim(profession), '');
  s          public.course_sessions;
begin
  if nullif(trim(website), '') is not null then
    return gen_random_uuid();
  end if;
  if consent_given is not true then
    raise exception 'Consent is required' using errcode = '22023';
  end if;
  if char_length(coalesce(trim(full_name), '')) < 2 then
    raise exception 'Name is required' using errcode = '22023';
  end if;
  if clean_mail is null and clean_tel is null then
    raise exception 'An email address or phone number is required' using errcode = '22023';
  end if;
  if mode not in ('in_person', 'online', 'either') then mode := 'either'; end if;
  if kind not in ('individual', 'parent', 'student', 'professional', 'organisation') then kind := 'individual'; end if;
  if kind <> 'organisation' then people := 1; end if;
  if people < 1 or people > 200 then
    raise exception 'Enter how many people (1 to 200)' using errcode = '22023';
  end if;
  if job is not null and job not in ('health_worker', 'teacher') then job := null; end if;

  select * into c from public.courses x where x.id = course;
  if not found or c.status <> 'published' then
    raise exception 'This course is not open for registration' using errcode = 'P0002';
  end if;
  -- Courses limited to certain professions.
  if cardinality(c.eligible_professions) > 0 and (job is null or not job = any (c.eligible_professions)) then
    raise exception 'This course is only for professional health workers and teachers' using errcode = '22023';
  end if;
  -- Only offer what the course is delivered as.
  if c.delivery_mode = 'in_person' then mode := 'in_person';
  elsif c.delivery_mode = 'online' then mode := 'online';
  end if;
  -- A chosen date must belong to this course, still be open, and have room.
  if session is not null then
    select * into s from public.course_sessions x where x.id = session and x.course_id = c.id for update;
    if not found or s.status <> 'open' or s.starts_on < current_date then
      raise exception 'That date is no longer available. Please choose another date.' using errcode = 'P0002';
    end if;
    if s.delivery in ('in_person', 'online') then mode := s.delivery; end if;
    if s.places is not null and private.session_places_taken(s.id) + people > s.places then
      raise exception 'Sorry, there are not enough places left on that date. Please choose another date.' using errcode = '53400';
    end if;
  end if;
  -- At most 10 registrations per email address per hour, across courses.
  if clean_mail is not null and (
    select count(*) from public.course_registrations r where lower(r.email) = clean_mail and r.created_at > now() - interval '1 hour'
  ) >= 10 then
    raise exception 'Too many registrations. Please try again later.' using errcode = '54000';
  end if;

  insert into public.course_registrations (course_id, session_id, full_name, email, phone, whatsapp, attend_mode, learner_type,
                                           organisation, group_size, location, needs, profession)
  values (c.id, s.id, left(trim(full_name), 120), clean_mail, left(clean_tel, 40), coalesce(whatsapp, false) and clean_tel is not null,
          mode, kind, nullif(left(trim(organisation), 200), ''), people,
          nullif(left(trim(location), 120), ''), nullif(left(trim(needs), 1000), ''), job)
  returning id into new_id;
  return new_id;
exception
  when unique_violation then
    raise exception 'You are already registered for this course' using errcode = '23505';
end;
$$;
revoke all on function public.register_for_course(uuid, text, boolean, text, text, boolean, text, text, text, integer, text, text, text, uuid, text) from public;
grant execute on function public.register_for_course(uuid, text, boolean, text, text, boolean, text, text, text, integer, text, text, text, uuid, text) to anon, authenticated;
