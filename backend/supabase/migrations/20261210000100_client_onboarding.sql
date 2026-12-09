-- Part 3 of care assessments: from an approved assessment to a client with a care plan
-- and a signed service agreement.
--   * questions can be tagged to copy their answer into the care plan ("plan")
--   * care plan templates per service (starting goals and tasks, review period)
--   * service agreement templates, and agreements the family signs in their portal

-- ---------- Questions can feed the care plan ----------
-- "plan" (optional) = about_me | goals | visit_tasks | risks | medication_notes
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
         or char_length(coalesce(q ->> 'help', '')) > 300
         or coalesce(q ->> 'plan', 'about_me') not in ('about_me', 'goals', 'visit_tasks', 'risks', 'medication_notes') then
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

-- Tag the starter templates' questions (only templates nobody has edited yet).
-- Tagging isn't a change to the questions, so the version stays the same.
alter table public.assessment_templates disable trigger assessment_templates_version;
with map(label, plan) as (values
  ('What matters most to them? (routines, likes, dislikes, hobbies)', 'about_me'),
  ('What do they enjoy? What are they good at?', 'about_me'),
  ('How best to communicate with them', 'about_me'),
  ('Faith, culture or personal preferences we should respect', 'about_me'),
  ('Important routines (and what happens if they change)', 'about_me'),
  ('What helps them calm down?', 'about_me'),
  ('Goals: what the person and family want care to achieve', 'goals'),
  ('Goals: independence and quality of life', 'goals'),
  ('Skills or goals to work on (communication, independence, social)', 'goals'),
  ('Support needed', 'visit_tasks'),
  ('Risks identified', 'risks'),
  ('How to reduce these risks', 'risks'),
  ('Key needs and risks to cover in the care plan', 'risks'),
  ('Known triggers', 'risks'),
  ('What works well when they are distressed', 'risks'),
  ('Safety plan and supervision needed', 'risks'),
  ('Current medication (name, dose, when)', 'medication_notes'),
  ('Medication (name, dose, when)', 'medication_notes'),
  ('Who manages the medication?', 'medication_notes'),
  ('Allergies (medicine, food, other)', 'medication_notes')
)
update public.assessment_templates t
set sections = (
  select jsonb_agg(
    jsonb_set(s, '{questions}', (
      select coalesce(jsonb_agg(case when m.plan is not null then q || jsonb_build_object('plan', m.plan) else q end order by qn), '[]'::jsonb)
      from jsonb_array_elements(s -> 'questions') with ordinality as x(q, qn)
      left join map m on m.label = q ->> 'label'
    )) order by sn)
  from jsonb_array_elements(t.sections) with ordinality as y(s, sn)
)
where t.kind = 'assessment'
  and t.version = 1
  and t.name in ('Elderly Care Assessment', 'Autism Support Assessment', 'Disability Support Assessment', 'Respite and Short Stay Assessment')
  and not t.sections::text like '%"plan"%';
alter table public.assessment_templates enable trigger assessment_templates_version;

-- ---------- Care plan templates ----------
create table if not exists public.care_plan_templates (
  id               uuid primary key default gen_random_uuid(),
  service          text not null check (service in ('elderly', 'autism', 'disability', 'respite', 'general')),
  name             text not null unique check (char_length(name) between 2 and 120),
  about_me         text check (char_length(about_me) <= 2000),
  goals            text[] not null default '{}' check (cardinality(goals) <= 15),
  visit_tasks      text[] not null default '{}' check (cardinality(visit_tasks) <= 30),
  risks            text check (char_length(risks) <= 2000),
  medication_notes text check (char_length(medication_notes) <= 2000),
  review_months    integer not null default 6 check (review_months between 1 and 24),
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  updated_by       uuid references auth.users (id) on delete set null
);
comment on table public.care_plan_templates is 'Starting care plans per service: goals, tasks each visit and how often to review. Filled in from an approved assessment.';
drop trigger if exists care_plan_templates_set_updated_at on public.care_plan_templates;
create trigger care_plan_templates_set_updated_at before update on public.care_plan_templates
  for each row execute function private.set_updated_at();

alter table public.care_plan_templates enable row level security;
drop policy if exists "care_plan_templates: office read" on public.care_plan_templates;
create policy "care_plan_templates: office read" on public.care_plan_templates
  for select to authenticated using (public.has_permission('clients.view') or public.has_permission('care_ops.view'));
drop policy if exists "care_plan_templates: office write" on public.care_plan_templates;
create policy "care_plan_templates: office write" on public.care_plan_templates
  for all to authenticated
  using (public.has_permission('clients.edit'))
  with check (public.has_permission('clients.edit'));
revoke all on public.care_plan_templates from anon, authenticated;
grant select, insert, update on public.care_plan_templates to authenticated;
grant all on public.care_plan_templates to service_role;
drop trigger if exists audit_row_change on public.care_plan_templates;
select private.enable_audit('public.care_plan_templates');

insert into public.care_plan_templates (service, name, goals, visit_tasks, risks, review_months) values
  ('elderly', 'Elderly Care Plan',
   array['Stay safe and well at home', 'Keep as independent as possible', 'Feel less lonely and enjoy each day'],
   array['Greet them and ask how they are feeling today', 'Help with washing and dressing as agreed', 'Prepare a meal and a drink; note how much they eat and drink', 'Remind them to take their medication at the right time', 'Check the home is safe: clear walkways, good lighting', 'Spend time talking or doing something they enjoy', 'Write the daily log before you leave'],
   'Watch for falls, changes in eating or drinking, confusion and skin problems. Call the office about any change.', 6),
  ('autism', 'Autism Support Plan',
   array['Feel calm, safe and understood', 'Build communication and independence skills', 'Give the family time to rest'],
   array['Follow their usual routine; explain any change in advance', 'Use their preferred way of communicating', 'Support with meals, washing and dressing as agreed', 'Do an activity they enjoy', 'Note anything that upset or calmed them', 'Write the daily log before you leave'],
   'Know their triggers and what helps them calm down. Keep doors and roads safe. Call the office about any incident.', 6),
  ('disability', 'Disability Support Plan',
   array['Live as independently as possible', 'Stay safe when moving and in the home', 'Take part in activities they choose'],
   array['Greet them and ask how they are feeling today', 'Help with personal care as agreed', 'Use equipment safely when moving or transferring', 'Check skin and pressure areas', 'Prepare a meal and a drink', 'Support with an activity or outing they choose', 'Write the daily log before you leave'],
   'Follow the moving and handling plan. Watch for pressure sores, choking and seizures. Call the office about any change.', 6),
  ('respite', 'Respite and Short Stay Plan',
   array['Keep their usual routine during the stay', 'Give the family a proper break'],
   array['Follow the routine the family described', 'Support with meals, personal care and medication as agreed', 'Keep them busy with things they enjoy', 'Write the daily log before you leave'],
   'Check the emergency contact and the family''s instructions before each stay.', 3)
on conflict (name) do nothing;

-- ---------- Service agreement templates ----------
create table if not exists public.agreement_templates (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (char_length(name) between 2 and 120),
  body        text not null check (char_length(body) between 20 and 30000),
  version     integer not null default 1,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users (id) on delete set null
);
comment on table public.agreement_templates is 'Service agreement wording with {{placeholders}}, edited in the dashboard.';

create or replace function private.bump_agreement_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.body is distinct from old.body then
    new.version := old.version + 1;
  end if;
  new.updated_by := coalesce((select auth.uid()), new.updated_by);
  return new;
end;
$$;
drop trigger if exists agreement_templates_version on public.agreement_templates;
create trigger agreement_templates_version before update on public.agreement_templates
  for each row execute function private.bump_agreement_version();
drop trigger if exists agreement_templates_set_updated_at on public.agreement_templates;
create trigger agreement_templates_set_updated_at before update on public.agreement_templates
  for each row execute function private.set_updated_at();

alter table public.agreement_templates enable row level security;
drop policy if exists "agreement_templates: office read" on public.agreement_templates;
create policy "agreement_templates: office read" on public.agreement_templates
  for select to authenticated using (public.has_permission('clients.view'));
drop policy if exists "agreement_templates: office write" on public.agreement_templates;
create policy "agreement_templates: office write" on public.agreement_templates
  for all to authenticated
  using (public.has_permission('clients.edit'))
  with check (public.has_permission('clients.edit'));
revoke all on public.agreement_templates from anon, authenticated;
grant select, insert, update on public.agreement_templates to authenticated;
grant all on public.agreement_templates to service_role;
drop trigger if exists audit_row_change on public.agreement_templates;
select private.enable_audit('public.agreement_templates');

insert into public.agreement_templates (name, body) values ('Care Services Agreement', $body$CARE SERVICES AGREEMENT

This agreement is between {{organisation}} ("we", "us") and {{family_name}} ("you"), who arranges and pays for care for {{client_name}}.

1. The care we will provide
{{services}}

Care starts on {{start_date}}. The details of each visit are set out in the care plan, which you can read in the family portal. We will agree any change to the care with you first.

2. Fees and payment
{{fees}}

We will send you a receipt for every payment, by email and in the family portal.

3. Our carers
We will send trained carers who have been checked before working with us. We will tell you if your usual carer changes.

4. Your part
Please give us accurate information about the person's health and needs, keep the home safe for our carers, and tell us about any change as soon as you can.

5. Changing or cancelling a visit
Please give us at least 24 hours' notice to change or cancel a visit.

6. Ending this agreement
Either of us can end this agreement by giving notice in writing. We will agree the notice period and the last day of care with you.

7. Privacy
We keep the person's information private and use it only to provide their care, as described in our privacy policy.

8. Concerns and complaints
If you are unhappy with any part of the care, please tell us. We will listen and put things right where we can.

Prepared on {{date}}.$body$)
on conflict (name) do nothing;

-- ---------- Agreements ----------
create table if not exists public.service_agreements (
  id               uuid primary key default gen_random_uuid(),
  client_id        uuid not null references public.care_clients (id) on delete cascade,
  template_id      uuid references public.agreement_templates (id) on delete set null,
  template_version integer,
  title            text not null check (char_length(title) between 2 and 160),
  body             text not null check (char_length(body) between 20 and 40000),
  status           text not null default 'draft' check (status in ('draft', 'sent', 'signed', 'void')),
  family_user_id   uuid references public.profiles (id) on delete set null,
  sent_at          timestamptz,
  sent_by          uuid references public.profiles (id) on delete set null,
  signed_at        timestamptz,
  signer_name      text check (char_length(signer_name) between 2 and 120),
  signature        text check (signature ~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' and char_length(signature) <= 150000),
  signed_by        uuid references public.profiles (id) on delete set null,
  voided_at        timestamptz,
  void_reason      text check (char_length(void_reason) <= 500),
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint service_agreements_signed_check check (status <> 'signed' or (signature is not null and signer_name is not null and signed_at is not null))
);
comment on table public.service_agreements is 'Service agreements sent to a client''s family to read and sign in the family portal. The wording is fixed once sent.';
create index if not exists service_agreements_client_idx on public.service_agreements (client_id, created_at desc);
drop trigger if exists service_agreements_set_updated_at on public.service_agreements;
create trigger service_agreements_set_updated_at before update on public.service_agreements
  for each row execute function private.set_updated_at();

-- Once sent, the wording can't change; a signed agreement can only be made void.
create or replace function private.guard_service_agreement()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'draft' and (new.body is distinct from old.body or new.title is distinct from old.title or new.client_id is distinct from old.client_id) then
    raise exception 'An agreement can''t be changed once it has been sent. Make it void and create a new one.' using errcode = '42501';
  end if;
  if old.status in ('signed', 'void') and new.status <> old.status and new.status <> 'void' then
    raise exception 'This agreement can''t be changed.' using errcode = '42501';
  end if;
  if old.status = 'void' and new is distinct from old then
    raise exception 'This agreement is void.' using errcode = '42501';
  end if;
  if old.status = 'signed' and (new.signature is distinct from old.signature or new.signer_name is distinct from old.signer_name or new.signed_at is distinct from old.signed_at) then
    raise exception 'A signature can''t be changed.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists service_agreements_guard on public.service_agreements;
create trigger service_agreements_guard before update on public.service_agreements
  for each row execute function private.guard_service_agreement();

alter table public.service_agreements enable row level security;
drop policy if exists "service_agreements: office read" on public.service_agreements;
create policy "service_agreements: office read" on public.service_agreements
  for select to authenticated using (public.has_permission('clients.view'));
drop policy if exists "service_agreements: family read" on public.service_agreements;
create policy "service_agreements: family read" on public.service_agreements
  for select to authenticated using (status in ('sent', 'signed') and public.is_family_of(client_id));
drop policy if exists "service_agreements: office insert" on public.service_agreements;
create policy "service_agreements: office insert" on public.service_agreements
  for insert to authenticated with check (public.has_permission('clients.edit') and status = 'draft');
drop policy if exists "service_agreements: office update" on public.service_agreements;
create policy "service_agreements: office update" on public.service_agreements
  for update to authenticated
  using (public.has_permission('clients.edit'))
  with check (public.has_permission('clients.edit') and status in ('draft', 'sent', 'void'));
revoke all on public.service_agreements from anon, authenticated;
grant select, insert, update on public.service_agreements to authenticated;
grant all on public.service_agreements to service_role;

-- Audit status changes only (the wording and signature stay on the row itself).
create or replace function private.audit_agreement_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.audit_log (actor_id, action, table_name, record_id, new_data)
    values ((select auth.uid()), tg_op, 'service_agreements', new.id,
            jsonb_build_object('status', new.status, 'client_id', new.client_id, 'title', new.title, 'signer_name', new.signer_name, 'void_reason', new.void_reason));
  end if;
  return new;
end;
$$;
drop trigger if exists service_agreements_audit on public.service_agreements;
create trigger service_agreements_audit after insert or update on public.service_agreements
  for each row execute function private.audit_agreement_status();

-- The family member signs in their portal.
create or replace function public.sign_service_agreement(agreement uuid, signer_name text, signature text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.service_agreements;
  name_clean text := btrim(coalesce(signer_name, ''));
begin
  select * into a from public.service_agreements where id = agreement for update;
  if not found or not public.is_family_of(a.client_id) then
    raise exception 'This agreement could not be found.' using errcode = '42501';
  end if;
  if a.status <> 'sent' then
    raise exception 'This agreement is not waiting to be signed.' using errcode = '42501';
  end if;
  if char_length(name_clean) not between 2 and 120 then
    raise exception 'Type your full name.' using errcode = '22023';
  end if;
  if signature is null or signature !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or char_length(signature) > 150000 then
    raise exception 'Please sign in the box.' using errcode = '22023';
  end if;
  update public.service_agreements
  set status = 'signed', signed_at = now(), signer_name = name_clean, signature = sign_service_agreement.signature, signed_by = (select auth.uid())
  where id = agreement;
  return now();
end;
$$;
revoke all on function public.sign_service_agreement(uuid, text, text) from public, anon;
grant execute on function public.sign_service_agreement(uuid, text, text) to authenticated;

-- How many agreements are waiting for the family's signature (office overview).
create or replace function public.agreements_awaiting_signature()
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::int from public.service_agreements where status = 'sent';
$$;
grant execute on function public.agreements_awaiting_signature() to authenticated;
