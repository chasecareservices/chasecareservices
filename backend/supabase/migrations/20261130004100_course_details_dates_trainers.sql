-- =============================================================================
-- Full course pages (owner request, 30 Nov 2026):
--   courses (new columns)  who_for, entry_requirements, syllabus, assessment, what_to_bring, venue
--   course_sessions        upcoming dates: when, where, how, places, trainer
--   course_trainers        which trainers teach a course (trainers are team_members with kind 'trainer')
--   course_dates(course)   public list of upcoming dates with places left
--   course_trainer_profiles(course)  public trainer profiles for a course
--   course_registrations.session_id  the date someone registered for
-- Safe to run more than once.
-- =============================================================================

-- ---------- Course details ----------
alter table public.courses
  add column if not exists who_for            text check (char_length(who_for) <= 1000),
  add column if not exists entry_requirements text check (char_length(entry_requirements) <= 1000),
  add column if not exists syllabus           text[] not null default '{}',
  add column if not exists assessment         text check (char_length(assessment) <= 1000),
  add column if not exists what_to_bring      text check (char_length(what_to_bring) <= 1000),
  add column if not exists venue              text check (char_length(venue) <= 300);

comment on column public.courses.syllabus is 'Topics covered, in order (one per item). Shown as the course content for courses without online lessons.';
comment on column public.courses.venue is 'Usual training venue, used when a date has no location of its own.';

-- ---------- Trainers ----------
alter table public.team_members drop constraint if exists team_members_kind_check;
alter table public.team_members add constraint team_members_kind_check check (kind in ('board', 'team', 'trainer'));
alter table public.team_members add column if not exists qualifications text check (char_length(qualifications) <= 500);

create table if not exists public.course_trainers (
  course_id  uuid not null references public.courses (id) on delete cascade,
  trainer_id uuid not null references public.team_members (id) on delete cascade,
  sort_order integer not null default 0,
  primary key (course_id, trainer_id)
);
comment on table public.course_trainers is 'Which trainers teach which course.';

-- ---------- Dates ----------
create table if not exists public.course_sessions (
  id          uuid primary key default gen_random_uuid(),
  course_id   uuid not null references public.courses (id) on delete cascade,
  starts_on   date not null,
  ends_on     date,
  time_text   text check (char_length(time_text) <= 120),          -- e.g. "9:00am – 4:00pm"
  location    text check (char_length(location) <= 300),           -- empty: the course's venue
  delivery    text not null default 'in_person' check (delivery in ('in_person', 'online', 'blended')),
  places      integer check (places is null or places between 1 and 500),  -- empty: no limit
  trainer_id  uuid references public.team_members (id) on delete set null,
  status      text not null default 'open' check (status in ('open', 'closed', 'cancelled')),
  note        text check (char_length(note) <= 300),               -- shown on the website, e.g. "Saturdays only"
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);
comment on table public.course_sessions is 'Upcoming dates for Academy courses, shown on course pages with places left.';
create index if not exists course_sessions_course_idx on public.course_sessions (course_id, starts_on);

drop trigger if exists course_sessions_set_updated_at on public.course_sessions;
create trigger course_sessions_set_updated_at before update on public.course_sessions
  for each row execute function private.set_updated_at();

alter table public.course_registrations
  add column if not exists session_id uuid references public.course_sessions (id) on delete set null;
create index if not exists course_registrations_session_idx on public.course_registrations (session_id);

-- Places already taken on a date: everyone registered for it who hasn't cancelled.
create or replace function private.session_places_taken(session uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(r.group_size), 0)::integer
  from public.course_registrations r
  where r.session_id = session and r.status <> 'cancelled';
$$;

-- ---------- Public lists for course pages ----------
create or replace function public.course_dates(course uuid)
returns table (id uuid, starts_on date, ends_on date, time_text text, location text, delivery text,
               places integer, places_left integer, note text, trainer_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.starts_on, s.ends_on, s.time_text, coalesce(nullif(s.location, ''), c.venue), s.delivery,
         s.places,
         case when s.places is null then null else greatest(s.places - private.session_places_taken(s.id), 0) end,
         s.note,
         case when t.status = 'published' then t.full_name end
  from public.course_sessions s
  join public.courses c on c.id = s.course_id and c.status = 'published'
  left join public.team_members t on t.id = s.trainer_id
  where s.course_id = course and s.status = 'open' and s.starts_on >= current_date
  order by s.starts_on, s.time_text;
$$;

create or replace function public.course_trainer_profiles(course uuid)
returns table (id uuid, full_name text, job_title text, qualifications text, bio text, photo_path text, photo_crop jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.full_name, t.position, t.qualifications, t.bio, t.photo_path, to_jsonb(t.photo_crop)
  from public.course_trainers ct
  join public.courses c on c.id = ct.course_id and c.status = 'published'
  join public.team_members t on t.id = ct.trainer_id and t.status = 'published'
  where ct.course_id = course
  order by ct.sort_order, t.full_name;
$$;

-- ---------- Registration with a date ----------
drop function if exists public.register_for_course(uuid, text, boolean, text, text, boolean, text, text, text, integer, text, text, text);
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
  session       uuid default null   -- the date chosen, if any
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

  select * into c from public.courses x where x.id = course;
  if not found or c.status <> 'published' then
    raise exception 'This course is not open for registration' using errcode = 'P0002';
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
                                           organisation, group_size, location, needs)
  values (c.id, s.id, left(trim(full_name), 120), clean_mail, left(clean_tel, 40), coalesce(whatsapp, false) and clean_tel is not null,
          mode, kind, nullif(left(trim(organisation), 200), ''), people,
          nullif(left(trim(location), 120), ''), nullif(left(trim(needs), 1000), ''))
  returning id into new_id;
  return new_id;
exception
  when unique_violation then
    raise exception 'You are already registered for this course' using errcode = '23505';
end;
$$;

-- ---------- Access ----------
alter table public.course_sessions enable row level security;
alter table public.course_trainers enable row level security;

drop policy if exists "course_sessions: staff read" on public.course_sessions;
create policy "course_sessions: staff read" on public.course_sessions
  for select to authenticated using (public.has_permission('academy.view'));
drop policy if exists "course_sessions: add" on public.course_sessions;
create policy "course_sessions: add" on public.course_sessions
  for insert to authenticated with check (public.has_permission('academy.create'));
drop policy if exists "course_sessions: update" on public.course_sessions;
create policy "course_sessions: update" on public.course_sessions
  for update to authenticated using (public.has_permission('academy.edit')) with check (public.has_permission('academy.edit'));
drop policy if exists "course_sessions: delete" on public.course_sessions;
create policy "course_sessions: delete" on public.course_sessions
  for delete to authenticated using (public.has_permission('academy.delete'));

drop policy if exists "course_trainers: staff read" on public.course_trainers;
create policy "course_trainers: staff read" on public.course_trainers
  for select to authenticated using (public.has_permission('academy.view'));
drop policy if exists "course_trainers: manage" on public.course_trainers;
create policy "course_trainers: manage" on public.course_trainers
  for all to authenticated using (public.has_permission('academy.edit')) with check (public.has_permission('academy.edit'));

revoke all on public.course_sessions, public.course_trainers from anon;
grant select, insert, update, delete on public.course_sessions, public.course_trainers to authenticated;
revoke truncate, references, trigger on public.course_sessions, public.course_trainers from authenticated;
grant all on public.course_sessions, public.course_trainers to service_role;

revoke all on function private.session_places_taken(uuid) from public;
revoke all on function public.course_dates(uuid), public.course_trainer_profiles(uuid) from public;
grant execute on function public.course_dates(uuid), public.course_trainer_profiles(uuid) to anon, authenticated;
revoke all on function public.register_for_course(uuid, text, boolean, text, text, boolean, text, text, text, integer, text, text, text, uuid) from public;
grant execute on function public.register_for_course(uuid, text, boolean, text, text, boolean, text, text, text, integer, text, text, text, uuid) to anon, authenticated;

do $a$ begin perform private.enable_audit('public.course_sessions'); exception when duplicate_object then null; end $a$;
