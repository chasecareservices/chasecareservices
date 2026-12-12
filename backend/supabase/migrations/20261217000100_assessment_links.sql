-- =============================================================================
-- Assessment visits by link: the office sends the assessor a link (WhatsApp or
-- email). The assessor opens it without a password, enters their name, fills in
-- the form, signs and sends it to the office.
--   * The link is a long random code. It works only while the visit is booked or
--     in progress and until it expires; it stops working once the form is sent.
--   * The office can turn it off or make a new one at any time.
-- =============================================================================

alter table public.care_assessments add column if not exists link_token text;
alter table public.care_assessments add column if not exists link_expires_at timestamptz;
alter table public.care_assessments add column if not exists assessor_name text;
alter table public.care_assessments drop constraint if exists care_assessments_link_token_check;
alter table public.care_assessments add constraint care_assessments_link_token_check
  check (link_token is null or (link_token ~ '^[A-Za-z0-9_-]{32,64}$' and link_expires_at is not null));
alter table public.care_assessments drop constraint if exists care_assessments_assessor_name_check;
alter table public.care_assessments add constraint care_assessments_assessor_name_check
  check (assessor_name is null or char_length(assessor_name) between 2 and 120);
create unique index if not exists care_assessments_link_token_idx on public.care_assessments (link_token) where link_token is not null;
comment on column public.care_assessments.link_token is 'Secret code in the link sent to the assessor (no password needed). Cleared when the form is sent.';
comment on column public.care_assessments.assessor_name is 'The name the assessor typed in when they sent the form by link.';

-- The visit behind a link, if the link still works.
create or replace function private.assessment_for_link(token text)
returns public.care_assessments
language sql
stable
security definer
set search_path = ''
as $$
  select a.* from public.care_assessments a
  where token ~ '^[A-Za-z0-9_-]{32,64}$'
    and a.link_token = token
    and a.link_expires_at > now()
    and a.status in ('booked', 'in_progress');
$$;
revoke all on function private.assessment_for_link(text) from public;

-- What the assessor sees when they open the link.
create or replace function public.assessment_by_link(token text)
returns table (id uuid, person_name text, template_name text, sections jsonb, answers jsonb, status text,
               visit_at timestamptz, visit_address text, office_notes text, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.person_name, a.template_name, a.sections, a.answers, a.status, a.visit_at, a.visit_address, a.office_notes, a.updated_at
  from private.assessment_for_link(token) a
  where a.id is not null;
$$;

-- Saves the answers so far.
create or replace function public.save_assessment_by_link(token text, answers jsonb)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.care_assessments;
begin
  a := private.assessment_for_link(token);
  if a.id is null then
    raise exception 'This link no longer works' using errcode = '42501';
  end if;
  if answers is null or jsonb_typeof(answers) <> 'object' or pg_column_size(answers) > 200000 then
    raise exception 'Invalid answers' using errcode = '22023';
  end if;
  update public.care_assessments c
     set answers = save_assessment_by_link.answers,
         status = case when c.status = 'booked' then 'in_progress' else c.status end
   where c.id = a.id;
  return now();
end;
$$;

-- Signs and sends the form to the office. The link stops working.
create or replace function public.submit_assessment_by_link(token text, assessor_name text, assessor_signature text,
                                                            family_signer_name text default null, family_signature text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.care_assessments;
  who text := trim(coalesce(assessor_name, ''));
begin
  a := private.assessment_for_link(token);
  if a.id is null then
    raise exception 'This link no longer works' using errcode = '42501';
  end if;
  if char_length(who) < 2 or char_length(who) > 120 then
    raise exception 'Enter your name' using errcode = '22023';
  end if;
  if coalesce(assessor_signature, '') !~ '^data:image/png;base64,' or char_length(assessor_signature) > 150000 then
    raise exception 'Your signature is needed' using errcode = '22023';
  end if;
  update public.care_assessments c
     set status = 'submitted',
         assessor_name = who,
         nurse_signature = assessor_signature,
         family_signer_name = nullif(trim(submit_assessment_by_link.family_signer_name), ''),
         family_signature = case when coalesce(submit_assessment_by_link.family_signature, '') ~ '^data:image/png;base64,'
                                 then submit_assessment_by_link.family_signature end,
         submitted_at = now(),
         submitted_by = null,
         link_token = null,
         link_expires_at = null
   where c.id = a.id;
  return a.id;
end;
$$;

revoke all on function public.assessment_by_link(text) from public;
revoke all on function public.save_assessment_by_link(text, jsonb) from public;
revoke all on function public.submit_assessment_by_link(text, text, text, text, text) from public;
grant execute on function public.assessment_by_link(text) to anon, authenticated;
grant execute on function public.save_assessment_by_link(text, jsonb) to anon, authenticated;
grant execute on function public.submit_assessment_by_link(text, text, text, text, text) to anon, authenticated;

