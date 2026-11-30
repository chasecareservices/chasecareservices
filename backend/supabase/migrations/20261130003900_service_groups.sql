-- =============================================================================
-- Care Services in four clear groups (owner request, 30 Nov 2026):
--   1. Care for Individuals & Families     service_group = 'care'
--   2. Professional & Community Support    service_group = 'partnership' (+ 'respite')
--   3. Care from Abroad                    service_group = 'diaspora'
--   4. ChaseCare Academy                   courses
-- Moves the professional services into group 2 (their web addresses stay under
-- /care-services) and replaces the long Care Services dropdown with the groups.
-- Other menus and menu items are untouched. Safe to run more than once.
-- =============================================================================

update public.services
set service_group = 'partnership'
where service_group = 'care'
  and slug in ('therapy-and-professionals', 'hospital-support', 'school-support', 'community-support');

-- The Care Services dropdown: the four groups instead of every single service.
delete from public.navigation_items c
using public.navigation_items p
where c.parent_id = p.id
  and p.menu = 'main' and p.parent_id is null and p.href = '/care-services';

with children (label, href, sort_order) as (
  values
    ('Care for Individuals & Families', '/care-services#families', 10),
    ('Professional & Community Support', '/care-services#professional', 20),
    ('Care from Abroad', '/diaspora', 30),
    ('Respite & Accommodation', '/respite', 40),
    ('All Care Services', '/care-services', 50)
)
insert into public.navigation_items (menu, label, href, parent_id, sort_order)
select 'main', c.label, c.href, p.id, c.sort_order
from children c
join public.navigation_items p on p.menu = 'main' and p.parent_id is null and p.href = '/care-services';
