begin;
select plan(7);

-- Seeded people: carer (worker), family (client), editor (staff, not a worker).
create temp table ids on commit drop as
select (select id from auth.users where email = 'carer@chasecare.local') as carer,
       (select id from auth.users where email = 'family@chasecare.local') as fam,
       (select id from auth.users where email = 'editor@chasecare.local') as editor;
grant select on ids to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', (select carer from ids), 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok($$ insert into public.push_subscriptions (app, endpoint, p256dh, auth) values ('worker', 'https://push.example/carer', 'k', 'a') $$, 'a care worker can save their own phone');
select throws_ok($$ insert into public.push_subscriptions (app, endpoint, p256dh, auth) values ('family', 'https://push.example/carer2', 'k', 'a') $$, '42501', null, 'a care worker cannot subscribe to the family app');
select throws_ok($$ insert into public.push_subscriptions (user_id, app, endpoint, p256dh, auth) values ((select fam from ids), 'worker', 'https://push.example/x', 'k', 'a') $$, '42501', null, 'nobody can save a phone for someone else');
select is((select count(*)::int from public.push_subscriptions), 1, 'a care worker sees only their own phones');

select set_config('request.jwt.claims', json_build_object('sub', (select fam from ids), 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok($$ insert into public.push_subscriptions (app, endpoint, p256dh, auth) values ('family', 'https://push.example/fam', 'k', 'a') $$, 'a family member can save their own phone');
select is((select count(*)::int from public.push_subscriptions), 1, 'a family member does not see the care worker''s phone');

select set_config('request.jwt.claims', json_build_object('sub', (select editor from ids), 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok($$ insert into public.push_subscriptions (app, endpoint, p256dh, auth) values ('worker', 'https://push.example/ed', 'k', 'a') $$, '42501', null, 'staff who are not care workers cannot subscribe');

select * from finish();
rollback;
