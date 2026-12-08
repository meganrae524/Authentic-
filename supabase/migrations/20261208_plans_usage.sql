-- Authentic: plans (Free / Go / Plus / Max) and AI usage per person.
-- People can READ their own plan and usage. Only the server (service role) can WRITE them,
-- so nobody can give themselves a free upgrade from the app.

create table if not exists public.plans (
  user_id                 uuid primary key references auth.users(id) on delete cascade,
  tier                    text not null default 'free' check (tier in ('free', 'go', 'plus', 'max', 'owner')),
  source                  text,                 -- 'stripe' | 'apple' | 'manual'
  stripe_customer_id      text,
  stripe_subscription_id  text,
  current_period_end      timestamptz,
  updated_at              timestamptz not null default now()
);

create index if not exists plans_stripe_sub_idx on public.plans (stripe_subscription_id);

create table if not exists public.usage_log (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  model       text not null,
  effort      text,
  cost_usd    numeric(10, 5) not null default 0,   -- what this answer cost in AI fees
  created_at  timestamptz not null default now()
);

create index if not exists usage_log_user_month_idx on public.usage_log (user_id, created_at desc);

alter table public.plans     enable row level security;
alter table public.usage_log enable row level security;

drop policy if exists "own plan - read"  on public.plans;
drop policy if exists "own usage - read" on public.usage_log;

create policy "own plan - read"  on public.plans     for select to authenticated using ((select auth.uid()) = user_id);
create policy "own usage - read" on public.usage_log for select to authenticated using ((select auth.uid()) = user_id);
-- No insert/update/delete policies on purpose: only the Edge Functions (service role) write here.
