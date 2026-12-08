-- Authentic: Today board items + merged iCloud data (calendar, reminders, contacts, iMessages).
-- Every table is private per person (row-level security). Data from every device and every
-- iCloud account signed into the same Authentic account merges here.

-- ---------- Today board ----------
create table if not exists public.items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  space       text not null default 'personal',   -- mind | relationships | work | health | money | growth | personal
  kind        text not null default 'task',       -- task | goal | note
  title       text not null,
  detail      text,
  starts_at   timestamptz,
  status      text not null default 'open',       -- open | done
  created_at  timestamptz not null default now()
);
create index if not exists items_user_idx on public.items (user_id, status, starts_at);

-- ---------- Calendar events + reminders synced from each device ----------
create table if not exists public.synced_events (
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  source      text not null,                       -- which device, e.g. "iPhone a1b2"
  ext_id      text not null,                       -- the event/reminder id on that device
  kind        text not null,                       -- event | reminder
  calendar    text,                                -- calendar / list name (shows which iCloud)
  title       text not null,
  starts_at   timestamptz,
  ends_at     timestamptz,
  all_day     boolean default false,
  location    text,
  notes       text,
  completed   boolean default false,
  synced_at   timestamptz not null default now(),
  primary key (user_id, source, ext_id)
);
create index if not exists synced_events_time_idx on public.synced_events (user_id, starts_at);

-- ---------- Contacts synced from each device ----------
create table if not exists public.synced_contacts (
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  source      text not null,
  ext_id      text not null,
  name        text not null,
  company     text,
  job_title   text,
  phones      text[] default '{}',
  emails      text[] default '{}',
  birthday    text,
  synced_at   timestamptz not null default now(),
  primary key (user_id, source, ext_id)
);
create index if not exists synced_contacts_name_idx on public.synced_contacts (user_id, name);

-- ---------- iMessages from the Mac bridge ----------
create table if not exists public.imessages (
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  guid         text not null,                      -- Apple's message id (dedupes across Macs)
  chat         text,                               -- group name or the other person's handle
  handle       text,                               -- phone / email of the other person
  contact_name text,                               -- name from the Mac's Contacts, if found
  is_from_me   boolean not null default false,
  body         text not null,
  sent_at      timestamptz not null,
  primary key (user_id, guid)
);
create index if not exists imessages_time_idx on public.imessages (user_id, sent_at desc);

-- ---------- Row-level security: each person only touches their own rows ----------
do $$
declare t text;
begin
  foreach t in array array['items','synced_events','synced_contacts','imessages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
