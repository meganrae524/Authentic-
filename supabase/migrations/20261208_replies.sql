-- Authentic: "Reply like me". Drafts replies to your texts and emails in your voice.
-- Your Mac sends approved iMessage replies through the Messages app.

create table if not exists public.replies (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  channel       text not null default 'imessage' check (channel in ('imessage', 'email', 'text')),
  handle        text,                    -- phone / email to reply to
  contact_name  text,
  in_guid       text,                    -- the incoming iMessage's id (one draft per message)
  incoming      text not null,           -- what they said
  incoming_at   timestamptz,
  subject       text,                    -- email replies
  draft         text,
  reason        text,                    -- why it was skipped or needs you
  status        text not null default 'pending'
                check (status in ('pending', 'needs_you', 'approved', 'sending', 'sent', 'skipped', 'failed')),
  error         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  sent_at       timestamptz
);
create unique index if not exists replies_user_guid_idx on public.replies (user_id, in_guid) where in_guid is not null;
create index if not exists replies_user_status_idx on public.replies (user_id, status, created_at desc);

-- Per person: ask me first (default), auto-reply, or never reply.
create table if not exists public.reply_contacts (
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  handle        text not null,
  contact_name  text,
  mode          text not null default 'ask' check (mode in ('ask', 'auto', 'never')),
  updated_at    timestamptz not null default now(),
  primary key (user_id, handle)
);

alter table public.replies        enable row level security;
alter table public.reply_contacts enable row level security;
drop policy if exists "own rows" on public.replies;
drop policy if exists "own rows" on public.reply_contacts;
create policy "own rows" on public.replies        for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows" on public.reply_contacts for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Personal key for the iPhone Shortcut ("When I get a message → ask Authentic → send the reply").
-- Only a hash is stored; the key itself is shown to you once.
create table if not exists public.api_keys (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  key_hash    text not null unique,
  created_at  timestamptz not null default now()
);
alter table public.api_keys enable row level security;
-- No policies: only the server reads or writes keys.
