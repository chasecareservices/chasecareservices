-- =============================================================================
-- Service pages answer the five questions families ask: who it's for, what's
-- included, how it works, what it costs, and how to start.
--   how_it_works  the steps, in order (empty = the standard Chase Care steps)
--   pricing       how pricing works for this service (empty = the standard wording)
-- Safe to run more than once.
-- =============================================================================

alter table public.services
  add column if not exists how_it_works text[] not null default '{}',
  add column if not exists pricing text check (char_length(pricing) <= 1000);

comment on column public.services.how_it_works is 'The steps from first contact to care starting, in order. Empty: the website shows the standard steps.';
comment on column public.services.pricing is 'How pricing works for this service, e.g. "From GH₵ 250 per visit" or "Quoted after a free assessment". Empty: standard wording.';
