-- Agent threads: a task can split into child tasks that work in parallel. Each child is its own agent_tasks row
-- (so the app shows it as its own thread with its own status) pointing at the task that started it.
alter table public.agent_tasks add column if not exists parent_id uuid references public.agent_tasks(id) on delete cascade;
alter table public.agent_tasks add column if not exists title text;
create index if not exists agent_tasks_parent_idx on public.agent_tasks (parent_id) where parent_id is not null;
