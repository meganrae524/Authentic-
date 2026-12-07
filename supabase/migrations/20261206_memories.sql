-- Authentic: memories table (skip if you already have one with user_id + content).
-- Each user only ever sees their own memories (Carrie, Gregory, Alex stay separate from Megan).

create table if not exists public.memories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  content     text not null,
  category    text,                       -- e.g. 'personality', 'emotional', 'values', 'communication', 'astrology' (emotional profile, always loaded)
                                        --  or 'salon', 'airbnb', 'dealership', 'boss', 'personal' (life data)
  created_at  timestamptz not null default now()
);

create index if not exists memories_user_created_idx on public.memories (user_id, created_at desc);

alter table public.memories enable row level security;

drop policy if exists "own memories - read"   on public.memories;
drop policy if exists "own memories - write"  on public.memories;
drop policy if exists "own memories - update" on public.memories;
drop policy if exists "own memories - delete" on public.memories;

create policy "own memories - read"   on public.memories for select using (auth.uid() = user_id);
create policy "own memories - write"  on public.memories for insert with check (auth.uid() = user_id);
create policy "own memories - update" on public.memories for update using (auth.uid() = user_id);
create policy "own memories - delete" on public.memories for delete using (auth.uid() = user_id);
