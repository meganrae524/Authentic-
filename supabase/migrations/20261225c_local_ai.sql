-- Local AI fallback: when every hosted engine is busy, `ask` leaves the question here and the
-- person's OWN Mac (running the Authentic helper + Ollama) answers it. Rows are deleted right after.
create table if not exists public.local_ai_jobs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  messages    jsonb not null,
  max_tokens  int not null default 900,
  status      text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  model       text,
  text        text not null default '',
  error       text,
  created_at  timestamptz not null default now()
);
create index if not exists local_ai_jobs_user_status_idx on public.local_ai_jobs (user_id, status, created_at);
alter table public.local_ai_jobs enable row level security;

-- Only the server creates and deletes jobs. A signed-in Mac can read and answer its own person's jobs.
revoke all on public.local_ai_jobs from anon, authenticated;
grant select on public.local_ai_jobs to authenticated;
grant update (status, model, text, error) on public.local_ai_jobs to authenticated;
grant all on public.local_ai_jobs to service_role;

drop policy if exists "read own local ai jobs" on public.local_ai_jobs;
create policy "read own local ai jobs" on public.local_ai_jobs for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "answer own local ai jobs" on public.local_ai_jobs;
create policy "answer own local ai jobs" on public.local_ai_jobs for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Which Macs have a local model ready, and when they last said so.
alter table public.agent_devices add column if not exists local_model text;
alter table public.agent_devices add column if not exists local_seen timestamptz;
