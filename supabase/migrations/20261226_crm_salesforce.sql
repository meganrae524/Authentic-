-- Authentic: CRM (Salesforce). Read-only. Each person connects their own Salesforce org; Authentic pulls in
-- open tasks, leads, opportunities and contacts, flags what's urgent and suggests the next step.
-- Nothing is ever written back to Salesforce.

-- Sign-in tokens, encrypted by the server. No policies: service role only, so tokens never reach the app.
create table if not exists public.crm_connections (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  provider      text not null default 'salesforce' check (provider in ('salesforce')),
  instance_url  text not null,
  org_id        text not null,
  org_name      text,
  account_id    text not null,
  account_name  text,
  access_token  text not null,   -- encrypted
  refresh_token text,            -- encrypted
  synced_at     timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id, provider, org_id)
);
alter table public.crm_connections enable row level security;

create table if not exists public.crm_oauth_states (
  nonce         text primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  return_to     text not null,
  code_verifier text not null,
  login_host    text not null default 'login.salesforce.com',
  created_at    timestamptz not null default now()
);
alter table public.crm_oauth_states enable row level security;

create table if not exists public.crm_records (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  connection_id uuid references public.crm_connections(id) on delete cascade,
  kind          text not null check (kind in ('task', 'lead', 'opportunity', 'contact')),
  sf_id         text not null,
  title         text not null,
  subtitle      text,
  amount        numeric,
  stage         text,
  due_at        timestamptz,
  url           text,
  summary       text,
  next_step     text,
  urgent        boolean not null default false,
  urgent_why    text,
  status        text not null default 'open' check (status in ('open', 'done')),
  raw           jsonb not null default '{}'::jsonb,
  updated_at    timestamptz not null default now(),
  unique (user_id, kind, sf_id)
);
create index if not exists crm_records_user_idx on public.crm_records (user_id, status, urgent desc, due_at);
alter table public.crm_records enable row level security;
drop policy if exists "own rows" on public.crm_records;
create policy "own rows" on public.crm_records for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
