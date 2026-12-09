-- Flyers and the website pop-up.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'editor@flyers.test'),
  ('00000000-0000-0000-0000-0000000000f2', 'carer@flyers.test');
insert into public.user_roles (user_id, role_key) values
  ('00000000-0000-0000-0000-0000000000f1', 'content_editor'),
  ('00000000-0000-0000-0000-0000000000f2', 'worker');

select ok((select count(*) from public.flyers) >= 9, 'ready-made flyers are there');

-- Visitors see published flyers and live pop-ups only
set local role anon;
select ok((select count(*) from public.flyers) >= 9, 'visitors can open published flyers');
select throws_ok($$ insert into public.flyers (slug, name, headline) values ('x', 'X x', 'X x') $$, '42501', null, 'visitors cannot make flyers');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000f1", "role": "authenticated", "aal": "aal2"}';
select lives_ok($$ insert into public.flyers (slug, name, headline, is_published) values ('draft-flyer', 'Draft', 'Coming soon', false) $$, 'the office can make a flyer');
select throws_ok($$ insert into public.flyers (slug, name, headline, link_path) values ('bad', 'Bad', 'Bad', 'https://evil.example') $$, '23514', null, 'flyers link only to pages on the website');
select lives_ok($$ insert into public.site_popups (id, title, body, button_label, button_href) values ('00000000-0000-4000-8000-0000000000e1', 'Open day', 'Come and meet us.', 'Find out more', '/events') $$, 'the office can make a pop-up');
select throws_ok($$ insert into public.site_popups (title, button_href) values ('Bad', 'javascript:alert(1)') $$, '23514', null, 'pop-up buttons cannot run scripts');
update public.site_popups set body = 'Come and meet the team.' where id = '00000000-0000-4000-8000-0000000000e1';
select is((select version from public.site_popups where id = '00000000-0000-4000-8000-0000000000e1'), 2, 'changing a pop-up shows it again');
select lives_ok($$ insert into public.flyer_sends (flyer_id, channel, recipients) select id, 'subscribers', 3 from public.flyers where slug = 'home-care' $$, 'sends are recorded');
reset role;

set local role anon;
select is((select count(*)::int from public.flyers where slug = 'draft-flyer'), 0, 'visitors cannot see unpublished flyers');
select is((select count(*)::int from public.site_popups), 1, 'visitors see the live pop-up');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000f2", "role": "authenticated", "aal": "aal1"}';
select is_empty($$ select id from public.flyer_sends $$, 'other users cannot see who flyers were sent to');

select * from finish();
rollback;
