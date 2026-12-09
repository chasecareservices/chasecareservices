-- =============================================================================
-- Your own flyer designs (e.g. made in Canva) and pictures in the website pop-up.
--   flyers.design_path      : an uploaded finished flyer (JPG/PNG in public-media).
--                             When set, it is used instead of the ready-made layout.
--   site_popups.image_path  : a picture uploaded just for the pop-up.
-- =============================================================================

alter table public.flyers add column if not exists design_path text;
alter table public.flyers drop constraint if exists flyers_design_path_check;
alter table public.flyers add constraint flyers_design_path_check
  check (design_path is null or design_path ~ '^[a-z0-9-]{1,40}/[0-9]{4}/[0-9a-f-]{36}\.(jpg|png)$');
comment on column public.flyers.design_path is 'An uploaded finished flyer (public-media path). Used instead of the ready-made layout.';

alter table public.site_popups add column if not exists image_path text;
alter table public.site_popups add column if not exists image_alt text;
alter table public.site_popups drop constraint if exists site_popups_image_path_check;
alter table public.site_popups add constraint site_popups_image_path_check
  check (image_path is null or image_path ~ '^[a-z0-9-]{1,40}/[0-9]{4}/[0-9a-f-]{36}\.(jpg|png|webp|gif)$');
alter table public.site_popups drop constraint if exists site_popups_image_alt_check;
alter table public.site_popups add constraint site_popups_image_alt_check check (image_alt is null or length(image_alt) <= 300);

-- A changed pop-up (now including its picture) is shown again to people who closed the old one.
create or replace function private.bump_popup_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.title, coalesce(new.body, ''), coalesce(new.button_label, ''), coalesce(new.button_href, ''), new.flyer_id, coalesce(new.image_path, ''))
     is distinct from (old.title, coalesce(old.body, ''), coalesce(old.button_label, ''), coalesce(old.button_href, ''), old.flyer_id, coalesce(old.image_path, '')) then
    new.version := old.version + 1;
  end if;
  return new;
end;
$$;
