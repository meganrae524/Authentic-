-- Authentic: Command center. You tell Authentic what to do; it plans steps; your Mac runs the ones you approve.
--
-- agent_tasks:   one row per request. Steps live in `steps` (jsonb). Only the server (agent function,
--                service role) writes tasks, so safety rules can't be skipped by editing rows from the app.
-- agent_devices: the Macs running the Authentic Mac helper, so the app can show "Mac connected".

create table if not exists public.agent_tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  prompt      text not null,
  status      text not null default 'thinking'
              check (status in ('thinking', 'waiting', 'ready', 'running', 'done', 'failed', 'cancelled')),
  message     text,
  steps       jsonb not null default '[]'::jsonb,
  rounds      int not null default 0,
  auto_safe   boolean not null default false,
  device      text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists agent_tasks_user_time_idx on public.agent_tasks (user_id, created_at desc);
create index if not exists agent_tasks_user_status_idx on public.agent_tasks (user_id, status);

alter table public.agent_tasks enable row level security;

drop policy if exists "read own agent tasks" on public.agent_tasks;
create policy "read own agent tasks" on public.agent_tasks for select to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.agent_devices (
  user_id     uuid not null references auth.users(id) on delete cascade,
  device      text not null,
  name        text,
  os          text,
  trusted     boolean not null default false,
  last_seen   timestamptz not null default now(),
  primary key (user_id, device)
);

alter table public.agent_devices enable row level security;

drop policy if exists "read own agent devices" on public.agent_devices;
create policy "read own agent devices" on public.agent_devices for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "add own agent devices" on public.agent_devices;
create policy "add own agent devices" on public.agent_devices for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "update own agent devices" on public.agent_devices;
create policy "update own agent devices" on public.agent_devices for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "remove own agent devices" on public.agent_devices;
create policy "remove own agent devices" on public.agent_devices for delete to authenticated
  using ((select auth.uid()) = user_id);
