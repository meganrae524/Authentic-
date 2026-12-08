-- Authentic: lead agents (find → write → send → track). Each person only sees their own leads.

create table if not exists public.leads (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  campaign    text not null default 'default',     -- e.g. "dealers · Marietta, GA"
  business    text not null,
  city        text,
  website     text,
  email       text,
  phone       text,
  hook        text,                                 -- one real, specific detail to mention
  subject     text,
  draft       text,
  status      text not null default 'found'
              check (status in ('found', 'drafted', 'sent', 'replied', 'booked', 'not_interested')),
  sent_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create unique index if not exists leads_user_business_city_idx on public.leads (user_id, lower(business), lower(coalesce(city, '')));
create index if not exists leads_user_status_idx on public.leads (user_id, status, created_at desc);

alter table public.leads enable row level security;

drop policy if exists "own leads" on public.leads;
create policy "own leads" on public.leads for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
