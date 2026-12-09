-- Uploaded flyer designs and pop-up pictures.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1', 'editor@uploads.test');
insert into public.user_roles (user_id, role_key) values ('00000000-0000-0000-0000-0000000000e1', 'content_editor');

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000e1", "role": "authenticated", "aal": "aal2"}';
select lives_ok($$ insert into public.flyers (slug, name, headline, design_path, is_published)
  values ('canva-open-day', 'Open day', 'Open day', 'flyers/2026/0b7c3a52-6a51-4d0e-9a33-2f1f6b2b9c11.jpg', true) $$,
  'the office can add a flyer they designed themselves');
select throws_ok($$ insert into public.flyers (slug, name, headline, design_path) values ('bad-design', 'Bad', 'Bad', 'https://evil.example/x.jpg') $$,
  '23514', null, 'a design must be a file uploaded to the media library');
select throws_ok($$ insert into public.flyers (slug, name, headline, design_path) values ('bad-design2', 'Bad', 'Bad', 'flyers/2026/0b7c3a52-6a51-4d0e-9a33-2f1f6b2b9c11.pdf') $$,
  '23514', null, 'a design must be a JPG or PNG');

insert into public.site_popups (title, starts_on) values ('Uploads test', current_date);
select lives_ok($$ update public.site_popups set image_path = 'flyers/2026/0b7c3a52-6a51-4d0e-9a33-2f1f6b2b9c11.png', image_alt = 'Open day poster' where title = 'Uploads test' $$,
  'the office can put a picture in the pop-up');
select is((select version from public.site_popups where title = 'Uploads test'), 2, 'a new picture shows the pop-up again to people who closed it');
select throws_ok($$ update public.site_popups set image_path = '../secret.png' where title = 'Uploads test' $$, '23514', null, 'pop-up pictures must come from the media library');

select * from finish();
rollback;
