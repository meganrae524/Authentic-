-- Authentic: Work (Slack + Microsoft Teams).
-- Each person connects their own Slack / Teams account. Authentic pulls in recent threads,
-- flags what's urgent and drafts replies. Nothing is ever sent unless the person taps Send.

-- Sign-in tokens. Encrypted by the server before they're stored. No policies: only the server
-- (service role) can read or write this table, so tokens never reach the app.
create table if not exists public.work_connections (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  provider      text not null check (provider in ('slack', 'teams')),
  team_id       text not null,            -- Slack workspace id / Microsoft tenant id
  team_name     text,
  account_id    text not null,            -- their Slack user id / Microsoft user id
  account_name  text,
  access_token  text not null,            -- encrypted
  refresh_token text,                     -- encrypted
  expires_at    timestamptz,
  scopes        text,
  synced_at     timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id, provider, team_id)
);
alter table public.work_connections enable row level security;

-- Short-lived "connect" requests (protects the sign-in round trip). Server only.
create table if not exists public.work_oauth_states (
  nonce       text primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  provider    text not null check (provider in ('slack', 'teams')),
  return_to   text not null,
  created_at  timestamptz not null default now()
);
alter table public.work_oauth_states enable row level security;

-- The threads Authentic pulled in, with its read on them and a drafted reply.
create table if not exists public.work_threads (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  connection_id uuid references public.work_connections(id) on delete cascade,
  provider      text not null check (provider in ('slack', 'teams')),
  conv_id       text not null,            -- Slack channel id / Teams chat id
  conv_name     text,
  conv_kind     text not null default 'channel' check (conv_kind in ('dm', 'group', 'channel')),
  thread_key    text not null,            -- Slack thread ts (or message ts) / Teams chat id
  reply_to      text,                     -- Slack thread_ts to reply into
  permalink     text,
  last_from     text,
  last_text     text,
  last_at       timestamptz,
  messages      jsonb not null default '[]'::jsonb,   -- [{from, text, at, me}]
  mentions_me   boolean not null default false,
  urgent        boolean not null default false,
  urgent_why    text,
  summary       text,
  needs_reply   boolean not null default false,
  draft         text,
  status        text not null default 'open' check (status in ('open', 'sent', 'done')),
  error         text,
  sent_at       timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id, provider, conv_id, thread_key)
);
create index if not exists work_threads_user_idx on public.work_threads (user_id, status, urgent desc, last_at desc);

alter table public.work_threads enable row level security;
drop policy if exists "own rows" on public.work_threads;
create policy "own rows" on public.work_threads for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
