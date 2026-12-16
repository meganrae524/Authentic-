-- Health log: daily numbers you add yourself (sleep, steps, water, weight, energy). Private to each person.
create table if not exists public.health_log (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day         date not null default current_date,
  metric      text not null check (metric in ('sleep', 'steps', 'water', 'weight', 'energy')),
  value       numeric not null check (value >= 0 and value < 1000000),
  created_at  timestamptz not null default now()
);
create index if not exists health_log_user_day_idx on public.health_log (user_id, day desc);
alter table public.health_log enable row level security;
create policy "own health read" on public.health_log for select to authenticated using ((select auth.uid()) = user_id);
create policy "own health add" on public.health_log for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own health delete" on public.health_log for delete to authenticated using ((select auth.uid()) = user_id);
