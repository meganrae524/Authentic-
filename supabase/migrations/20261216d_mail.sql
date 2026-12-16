-- Email (Gmail + Outlook): read-only triage. Tokens are encrypted by the server; no policies = only the server can read them.
create table if not exists public.mail_connections (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  provider      text not null check (provider in ('gmail', 'outlook')),
  account_email text,
  access_token  text not null,
  refresh_token text,
  expires_at    timestamptz,
  created_at    timestamptz not null default now(),
  unique (user_id, provider)
);
alter table public.mail_connections enable row level security;

create table if not exists public.mail_oauth_states (
  nonce      text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  provider   text not null check (provider in ('gmail', 'outlook')),
  return_to  text not null,
  created_at timestamptz not null default now()
);
alter table public.mail_oauth_states enable row level security;
