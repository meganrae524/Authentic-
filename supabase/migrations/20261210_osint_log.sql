-- Authentic: OSINT research log. One row per lookup, for the daily limit and abuse review.
-- People can read their own history; only the server (service role) writes.

create table if not exists public.osint_log (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('domain', 'url', 'email', 'ip', 'company')),
  target      text not null,
  verdict     text,
  created_at  timestamptz not null default now()
);

create index if not exists osint_log_user_time_idx on public.osint_log (user_id, created_at desc);

alter table public.osint_log enable row level security;

drop policy if exists "read own osint log" on public.osint_log;
create policy "read own osint log" on public.osint_log for select to authenticated
  using ((select auth.uid()) = user_id);
