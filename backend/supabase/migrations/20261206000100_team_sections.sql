-- The About page team headings changed (December 2026). The page decides their order, so the
-- column now takes any short heading instead of a fixed list.
alter table public.team_members drop constraint if exists team_members_team_section_check;
alter table public.team_members add constraint team_members_team_section_check
  check (char_length(team_section) <= 80);
