-- =============================================================================
-- Trust (owner request, 30 Nov 2026):
--   * Testimonials get a topic, so Academy pages can show learners' words and
--     care pages families' words. Existing testimonials are about care.
--   * The new public Safeguarding Statement (/safeguarding) is added to the footer
--     menu and under "About Us" in the main menu (only if not already there).
-- Safe to run more than once.
-- =============================================================================

alter table public.testimonials
  add column if not exists topic text not null default 'care' check (topic in ('care', 'academy', 'general'));
comment on column public.testimonials.topic is 'Where it is shown: care (families), academy (learners), or general (both).';

insert into public.navigation_items (menu, label, href, sort_order)
select 'footer', 'Safeguarding Statement', '/safeguarding', 50
where not exists (select 1 from public.navigation_items where menu = 'footer' and href = '/safeguarding');

insert into public.navigation_items (menu, label, href, parent_id, sort_order)
select 'main', 'Safeguarding', '/safeguarding', p.id, 55
from public.navigation_items p
where p.menu = 'main' and p.parent_id is null and p.href = '/about'
  and not exists (select 1 from public.navigation_items c where c.parent_id = p.id and c.href = '/safeguarding');
