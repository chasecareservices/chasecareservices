-- Leadership & team structure on the About page.
--   team_section  the heading a person (or a pair) is shown under, e.g. "Leadership"
--   tagline       the short line under the role, e.g. "Partnerships | Family Outreach"
--   kind          adds 'ambassador' and 'volunteer' (shown as simple name lists)

alter table public.team_members drop constraint if exists team_members_kind_check;
alter table public.team_members add constraint team_members_kind_check
  check (kind in ('board', 'team', 'trainer', 'ambassador', 'volunteer'));

alter table public.team_members add column if not exists team_section text
  check (team_section in ('Leadership', 'Enterprise & Operations', 'Community & Education', 'Communications & Outreach'));
alter table public.team_members add column if not exists tagline text check (char_length(tagline) <= 160);
