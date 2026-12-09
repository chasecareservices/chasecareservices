-- Flyers the office can send from the dashboard, and a pop-up message for the website.
--   * flyers: ready-made (wording taken from the website's own service and course pages), editable;
--     each has a public page (/flyers/<slug>) so it can be shared on WhatsApp and Facebook
--   * flyer_sends: a record of each email send (to subscribers or one person)
--   * site_popups: a message shown once to website visitors, on dates the office chooses

create table if not exists public.flyers (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name            text not null check (char_length(name) between 2 and 120),
  headline        text not null check (char_length(headline) between 2 and 80),
  subheading      text check (char_length(subheading) <= 220),
  points          text[] not null default '{}' check (cardinality(points) <= 5),
  call_to_action  text not null default 'Call or WhatsApp us' check (char_length(call_to_action) between 2 and 60),
  link_path       text not null default '/contact' check (link_path ~ '^/[A-Za-z0-9/_#?=&.-]*$' and char_length(link_path) <= 200),
  photo_path      text check (char_length(photo_path) <= 300),
  theme           text not null default 'purple' check (theme in ('purple', 'orange', 'light')),
  is_published    boolean not null default true,
  sort_order      integer not null default 0,
  updated_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
comment on table public.flyers is 'Flyers made in the dashboard: shown as an image, a print PDF and a public page to share.';
drop trigger if exists flyers_set_updated_at on public.flyers;
create trigger flyers_set_updated_at before update on public.flyers for each row execute function private.set_updated_at();

create table if not exists public.flyer_sends (
  id          uuid primary key default gen_random_uuid(),
  flyer_id    uuid not null references public.flyers (id) on delete cascade,
  channel     text not null check (channel in ('subscribers', 'email')),
  recipients  integer not null check (recipients >= 0),
  to_email    text check (char_length(to_email) <= 254),
  sent_by     uuid references public.profiles (id) on delete set null default auth.uid(),
  sent_at     timestamptz not null default now()
);
create index if not exists flyer_sends_flyer_idx on public.flyer_sends (flyer_id, sent_at desc);

create table if not exists public.site_popups (
  id             uuid primary key default gen_random_uuid(),
  title          text not null check (char_length(title) between 2 and 80),
  body           text check (char_length(body) <= 300),
  button_label   text check (char_length(button_label) <= 40),
  button_href    text check (button_href ~ '^(/[A-Za-z0-9/_#?=&.-]*|https://[^\s<>"]+)$' and char_length(button_href) <= 300),
  flyer_id       uuid references public.flyers (id) on delete set null,
  pages          text not null default 'all' check (pages in ('all', 'home')),
  starts_on      date not null default current_date,
  ends_on        date,
  delay_seconds  integer not null default 6 check (delay_seconds between 0 and 60),
  is_active      boolean not null default true,
  version        integer not null default 1,
  updated_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);
comment on table public.site_popups is 'Pop-up messages for website visitors. Each visitor sees one once; changing it shows it again.';
drop trigger if exists site_popups_set_updated_at on public.site_popups;
create trigger site_popups_set_updated_at before update on public.site_popups for each row execute function private.set_updated_at();

-- A changed pop-up is shown again to people who closed the old one.
create or replace function private.bump_popup_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.title, coalesce(new.body, ''), coalesce(new.button_label, ''), coalesce(new.button_href, ''), new.flyer_id)
     is distinct from (old.title, coalesce(old.body, ''), coalesce(old.button_label, ''), coalesce(old.button_href, ''), old.flyer_id) then
    new.version := old.version + 1;
  end if;
  return new;
end;
$$;
drop trigger if exists site_popups_version on public.site_popups;
create trigger site_popups_version before update on public.site_popups for each row execute function private.bump_popup_version();

-- ---------- Access ----------
alter table public.flyers enable row level security;
alter table public.flyer_sends enable row level security;
alter table public.site_popups enable row level security;

drop policy if exists "flyers: public read published" on public.flyers;
create policy "flyers: public read published" on public.flyers for select to anon, authenticated using (is_published);
drop policy if exists "flyers: staff read" on public.flyers;
create policy "flyers: staff read" on public.flyers for select to authenticated using (public.has_permission('communications.view'));
drop policy if exists "flyers: staff create" on public.flyers;
create policy "flyers: staff create" on public.flyers for insert to authenticated with check (public.has_permission('communications.create'));
drop policy if exists "flyers: staff edit" on public.flyers;
create policy "flyers: staff edit" on public.flyers for update to authenticated
  using (public.has_permission('communications.edit')) with check (public.has_permission('communications.edit'));
drop policy if exists "flyers: staff delete" on public.flyers;
create policy "flyers: staff delete" on public.flyers for delete to authenticated using (public.has_permission('communications.delete'));

drop policy if exists "flyer_sends: staff read" on public.flyer_sends;
create policy "flyer_sends: staff read" on public.flyer_sends for select to authenticated using (public.has_permission('communications.view'));
drop policy if exists "flyer_sends: staff send" on public.flyer_sends;
create policy "flyer_sends: staff send" on public.flyer_sends for insert to authenticated
  with check (public.has_permission('communications.edit') and sent_by = (select auth.uid()));

drop policy if exists "site_popups: public read live" on public.site_popups;
create policy "site_popups: public read live" on public.site_popups for select to anon, authenticated
  using (is_active and starts_on <= current_date and (ends_on is null or ends_on >= current_date));
drop policy if exists "site_popups: staff read" on public.site_popups;
create policy "site_popups: staff read" on public.site_popups for select to authenticated using (public.has_permission('communications.view'));
drop policy if exists "site_popups: staff create" on public.site_popups;
create policy "site_popups: staff create" on public.site_popups for insert to authenticated with check (public.has_permission('communications.create'));
drop policy if exists "site_popups: staff edit" on public.site_popups;
create policy "site_popups: staff edit" on public.site_popups for update to authenticated
  using (public.has_permission('communications.edit')) with check (public.has_permission('communications.edit'));
drop policy if exists "site_popups: staff delete" on public.site_popups;
create policy "site_popups: staff delete" on public.site_popups for delete to authenticated using (public.has_permission('communications.delete'));

revoke all on public.flyers, public.flyer_sends, public.site_popups from anon, authenticated;
grant select on public.flyers, public.site_popups to anon;
grant select, insert, update, delete on public.flyers, public.site_popups to authenticated;
grant select, insert on public.flyer_sends to authenticated;
grant all on public.flyers, public.flyer_sends, public.site_popups to service_role;

drop trigger if exists audit_row_change on public.flyers;
select private.enable_audit('public.flyers');
drop trigger if exists audit_row_change on public.site_popups;
select private.enable_audit('public.site_popups');

-- ---------- Ready-made flyers (wording from the website's own pages) ----------
insert into public.flyers (slug, name, headline, subheading, points, link_path, photo_path, theme, sort_order) values
  ('home-care', 'Home Care', 'Home Care',
   'Trusted care and support in the comfort of your own home.',
   array['Personal care', 'Household support', 'Companionship', 'Medication support'],
   '/care-services/home-care', '/images/hero/slide-2-home-care.jpg', 'purple', 10),
  ('elderly-care', 'Elderly Care', 'Elderly Care',
   'Personal, compassionate support for older people at home and in the community.',
   array['Personal care', 'Companionship', 'Medication support', 'Meal support'],
   '/care-services/elderly-care', '/images/home/home-diaspora.jpg', 'orange', 20),
  ('autism-support', 'Autism Support', 'Autism Support',
   'Person-centred support for autistic children, young people, adults and their families.',
   array['Daily living support', 'Community participation', 'Social activities', 'Family support'],
   '/care-services/autism-support', '/images/pexels/carer-playing-with-children.jpg', 'purple', 30),
  ('disability-support', 'Disability Support', 'Disability Support',
   'Support for children and adults with autism, developmental conditions and other disabilities, planned around each person.',
   array['Daily living support', 'Community participation', 'Social activities', 'Supported volunteering'],
   '/care-services/disability-support', '/images/services/disability-support-1.jpg', 'light', 40),
  ('family-respite', 'Family Respite', 'Family Respite',
   'Planned respite for parents and carers who need time to rest, attend appointments, travel or recharge.',
   array['Planned short breaks', 'Trained, trusted carers'],
   '/respite/family-respite', '/images/pexels/reading-with-child.jpg', 'orange', 50),
  ('care-for-loved-ones-in-ghana', 'Care for Loved Ones in Ghana (diaspora)', 'Care for Loved Ones in Ghana',
   'Your loved one may be in Ghana while you are thousands of miles away. We help you stay connected to their care.',
   array['Parent and elderly care', 'Disability and autism support', 'Home support', 'Respite'],
   '/diaspora/care-for-loved-ones-in-ghana', '/images/hero/slide-3-diaspora.jpg', 'purple', 60),
  ('nanny-and-childcare', 'Nanny & Childcare', 'Nanny & Childcare',
   'Dependable nanny and childcare support for children''s daily routines, supervision, personal care and wellbeing.',
   array['Daily routines and supervision', 'Personal care', 'General well-being', 'House help and childcare'],
   '/care-services/nanny-services', '/images/pexels/parent-reading-with-baby.jpg', 'light', 70),
  ('special-needs-support-for-schools', 'Special Needs Support for Schools & Families', 'Special Needs Support for Schools & Families',
   'Trained carers for children with special educational needs: after school, at weekends, in the holidays and, where agreed, at school.',
   array['After-school and one-to-one support', 'Weekend and holiday support', 'Full-time live-in care and support', 'Full-time live-out care and support'],
   '/care-services/school-support', '/images/pexels/reading-with-child.jpg', 'orange', 80),
  ('chasecare-academy', 'ChaseCare Academy courses', 'Train with ChaseCare Academy',
   'Health and social care training at Levels 1, 2 and 3, building the knowledge and confidence for a career in care.',
   array['Health & Social Care', 'First Aid', 'Dementia Care', 'Manual Handling', 'SEN (Special Educational Needs)'],
   '/academy', '/images/pexels/academy-classroom.jpg', 'purple', 90)
on conflict (slug) do nothing;
update public.flyers set call_to_action = 'Register your interest' where slug = 'chasecare-academy' and call_to_action = 'Call or WhatsApp us';
