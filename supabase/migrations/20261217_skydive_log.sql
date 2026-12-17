-- Skydive log: jumps you add yourself, plus a bucket list of jumps you want. Private to each person.
create table if not exists public.skydive_log (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null default 'jump' check (kind in ('jump', 'goal')),
  day         date not null default current_date,
  place       text not null default '' check (char_length(place) <= 200),
  altitude_ft integer check (altitude_ft is null or (altitude_ft >= 0 and altitude_ft < 100000)),
  notes       text not null default '' check (char_length(notes) <= 2000),
  done        boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists skydive_log_user_day_idx on public.skydive_log (user_id, day desc);
alter table public.skydive_log enable row level security;
create policy "own skydive read" on public.skydive_log for select to authenticated using ((select auth.uid()) = user_id);
create policy "own skydive add" on public.skydive_log for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own skydive update" on public.skydive_log for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own skydive delete" on public.skydive_log for delete to authenticated using ((select auth.uid()) = user_id);
