-- Course registrations: people registering for a ChaseCare Academy course on the website.
--
--   course_registrations       one row per person (or organisation) per course
--   register_for_course(...)   the website's registration form (anyone, no sign-in)
--   course_registration_counts() new registrations for the dashboard
--
-- Staff with academy.view see registrations; academy.edit changes their status and notes.
-- Personal-data export, erasure and retention now include course registrations.

create table public.course_registrations (
  id               uuid primary key default gen_random_uuid(),
  course_id        uuid not null references public.courses (id) on delete cascade,
  full_name        text not null check (char_length(full_name) between 2 and 120),
  email            text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  phone            text check (char_length(phone) <= 40),
  whatsapp         boolean not null default false,          -- the phone number is on WhatsApp
  attend_mode      text not null default 'either' check (attend_mode in ('in_person', 'online', 'either')),
  learner_type     text not null default 'individual'
                   check (learner_type in ('individual', 'parent', 'student', 'professional', 'organisation')),
  organisation     text check (char_length(organisation) <= 200),
  group_size       integer not null default 1 check (group_size between 1 and 200),
  location         text check (char_length(location) <= 120),  -- town / country
  needs            text check (char_length(needs) <= 1000),    -- access needs, questions
  status           text not null default 'new' check (status in ('new', 'contacted', 'enrolled', 'waitlist', 'cancelled')),
  staff_note       text check (char_length(staff_note) <= 2000),
  enrolled_user_id uuid references auth.users (id) on delete set null,
  source           text not null default 'website' check (source in ('website', 'staff')),
  consent_version  text not null default 'v1',
  confirmed_at     timestamptz,                               -- confirmation email sent
  notified_at      timestamptz,                               -- office alert sent
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (email is not null or phone is not null),
  check (learner_type = 'organisation' or group_size = 1)
);
comment on table public.course_registrations is 'Registrations for ChaseCare Academy courses made on the website (or by staff).';
create index course_registrations_course_idx on public.course_registrations (course_id, created_at desc);
create index course_registrations_status_idx on public.course_registrations (status, created_at desc);
create unique index course_registrations_one_per_email on public.course_registrations (course_id, lower(email))
  where email is not null and status <> 'cancelled';

create trigger course_registrations_set_updated_at before update on public.course_registrations
  for each row execute function private.set_updated_at();

-- ---------- The website's registration form ----------
create function public.register_for_course(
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
  website       text default null   -- honeypot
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
  -- At most 10 registrations per email address per hour, across courses.
  if clean_mail is not null and (
    select count(*) from public.course_registrations r where lower(r.email) = clean_mail and r.created_at > now() - interval '1 hour'
  ) >= 10 then
    raise exception 'Too many registrations. Please try again later.' using errcode = '54000';
  end if;

  insert into public.course_registrations (course_id, full_name, email, phone, whatsapp, attend_mode, learner_type,
                                           organisation, group_size, location, needs)
  values (c.id, left(trim(full_name), 120), clean_mail, left(clean_tel, 40), coalesce(whatsapp, false) and clean_tel is not null,
          mode, kind, nullif(left(trim(organisation), 200), ''), people,
          nullif(left(trim(location), 120), ''), nullif(left(trim(needs), 1000), ''))
  returning id into new_id;
  return new_id;
exception
  when unique_violation then
    raise exception 'You are already registered for this course' using errcode = '23505';
end;
$$;

-- New registrations waiting for the office, for the dashboard.
create function public.course_registration_counts()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object('new', count(*) filter (where r.status = 'new'), 'open', count(*) filter (where r.status in ('new', 'contacted', 'waitlist')))
  from public.course_registrations r;
$$;

-- ---------- Access ----------
alter table public.course_registrations enable row level security;
create policy "course_registrations: staff read" on public.course_registrations
  for select to authenticated using (public.has_permission('academy.view'));
create policy "course_registrations: staff add" on public.course_registrations
  for insert to authenticated with check (public.has_permission('academy.create') and source = 'staff');
create policy "course_registrations: staff update" on public.course_registrations
  for update to authenticated using (public.has_permission('academy.edit')) with check (public.has_permission('academy.edit'));
create policy "course_registrations: delete" on public.course_registrations
  for delete to authenticated using (public.has_permission('academy.delete'));

revoke all on public.course_registrations from anon;
grant select, insert, update, delete on public.course_registrations to authenticated;
revoke truncate, references, trigger on public.course_registrations from authenticated;
grant all on public.course_registrations to service_role;

revoke all on function public.register_for_course(uuid, text, boolean, text, text, boolean, text, text, text, integer, text, text, text),
  public.course_registration_counts() from public;
grant execute on function public.register_for_course(uuid, text, boolean, text, text, boolean, text, text, text, integer, text, text, text) to anon, authenticated;
grant execute on function public.course_registration_counts() to authenticated;

select private.enable_audit('public.course_registrations');

-- ---------- Personal data: include course registrations ----------
create or replace function public.person_data(lookup text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  e   text := lower(trim(lookup));
  uid uuid;
  out jsonb;
begin
  if not public.has_permission('users.view') then
    raise exception 'Owner access needed' using errcode = '42501';
  end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter an email address' using errcode = '22023';
  end if;
  select id into uid from auth.users where lower(email) = e;

  out := jsonb_build_object(
    'email', e,
    'exported_at', now(),
    'enquiries', coalesce((select jsonb_agg(jsonb_build_object(
        'received', q.created_at, 'type', q.enquiry_type, 'status', q.status, 'name', q.full_name, 'phone', q.phone,
        'country', q.country, 'subject', q.subject, 'message', q.message, 'details', q.payload,
        'office_notes', coalesce((select jsonb_agg(jsonb_build_object('at', n.created_at, 'note', n.body) order by n.created_at)
                                  from public.enquiry_notes n where n.enquiry_id = q.id), '[]'))
        order by q.created_at) from public.enquiries q where lower(q.email) = e), '[]'),
    'newsletter', (select jsonb_build_object('status', s.status, 'name', s.full_name, 'signed_up', s.created_at, 'confirmed', s.confirmed_at, 'unsubscribed', s.unsubscribed_at)
                   from public.newsletter_subscribers s where s.email = e),
    'event_registrations', coalesce((select jsonb_agg(jsonb_build_object(
        'event', ev.title, 'date', ev.starts_at, 'name', r.full_name, 'phone', r.phone, 'joining', r.attend_mode,
        'organisation', r.organisation, 'notes', r.needs, 'status', r.status, 'registered', r.created_at) order by r.created_at)
        from public.event_registrations r join public.community_events ev on ev.id = r.event_id where lower(r.email) = e), '[]'),
    'course_registrations', coalesce((select jsonb_agg(jsonb_build_object(
        'course', co.title, 'name', cr.full_name, 'phone', cr.phone, 'whatsapp', cr.whatsapp, 'joining', cr.attend_mode,
        'registering_as', cr.learner_type, 'organisation', cr.organisation, 'people', cr.group_size, 'location', cr.location,
        'notes', cr.needs, 'status', cr.status, 'registered', cr.created_at) order by cr.created_at)
        from public.course_registrations cr join public.courses co on co.id = cr.course_id where lower(cr.email) = e), '[]'),
    'job_applications', coalesce((select jsonb_agg(jsonb_build_object(
        'applied', a.created_at, 'name', a.full_name, 'phone', a.phone, 'role', a.role_applied, 'location', a.location,
        'availability', a.availability, 'experience', a.experience, 'stage', a.stage,
        'checks', coalesce((select jsonb_agg(jsonb_build_object('check', c.check_key, 'status', c.status, 'note', c.note)) from public.recruitment_checks c where c.applicant_id = a.id), '[]'),
        'office_notes', coalesce((select jsonb_agg(jsonb_build_object('at', n.created_at, 'note', n.body)) from public.recruitment_notes n where n.applicant_id = a.id), '[]'))
        order by a.created_at) from public.recruitment_applicants a where lower(a.email) = e), '[]'),
    'account', case when uid is null then null else jsonb_build_object(
        'created', (select created_at from auth.users where id = uid),
        'last_sign_in', (select last_sign_in_at from auth.users where id = uid),
        'profile', (select jsonb_build_object('name', p.full_name, 'phone', p.phone, 'active', p.is_active) from public.profiles p where p.id = uid),
        'roles', coalesce((select jsonb_agg(r.role_key) from public.user_roles r where r.user_id = uid), '[]'),
        'family_of', coalesce((select jsonb_agg(jsonb_build_object('client', c.full_name, 'relationship', l.relationship))
                               from public.care_family_links l join public.care_clients c on c.id = l.client_id where l.user_id = uid), '[]'),
        'worker_profile', (select to_jsonb(w) - 'worker_id' - 'updated_by' from public.worker_profiles w where w.worker_id = uid),
        'availability', coalesce((select jsonb_agg(jsonb_build_object('weekday', a.weekday, 'from', a.start_time, 'to', a.end_time)) from public.worker_availability a where a.worker_id = uid), '[]'),
        'time_off', coalesce((select jsonb_agg(jsonb_build_object('from', t.starts_on, 'to', t.ends_on, 'kind', t.kind, 'note', t.note)) from public.worker_time_off t where t.worker_id = uid), '[]'),
        'documents_and_checks', coalesce((select jsonb_agg(jsonb_build_object('type', c.doc_type, 'reference', c.reference, 'issued', c.issued_on, 'expires', c.expires_on, 'status', c.status)) from public.worker_credentials c where c.worker_id = uid), '[]'),
        'courses', coalesce((select jsonb_agg(jsonb_build_object('course', co.title, 'status', en.status, 'enrolled', en.enrolled_at, 'completed', en.completed_at))
                             from public.course_enrolments en join public.courses co on co.id = en.course_id where en.user_id = uid), '[]'),
        'certificates', coalesce((select jsonb_agg(jsonb_build_object('number', c.number, 'course', c.course_title, 'completed', c.completed_on, 'revoked', c.revoked_at is not null)) from public.certificates c where c.user_id = uid), '[]'),
        'wellbeing_requests', coalesce((select jsonb_agg(jsonb_build_object('reference', w.reference, 'kind', w.kind, 'sent', w.created_at, 'message', w.message, 'status', w.status)) from public.wellbeing_requests w where w.worker_id = uid), '[]'),
        'policies_read', coalesce((select jsonb_agg(jsonb_build_object('policy', po.title, 'version', a.version, 'at', a.acknowledged_at))
                                   from public.policy_acknowledgements a join public.policies po on po.id = a.policy_id where a.user_id = uid), '[]'),
        'care_records', jsonb_build_object(
            'visit_reports_written', (select count(*) from public.care_reports r where r.worker_id = uid),
            'visits_booked', (select count(*) from public.care_shifts s where s.worker_id = uid),
            'incident_reports_written', (select count(*) from public.care_incidents i where i.reported_by = uid),
            'note', 'Care records are about the clients and are kept under the care-records retention rules. Ask the office for copies of specific records.')
      ) end
  );
  return out;
end;
$$;

create or replace function public.erase_person(lookup text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  e        text := lower(trim(lookup));
  enq      text[];
  notes    text[];
  subs     text[];
  regs     text[];
  cregs    text[];
  apps     text[];
  uid      uuid;
  summary  jsonb;
begin
  if not public.has_permission('users.edit') then
    raise exception 'Only the owner can erase personal data' using errcode = '42501';
  end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter an email address' using errcode = '22023';
  end if;

  select coalesce(array_agg(id::text), '{}') into enq from public.enquiries where lower(email) = e;
  select coalesce(array_agg(n.id::text), '{}') into notes from public.enquiry_notes n where n.enquiry_id::text = any (enq);
  select coalesce(array_agg(id::text), '{}') into subs from public.newsletter_subscribers where email = e;
  select coalesce(array_agg(id::text), '{}') into regs from public.event_registrations where lower(email) = e;
  select coalesce(array_agg(id::text), '{}') into cregs from public.course_registrations where lower(email) = e;
  -- Applications that became a care worker account are kept with the account.
  select coalesce(array_agg(id::text), '{}') into apps from public.recruitment_applicants where lower(email) = e and worker_id is null;

  delete from public.enquiries where id::text = any (enq);
  delete from public.newsletter_subscribers where id::text = any (subs);
  delete from public.event_registrations where id::text = any (regs);
  delete from public.course_registrations where id::text = any (cregs);
  delete from public.recruitment_applicants where id::text = any (apps);

  -- The activity log kept copies of these rows (including the deletions just made): remove them.
  perform private.scrub_audit(array['enquiries', 'enquiry_notes'], enq || notes);
  perform private.scrub_audit(array['newsletter_subscribers'], subs);
  perform private.scrub_audit(array['event_registrations'], regs);
  perform private.scrub_audit(array['course_registrations'], cregs);
  perform private.scrub_audit(array['recruitment_applicants', 'recruitment_checks', 'recruitment_notes'], apps);

  select id into uid from auth.users where lower(email) = e;
  summary := jsonb_build_object(
    'enquiries', coalesce(array_length(enq, 1), 0),
    'newsletter', coalesce(array_length(subs, 1), 0),
    'event_registrations', coalesce(array_length(regs, 1), 0),
    'course_registrations', coalesce(array_length(cregs, 1), 0),
    'job_applications', coalesce(array_length(apps, 1), 0),
    'has_account', uid is not null,
    'account_roles', coalesce((select jsonb_agg(role_key) from public.user_roles where user_id = uid), '[]')
  );
  -- A record that an erasure happened, without the person's details.
  insert into public.audit_log (actor_id, action, table_name, record_id, new_data)
  values ((select auth.uid()), 'DELETE', 'personal_data_erasure', null, summary - 'account_roles');
  return summary;
end;
$$;

create or replace function public.apply_retention()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  months integer;
  enq    text[];
  notes  text[];
  subs   text[];
  regs   text[];
  cregs  text[];
begin
  if not (public.has_permission('users.edit') or coalesce((select auth.role()), '') = 'service_role') then
    raise exception 'Only the owner can run retention' using errcode = '42501';
  end if;
  select retention_enquiry_months into months from private.security_settings;
  if months is null then
    return jsonb_build_object('skipped', 'retention is switched off');
  end if;
  -- Closed or converted enquiries untouched for the retention period (converted ones live on as clients/applicants).
  select coalesce(array_agg(id::text), '{}') into enq from public.enquiries
  where status in ('closed', 'converted') and updated_at < now() - make_interval(months => months);
  select coalesce(array_agg(n.id::text), '{}') into notes from public.enquiry_notes n where n.enquiry_id::text = any (enq);
  -- Newsletter sign-ups never confirmed within 30 days.
  select coalesce(array_agg(id::text), '{}') into subs from public.newsletter_subscribers
  where status = 'pending' and created_at < now() - interval '30 days';
  -- Registrations for events that ended more than the retention period ago.
  select coalesce(array_agg(r.id::text), '{}') into regs from public.event_registrations r join public.community_events ev on ev.id = r.event_id
  where coalesce(ev.ends_at, ev.starts_at) < now() - make_interval(months => months);
  -- Course registrations that were cancelled or turned into an enrolment, untouched for the retention period.
  select coalesce(array_agg(id::text), '{}') into cregs from public.course_registrations
  where status in ('cancelled', 'enrolled') and updated_at < now() - make_interval(months => months);

  delete from public.enquiries where id::text = any (enq);
  delete from public.newsletter_subscribers where id::text = any (subs);
  delete from public.event_registrations where id::text = any (regs);
  delete from public.course_registrations where id::text = any (cregs);
  perform private.scrub_audit(array['enquiries', 'enquiry_notes'], enq || notes);
  perform private.scrub_audit(array['newsletter_subscribers'], subs);
  perform private.scrub_audit(array['event_registrations'], regs);
  perform private.scrub_audit(array['course_registrations'], cregs);
  return jsonb_build_object('enquiries', coalesce(array_length(enq, 1), 0), 'newsletter', coalesce(array_length(subs, 1), 0), 'event_registrations', coalesce(array_length(regs, 1), 0), 'course_registrations', coalesce(array_length(cregs, 1), 0), 'months', months);
end;
$$;
