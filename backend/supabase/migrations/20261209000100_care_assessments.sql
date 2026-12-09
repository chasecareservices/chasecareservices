-- =============================================================================
-- Care assessments.
--   * assessment_templates: forms built in the dashboard (sections and questions),
--     one or more per service (elderly, autism, disability, respite). Editable;
--     each change to the questions raises the version number.
--   * care_assessments: one assessment of one person. The office books it from a
--     care request (or for an existing client) and picks a nurse. The questions are
--     copied in when it is booked, so later template changes don't alter it.
--     The nurse fills it in on her phone (saved as she goes), signs and submits;
--     the office reviews and approves it (or sends it back).
-- Safe to run more than once.
-- =============================================================================

-- ---------- Checking a form's structure ----------
-- sections = [{ "id", "title", "questions": [{ "id", "label", "type", "options"?, "required"?, "help"? }] }]
create or replace function private.valid_form_sections(sections jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  s jsonb;
  q jsonb;
  ids text[] := array[]::text[];
begin
  if sections is null or jsonb_typeof(sections) <> 'array' or jsonb_array_length(sections) > 40 then
    return false;
  end if;
  for s in select * from jsonb_array_elements(sections) loop
    if jsonb_typeof(s) <> 'object'
       or coalesce(s ->> 'id', '') !~ '^[a-z0-9_]{1,40}$'
       or char_length(coalesce(s ->> 'title', '')) not between 1 and 200
       or jsonb_typeof(s -> 'questions') is distinct from 'array'
       or jsonb_array_length(s -> 'questions') > 60 then
      return false;
    end if;
    if (s ->> 'id') = any (ids) then return false; end if;
    ids := ids || (s ->> 'id');
    for q in select * from jsonb_array_elements(s -> 'questions') loop
      if jsonb_typeof(q) <> 'object'
         or coalesce(q ->> 'id', '') !~ '^[a-z0-9_]{1,40}$'
         or char_length(coalesce(q ->> 'label', '')) not between 1 and 300
         or coalesce(q ->> 'type', '') not in ('short', 'long', 'yesno', 'choice', 'multi', 'date', 'number', 'scale')
         or char_length(coalesce(q ->> 'help', '')) > 300 then
        return false;
      end if;
      if (q ->> 'id') = any (ids) then return false; end if;
      ids := ids || (q ->> 'id');
      if (q ->> 'type') in ('choice', 'multi') and (
           jsonb_typeof(q -> 'options') is distinct from 'array'
           or jsonb_array_length(q -> 'options') not between 1 and 30
           or exists (select 1 from jsonb_array_elements(q -> 'options') o
                      where jsonb_typeof(o) <> 'string' or char_length(o #>> '{}') not between 1 and 150)) then
        return false;
      end if;
    end loop;
  end loop;
  return true;
end;
$$;

-- ---------- Templates ----------
create table if not exists public.assessment_templates (
  id          uuid primary key default gen_random_uuid(),
  service     text not null check (service in ('elderly', 'autism', 'disability', 'respite', 'general')),
  kind        text not null default 'assessment' check (kind in ('assessment', 'care_plan')),
  name        text not null check (char_length(name) between 2 and 120),
  description text check (char_length(description) <= 500),
  sections    jsonb not null default '[]'::jsonb check (private.valid_form_sections(sections)),
  version     integer not null default 1,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users (id) on delete set null,
  unique (kind, name)
);
comment on table public.assessment_templates is 'Assessment and care plan forms built in the dashboard, per service.';

-- A change to the questions makes a new version; already-booked assessments keep their copy.
create or replace function private.bump_template_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.sections is distinct from old.sections then
    new.version := old.version + 1;
  end if;
  new.updated_by := coalesce((select auth.uid()), new.updated_by);
  return new;
end;
$$;
drop trigger if exists assessment_templates_version on public.assessment_templates;
create trigger assessment_templates_version before update on public.assessment_templates
  for each row execute function private.bump_template_version();
drop trigger if exists assessment_templates_set_updated_at on public.assessment_templates;
create trigger assessment_templates_set_updated_at before update on public.assessment_templates
  for each row execute function private.set_updated_at();

alter table public.assessment_templates enable row level security;
drop policy if exists "assessment_templates: office read" on public.assessment_templates;
create policy "assessment_templates: office read" on public.assessment_templates
  for select to authenticated using (public.has_permission('clients.view') or public.has_permission('care_ops.view'));
drop policy if exists "assessment_templates: office write" on public.assessment_templates;
create policy "assessment_templates: office write" on public.assessment_templates
  for all to authenticated
  using (public.has_permission('clients.edit'))
  with check (public.has_permission('clients.edit'));
revoke all on public.assessment_templates from anon, authenticated;
grant select, insert, update, delete on public.assessment_templates to authenticated;
grant all on public.assessment_templates to service_role;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'audit_row_change' and tgrelid = 'public.assessment_templates'::regclass) then
    perform private.enable_audit('public.assessment_templates');
  end if;
end $$;

-- ---------- Assessments ----------
create table if not exists public.care_assessments (
  id                   uuid primary key default gen_random_uuid(),
  template_id          uuid references public.assessment_templates (id) on delete set null,
  template_name        text not null check (char_length(template_name) <= 120),
  template_version     integer not null default 1,
  service              text not null check (service in ('elderly', 'autism', 'disability', 'respite', 'general')),
  sections             jsonb not null check (private.valid_form_sections(sections)),   -- the questions, copied when booked
  answers              jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) <= 200000),
  person_name          text not null check (char_length(person_name) between 2 and 120),
  enquiry_id           uuid references public.enquiries (id) on delete set null,
  client_id            uuid references public.care_clients (id) on delete set null,
  assessor_id          uuid references public.profiles (id) on delete set null,
  visit_at             timestamptz,
  visit_address        text check (char_length(visit_address) <= 300),
  status               text not null default 'booked' check (status in ('booked', 'in_progress', 'submitted', 'approved', 'cancelled')),
  nurse_signature      text check (nurse_signature ~ '^data:image/png;base64,' and char_length(nurse_signature) <= 150000),
  family_signer_name   text check (char_length(family_signer_name) <= 120),
  family_signature     text check (family_signature ~ '^data:image/png;base64,' and char_length(family_signature) <= 150000),
  submitted_at         timestamptz,
  submitted_by         uuid references public.profiles (id) on delete set null,
  approved_at          timestamptz,
  approved_by          uuid references public.profiles (id) on delete set null,
  office_notes         text check (char_length(office_notes) <= 2000),
  created_by           uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint care_assessments_submitted_signed check (status not in ('submitted', 'approved') or nurse_signature is not null)
);
comment on table public.care_assessments is 'A care assessment of one person, done by a nurse at a home visit.';
create index if not exists care_assessments_status_idx on public.care_assessments (status, visit_at);
create index if not exists care_assessments_assessor_idx on public.care_assessments (assessor_id, status);
create index if not exists care_assessments_enquiry_idx on public.care_assessments (enquiry_id);
create index if not exists care_assessments_client_idx on public.care_assessments (client_id);

drop trigger if exists care_assessments_set_updated_at on public.care_assessments;
create trigger care_assessments_set_updated_at before update on public.care_assessments
  for each row execute function private.set_updated_at();

alter table public.care_assessments enable row level security;
drop policy if exists "care_assessments: office read" on public.care_assessments;
create policy "care_assessments: office read" on public.care_assessments
  for select to authenticated using (public.has_permission('clients.view') or public.has_permission('care_ops.view'));
-- The nurse sees her own assessments until the office approves (or cancels) them.
drop policy if exists "care_assessments: assessor read" on public.care_assessments;
create policy "care_assessments: assessor read" on public.care_assessments
  for select to authenticated using (assessor_id = (select auth.uid()) and status in ('booked', 'in_progress', 'submitted'));
drop policy if exists "care_assessments: office write" on public.care_assessments;
create policy "care_assessments: office write" on public.care_assessments
  for all to authenticated
  using (public.has_permission('clients.edit'))
  with check (public.has_permission('clients.edit'));
revoke all on public.care_assessments from anon, authenticated;
grant select, insert, update on public.care_assessments to authenticated;
grant all on public.care_assessments to service_role;

-- Only status changes are logged (answers are saved every few seconds while the nurse types).
create or replace function private.audit_assessment_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status or new.assessor_id is distinct from old.assessor_id then
    insert into public.audit_log (actor_id, action, table_name, record_id, old_data, new_data)
    values (
      (select auth.uid()),
      tg_op,
      'care_assessments',
      new.id::text,
      case when tg_op = 'UPDATE' then jsonb_build_object('status', old.status, 'assessor_id', old.assessor_id) end,
      jsonb_build_object('status', new.status, 'assessor_id', new.assessor_id, 'person_name', new.person_name)
    );
  end if;
  return new;
end;
$$;
drop trigger if exists care_assessments_audit on public.care_assessments;
create trigger care_assessments_audit after insert or update on public.care_assessments
  for each row execute function private.audit_assessment_status();

-- ---------- The nurse saves and submits ----------
create or replace function private.can_fill_assessment(a public.care_assessments)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (a.assessor_id = (select auth.uid()) and a.status in ('booked', 'in_progress'))
      or (public.has_permission('clients.edit') and a.status in ('booked', 'in_progress', 'submitted'));
$$;

-- Saves the answers so far (called every few seconds while the nurse types).
create or replace function public.save_assessment_answers(assessment uuid, answers jsonb)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.care_assessments;
begin
  select * into a from public.care_assessments where id = assessment for update;
  if not found or not private.can_fill_assessment(a) then
    raise exception 'This assessment can no longer be changed' using errcode = '42501';
  end if;
  if answers is null or jsonb_typeof(answers) <> 'object' or pg_column_size(answers) > 200000 then
    raise exception 'Invalid answers' using errcode = '22023';
  end if;
  update public.care_assessments c
     set answers = save_assessment_answers.answers,
         status = case when c.status = 'booked' then 'in_progress' else c.status end
   where c.id = assessment;
  return now();
end;
$$;

-- Signs and submits the assessment for the office to review.
create or replace function public.submit_assessment(assessment uuid, nurse_signature text, family_signer_name text default null, family_signature text default null)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.care_assessments;
begin
  select * into a from public.care_assessments where id = assessment for update;
  if not found or not private.can_fill_assessment(a) or a.status = 'submitted' then
    raise exception 'This assessment can no longer be submitted' using errcode = '42501';
  end if;
  if nullif(nurse_signature, '') is null then
    raise exception 'The nurse''s signature is needed' using errcode = '22023';
  end if;
  update public.care_assessments c
     set status = 'submitted',
         nurse_signature = submit_assessment.nurse_signature,
         family_signer_name = nullif(trim(submit_assessment.family_signer_name), ''),
         family_signature = nullif(submit_assessment.family_signature, ''),
         submitted_at = now(),
         submitted_by = (select auth.uid())
   where c.id = assessment;
  return now();
end;
$$;

revoke all on function private.can_fill_assessment(public.care_assessments) from public;
revoke all on function public.save_assessment_answers(uuid, jsonb) from public, anon;
revoke all on function public.submit_assessment(uuid, text, text, text) from public, anon;
grant execute on function public.save_assessment_answers(uuid, jsonb) to authenticated;
grant execute on function public.submit_assessment(uuid, text, text, text) to authenticated;

-- The nurse's assessments to do, for the caregiver app (no answers: they load on the form).
create or replace function public.my_assessments()
returns table (id uuid, person_name text, template_name text, visit_at timestamptz, visit_address text, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.person_name, a.template_name, a.visit_at, a.visit_address, a.status
  from public.care_assessments a
  where a.assessor_id = (select auth.uid()) and a.status in ('booked', 'in_progress', 'submitted')
  order by a.visit_at nulls last;
$$;
revoke all on function public.my_assessments() from public, anon;
grant execute on function public.my_assessments() to authenticated;

-- Count for the dashboard menu: assessments waiting for the office to review.
create or replace function public.assessments_to_review()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.has_permission('clients.view') or public.has_permission('care_ops.view')
    then (select count(*)::int from public.care_assessments where status = 'submitted') else 0 end;
$$;
revoke all on function public.assessments_to_review() from public, anon;
grant execute on function public.assessments_to_review() to authenticated;

-- ---------- Starter templates (edit them in the dashboard) ----------
insert into public.assessment_templates (service, kind, name, description, sections) values
  ('elderly', 'assessment', 'Elderly Care Assessment', 'Initial home assessment for an older person.', $tpl$[{"id": "s1", "title": "About the person", "questions": [{"id": "s1q1", "label": "Preferred name", "type": "short"}, {"id": "s1q2", "label": "Date of birth", "type": "date"}, {"id": "s1q3", "label": "Languages spoken", "type": "short"}, {"id": "s1q4", "label": "Who do they live with?", "type": "long"}, {"id": "s1q5", "label": "Faith, culture or personal preferences we should respect", "type": "long"}, {"id": "s1q6", "label": "What matters most to them? (routines, likes, dislikes, hobbies)", "type": "long", "required": true}]}, {"id": "s2", "title": "Health and medication", "questions": [{"id": "s2q1", "label": "Main health conditions or diagnoses", "type": "long", "required": true}, {"id": "s2q2", "label": "Current medication (name, dose, when)", "type": "long"}, {"id": "s2q3", "label": "Who manages the medication?", "type": "choice", "options": ["The person themselves", "Family", "Carer to remind (prompt)", "Carer to give"]}, {"id": "s2q4", "label": "Allergies (medicine, food, other)", "type": "long"}, {"id": "s2q5", "label": "Doctor, hospital or clinic they attend", "type": "short"}, {"id": "s2q6", "label": "Hospital stays or major illness in the last 12 months", "type": "long"}]}, {"id": "s3", "title": "Mobility and falls", "questions": [{"id": "s3q1", "label": "Mobility", "type": "choice", "options": ["Walks independently", "Walks with a stick or frame", "Uses a wheelchair", "Mostly in bed"], "required": true}, {"id": "s3q2", "label": "Any falls in the last 12 months?", "type": "yesno"}, {"id": "s3q3", "label": "Equipment used", "type": "multi", "options": ["Walking stick", "Walking frame", "Wheelchair", "Hospital bed", "Commode", "Grab rails", "None"]}, {"id": "s3q4", "label": "Help needed to move, stand or transfer", "type": "long"}]}, {"id": "s4", "title": "Personal care and daily living", "questions": [{"id": "s4q1", "label": "Washing and bathing", "type": "choice", "options": ["Independent", "Needs some help", "Needs full help"]}, {"id": "s4q2", "label": "Dressing", "type": "choice", "options": ["Independent", "Needs some help", "Needs full help"]}, {"id": "s4q3", "label": "Toileting and continence", "type": "choice", "options": ["Independent", "Needs some help", "Needs full help"]}, {"id": "s4q4", "label": "Eating and drinking", "type": "choice", "options": ["Independent", "Needs some help", "Needs full help"]}, {"id": "s4q5", "label": "Special diet or food preferences", "type": "long"}, {"id": "s4q6", "label": "Sleep: usual bedtime, waking at night", "type": "long"}, {"id": "s4q7", "label": "Notes on personal care", "type": "long"}]}, {"id": "s5", "title": "Memory, mood and communication", "questions": [{"id": "s5q1", "label": "Memory", "type": "choice", "options": ["No concerns", "Some forgetfulness", "Diagnosed dementia"]}, {"id": "s5q2", "label": "Hearing, sight and speech", "type": "multi", "options": ["Hearing difficulty", "Uses a hearing aid", "Sight difficulty", "Wears glasses", "Speech difficulty", "No difficulties"]}, {"id": "s5q3", "label": "Mood and wellbeing (loneliness, low mood, anxiety)", "type": "long"}, {"id": "s5q4", "label": "How best to communicate with them", "type": "long"}]}, {"id": "s6", "title": "Home and safety", "questions": [{"id": "s6q1", "label": "The home (stairs, bathroom, lighting, access)", "type": "long"}, {"id": "s6q2", "label": "Risks identified", "type": "multi", "options": ["Falls", "Pressure sores", "Choking", "Wandering", "Medication errors", "Self-neglect", "Cooking or fire safety", "None identified"]}, {"id": "s6q3", "label": "How to reduce these risks", "type": "long"}]}, {"id": "s7", "title": "Care needed", "questions": [{"id": "s7q1", "label": "Support needed", "type": "multi", "options": ["Personal care", "Companionship", "Meal preparation", "Medication prompts", "Light housekeeping", "Escort to appointments", "Overnight care"], "required": true}, {"id": "s7q2", "label": "Days and times care is needed", "type": "long", "required": true}, {"id": "s7q3", "label": "Preferred start date", "type": "date"}, {"id": "s7q4", "label": "Goals: what the person and family want care to achieve", "type": "long"}]}, {"id": "s8", "title": "Family and contacts", "questions": [{"id": "s8q1", "label": "Main contact (the family member who pays)", "type": "short", "required": true}, {"id": "s8q2", "label": "Relationship to the person", "type": "short"}, {"id": "s8q3", "label": "Main contact phone / WhatsApp", "type": "short", "required": true}, {"id": "s8q4", "label": "Main contact email", "type": "short"}, {"id": "s8q5", "label": "Other people involved in their care (family, doctors, school, social worker)", "type": "long"}]}, {"id": "s9", "title": "Nurse's summary", "questions": [{"id": "s9q1", "label": "Overall level of need", "type": "scale", "required": true, "help": "1 = low, 5 = very high"}, {"id": "s9q2", "label": "Key needs and risks to cover in the care plan", "type": "long", "required": true}, {"id": "s9q3", "label": "Recommendations (type of care, hours, number of carers, equipment, referrals)", "type": "long", "required": true}]}]$tpl$::jsonb),
  ('autism', 'assessment', 'Autism Support Assessment', 'Initial assessment for a child or adult with autism.', $tpl$[{"id": "s1", "title": "About the person", "questions": [{"id": "s1q1", "label": "Preferred name", "type": "short"}, {"id": "s1q2", "label": "Date of birth", "type": "date"}, {"id": "s1q3", "label": "School, college or day activity", "type": "short"}, {"id": "s1q4", "label": "Diagnosis and when it was made", "type": "long"}, {"id": "s1q5", "label": "Other conditions (e.g. epilepsy, ADHD, learning disability)", "type": "long"}, {"id": "s1q6", "label": "What do they enjoy? What are they good at?", "type": "long", "required": true}]}, {"id": "s2", "title": "Communication", "questions": [{"id": "s2q1", "label": "How do they communicate?", "type": "multi", "options": ["Speech", "Signs or gestures", "Pictures or symbols (e.g. PECS)", "Communication device", "Very little or no speech"], "required": true}, {"id": "s2q2", "label": "How well do they understand others?", "type": "long"}, {"id": "s2q3", "label": "How do they show they are happy, upset, in pain or need the toilet?", "type": "long"}]}, {"id": "s3", "title": "Sensory needs", "questions": [{"id": "s3q1", "label": "Sensitive to", "type": "multi", "options": ["Noise", "Bright light", "Touch", "Smells", "Food textures or tastes", "Crowds", "None noticed"]}, {"id": "s3q2", "label": "Sensory things they seek or enjoy", "type": "long"}, {"id": "s3q3", "label": "What helps them calm down?", "type": "long", "required": true}]}, {"id": "s4", "title": "Routines and behaviour", "questions": [{"id": "s4q1", "label": "Important routines (and what happens if they change)", "type": "long"}, {"id": "s4q2", "label": "Behaviours that can be challenging", "type": "long"}, {"id": "s4q3", "label": "Known triggers", "type": "long"}, {"id": "s4q4", "label": "What works well when they are distressed", "type": "long", "required": true}]}, {"id": "s5", "title": "Personal care and daily living", "questions": [{"id": "s5q1", "label": "Washing and bathing", "type": "choice", "options": ["Independent", "Needs some help", "Needs full help"]}, {"id": "s5q2", "label": "Dressing", "type": "choice", "options": ["Independent", "Needs some help", "Needs full help"]}, {"id": "s5q3", "label": "Toileting and continence", "type": "choice", "options": ["Independent", "Needs some help", "Needs full help"]}, {"id": "s5q4", "label": "Eating and drinking", "type": "choice", "options": ["Independent", "Needs some help", "Needs full help"]}, {"id": "s5q5", "label": "Special diet or food preferences", "type": "long"}, {"id": "s5q6", "label": "Sleep: usual bedtime, waking at night", "type": "long"}, {"id": "s5q7", "label": "Notes on personal care", "type": "long"}]}, {"id": "s6", "title": "Health and medication", "questions": [{"id": "s6q1", "label": "Medication (name, dose, when)", "type": "long"}, {"id": "s6q2", "label": "Who manages the medication?", "type": "choice", "options": ["Parent or family", "Carer to remind (prompt)", "Carer to give"]}, {"id": "s6q3", "label": "Allergies (medicine, food, other)", "type": "long"}, {"id": "s6q4", "label": "Doctor, hospital or clinic they attend", "type": "short"}]}, {"id": "s7", "title": "Safety", "questions": [{"id": "s7q1", "label": "Risk of running off or leaving safely?", "type": "yesno"}, {"id": "s7q2", "label": "Risk of self-injury?", "type": "yesno"}, {"id": "s7q3", "label": "Awareness of danger (roads, heat, water, strangers)", "type": "long"}, {"id": "s7q4", "label": "Safety plan and supervision needed", "type": "long"}]}, {"id": "s8", "title": "Goals and family support", "questions": [{"id": "s8q1", "label": "Skills or goals to work on (communication, independence, social)", "type": "long"}, {"id": "s8q2", "label": "Support the parents or family need (training, respite, advice)", "type": "long"}, {"id": "s8q3", "label": "Support needed", "type": "multi", "options": ["Home support", "Community outings", "School support", "Respite", "Parent training", "Overnight care"], "required": true}, {"id": "s8q4", "label": "Days and times support is needed", "type": "long", "required": true}, {"id": "s8q5", "label": "Preferred start date", "type": "date"}]}, {"id": "s9", "title": "Family and contacts", "questions": [{"id": "s9q1", "label": "Main contact (the family member who pays)", "type": "short", "required": true}, {"id": "s9q2", "label": "Relationship to the person", "type": "short"}, {"id": "s9q3", "label": "Main contact phone / WhatsApp", "type": "short", "required": true}, {"id": "s9q4", "label": "Main contact email", "type": "short"}, {"id": "s9q5", "label": "Other people involved in their care (family, doctors, school, social worker)", "type": "long"}]}, {"id": "s10", "title": "Nurse's summary", "questions": [{"id": "s10q1", "label": "Overall level of need", "type": "scale", "required": true, "help": "1 = low, 5 = very high"}, {"id": "s10q2", "label": "Key needs and risks to cover in the care plan", "type": "long", "required": true}, {"id": "s10q3", "label": "Recommendations (type of care, hours, number of carers, equipment, referrals)", "type": "long", "required": true}]}]$tpl$::jsonb),
  ('disability', 'assessment', 'Disability Support Assessment', 'Initial assessment for a person living with a disability.', $tpl$[{"id": "s1", "title": "About the person", "questions": [{"id": "s1q1", "label": "Preferred name", "type": "short"}, {"id": "s1q2", "label": "Date of birth", "type": "date"}, {"id": "s1q3", "label": "Who do they live with?", "type": "long"}, {"id": "s1q4", "label": "Work, school or day activities", "type": "long"}, {"id": "s1q5", "label": "What matters most to them? (routines, likes, dislikes, hobbies)", "type": "long", "required": true}]}, {"id": "s2", "title": "Disability and health", "questions": [{"id": "s2q1", "label": "Disability or condition, and how it affects daily life", "type": "long", "required": true}, {"id": "s2q2", "label": "Other health conditions", "type": "long"}, {"id": "s2q3", "label": "Current medication (name, dose, when)", "type": "long"}, {"id": "s2q4", "label": "Who manages the medication?", "type": "choice", "options": ["The person themselves", "Family", "Carer to remind (prompt)", "Carer to give"]}, {"id": "s2q5", "label": "Allergies (medicine, food, other)", "type": "long"}, {"id": "s2q6", "label": "Doctor, hospital, clinic or therapist", "type": "short"}]}, {"id": "s3", "title": "Mobility and equipment", "questions": [{"id": "s3q1", "label": "Mobility", "type": "choice", "options": ["Walks independently", "Walks with an aid", "Uses a wheelchair (self-propelled)", "Uses a wheelchair (pushed)", "Mostly in bed"], "required": true}, {"id": "s3q2", "label": "Equipment used", "type": "multi", "options": ["Wheelchair", "Walking frame", "Hoist", "Standing frame", "Hospital bed", "Shower chair", "Splints or braces", "None"]}, {"id": "s3q3", "label": "Transfers and positioning (how to move them safely)", "type": "long"}, {"id": "s3q4", "label": "Skin care and pressure area needs", "type": "long"}]}, {"id": "s4", "title": "Personal care and daily living", "questions": [{"id": "s4q1", "label": "Washing and bathing", "type": "choice", "options": ["Independent", "Needs some help", "Needs full help"]}, {"id": "s4q2", "label": "Dressing", "type": "choice", "options": ["Independent", "Needs some help", "Needs full help"]}, {"id": "s4q3", "label": "Toileting and continence", "type": "choice", "options": ["Independent", "Needs some help", "Needs full help"]}, {"id": "s4q4", "label": "Eating and drinking", "type": "choice", "options": ["Independent", "Needs some help", "Needs full help"]}, {"id": "s4q5", "label": "Special diet or food preferences", "type": "long"}, {"id": "s4q6", "label": "Sleep: usual bedtime, waking at night", "type": "long"}, {"id": "s4q7", "label": "Notes on personal care", "type": "long"}]}, {"id": "s5", "title": "Communication", "questions": [{"id": "s5q1", "label": "How do they communicate?", "type": "multi", "options": ["Speech", "Signs or gestures", "Pictures or symbols", "Communication device", "Writing", "Very little or no speech"]}, {"id": "s5q2", "label": "Hearing and sight", "type": "multi", "options": ["Hearing difficulty", "Uses a hearing aid", "Sight difficulty", "Wears glasses", "No difficulties"]}, {"id": "s5q3", "label": "How best to communicate with them", "type": "long"}]}, {"id": "s6", "title": "Home, access and safety", "questions": [{"id": "s6q1", "label": "The home (access, stairs, bathroom, space for equipment)", "type": "long"}, {"id": "s6q2", "label": "Risks identified", "type": "multi", "options": ["Falls", "Pressure sores", "Choking", "Seizures", "Moving and handling", "Medication errors", "None identified"]}, {"id": "s6q3", "label": "How to reduce these risks", "type": "long"}]}, {"id": "s7", "title": "Care needed", "questions": [{"id": "s7q1", "label": "Support needed", "type": "multi", "options": ["Personal care", "Mobility support", "Meal preparation", "Medication support", "Community access", "Escort to appointments", "Overnight care"], "required": true}, {"id": "s7q2", "label": "Days and times care is needed", "type": "long", "required": true}, {"id": "s7q3", "label": "Preferred start date", "type": "date"}, {"id": "s7q4", "label": "Goals: independence and quality of life", "type": "long"}]}, {"id": "s8", "title": "Family and contacts", "questions": [{"id": "s8q1", "label": "Main contact (the family member who pays)", "type": "short", "required": true}, {"id": "s8q2", "label": "Relationship to the person", "type": "short"}, {"id": "s8q3", "label": "Main contact phone / WhatsApp", "type": "short", "required": true}, {"id": "s8q4", "label": "Main contact email", "type": "short"}, {"id": "s8q5", "label": "Other people involved in their care (family, doctors, school, social worker)", "type": "long"}]}, {"id": "s9", "title": "Nurse's summary", "questions": [{"id": "s9q1", "label": "Overall level of need", "type": "scale", "required": true, "help": "1 = low, 5 = very high"}, {"id": "s9q2", "label": "Key needs and risks to cover in the care plan", "type": "long", "required": true}, {"id": "s9q3", "label": "Recommendations (type of care, hours, number of carers, equipment, referrals)", "type": "long", "required": true}]}]$tpl$::jsonb),
  ('respite', 'assessment', 'Respite and Short Stay Assessment', 'Assessment before a respite or short stay.', $tpl$[{"id": "s1", "title": "About the person", "questions": [{"id": "s1q1", "label": "Preferred name", "type": "short"}, {"id": "s1q2", "label": "Date of birth", "type": "date"}, {"id": "s1q3", "label": "Diagnosis or main needs", "type": "long", "required": true}, {"id": "s1q4", "label": "What do they enjoy? (activities, toys, games, music)", "type": "long", "required": true}, {"id": "s1q5", "label": "Comfort items to bring (toy, blanket, music)", "type": "long"}]}, {"id": "s2", "title": "Health and medication", "questions": [{"id": "s2q1", "label": "Medication during the stay (name, dose, when)", "type": "long"}, {"id": "s2q2", "label": "Allergies (medicine, food, other)", "type": "long"}, {"id": "s2q3", "label": "Medical needs during the stay (e.g. seizures, inhaler, feeding)", "type": "long"}, {"id": "s2q4", "label": "Doctor, hospital or clinic", "type": "short"}]}, {"id": "s3", "title": "Communication and behaviour", "questions": [{"id": "s3q1", "label": "How do they communicate?", "type": "multi", "options": ["Speech", "Signs or gestures", "Pictures or symbols", "Communication device", "Very little or no speech"]}, {"id": "s3q2", "label": "Known triggers and what helps when they are upset", "type": "long", "required": true}, {"id": "s3q3", "label": "Behaviours staff should know about", "type": "long"}]}, {"id": "s4", "title": "Daily routine", "questions": [{"id": "s4q1", "label": "Wake-up and morning routine", "type": "long"}, {"id": "s4q2", "label": "Meals, snacks and special diet", "type": "long"}, {"id": "s4q3", "label": "Toileting", "type": "choice", "options": ["Independent", "Needs some help", "Needs full help"]}, {"id": "s4q4", "label": "Washing and dressing", "type": "choice", "options": ["Independent", "Needs some help", "Needs full help"]}, {"id": "s4q5", "label": "Bedtime routine and sleep", "type": "long", "required": true}]}, {"id": "s5", "title": "Safety and supervision", "questions": [{"id": "s5q1", "label": "Level of supervision", "type": "choice", "options": ["One-to-one at all times", "Close supervision", "Light supervision"], "required": true}, {"id": "s5q2", "label": "Risk of running off or leaving safely?", "type": "yesno"}, {"id": "s5q3", "label": "Safety notes (water, roads, heat, stairs)", "type": "long"}]}, {"id": "s6", "title": "The stay", "questions": [{"id": "s6q1", "label": "First day of the stay", "type": "date", "required": true}, {"id": "s6q2", "label": "Last day of the stay", "type": "date", "required": true}, {"id": "s6q3", "label": "Who will drop off and collect? (names and phone numbers)", "type": "long", "required": true}, {"id": "s6q4", "label": "Emergency contact during the stay (name and phone)", "type": "long", "required": true}, {"id": "s6q5", "label": "Agree to photos for the family's update?", "type": "yesno"}, {"id": "s6q6", "label": "Agree to outings (park, shops) during the stay?", "type": "yesno"}]}, {"id": "s7", "title": "Family and contacts", "questions": [{"id": "s7q1", "label": "Main contact (the family member who pays)", "type": "short", "required": true}, {"id": "s7q2", "label": "Relationship to the person", "type": "short"}, {"id": "s7q3", "label": "Main contact phone / WhatsApp", "type": "short", "required": true}, {"id": "s7q4", "label": "Main contact email", "type": "short"}, {"id": "s7q5", "label": "Other people involved in their care (family, doctors, school, social worker)", "type": "long"}]}, {"id": "s8", "title": "Nurse's summary", "questions": [{"id": "s8q1", "label": "Overall level of need", "type": "scale", "required": true, "help": "1 = low, 5 = very high"}, {"id": "s8q2", "label": "Key needs and risks to cover in the care plan", "type": "long", "required": true}, {"id": "s8q3", "label": "Recommendations (type of care, hours, number of carers, equipment, referrals)", "type": "long", "required": true}]}]$tpl$::jsonb)

on conflict (kind, name) do nothing;
