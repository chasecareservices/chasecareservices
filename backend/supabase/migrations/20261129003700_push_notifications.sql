-- =============================================================================
-- Phone notifications (web push) for the care worker app and the family app.
--
--   push_subscriptions  one row per phone/browser that said yes to notifications:
--                       the push endpoint and its keys, which app it belongs to
--                       (worker | family), and when it was last used.
--
-- People manage only their own subscriptions. The website server (secret key)
-- reads them to send notifications, and removes ones the phone has cancelled.
-- Notifications never contain health details.
-- =============================================================================

create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade default auth.uid(),
  app         text not null check (app in ('worker', 'family')),
  endpoint    text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh      text not null check (char_length(p256dh) <= 200),
  auth        text not null check (char_length(auth) <= 100),
  user_agent  text check (char_length(user_agent) <= 300),
  created_at  timestamptz not null default now(),
  last_used_at timestamptz
);
comment on table public.push_subscriptions is 'Phones that receive notifications from the care worker or family app.';
create index push_subscriptions_user_idx on public.push_subscriptions (user_id, app);

alter table public.push_subscriptions enable row level security;

create policy "push_subscriptions: own read" on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "push_subscriptions: own add" on public.push_subscriptions
  for insert to authenticated
  with check (user_id = (select auth.uid())
              and ((app = 'worker' and public.is_care_worker()) or (app = 'family' and public.is_family_member())));
create policy "push_subscriptions: own remove" on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.push_subscriptions from anon;
grant select, insert, delete on public.push_subscriptions to authenticated;
revoke truncate, references, trigger on public.push_subscriptions from authenticated;
grant all on public.push_subscriptions to service_role;

-- An announcement can be sent once as a phone notification too.
alter table public.portal_announcements
  add column pushed_at    timestamptz,
  add column pushed_count integer;
