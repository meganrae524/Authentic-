-- Chat history: every conversation and its messages, private to each person.
create table if not exists public.conversations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null default 'New chat',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists conversations_user_updated on public.conversations (user_id, updated_at desc);

create table if not exists public.messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references public.conversations(id) on delete cascade,
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  role             text not null check (role in ('user','assistant')),
  content          text not null default '',
  attachments      jsonb not null default '[]'::jsonb,   -- [{ name, type, path }]
  meta             jsonb,                                  -- sources, model, knowledge label
  created_at       timestamptz not null default now()
);
create index if not exists messages_conversation_created on public.messages (conversation_id, created_at);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

drop policy if exists "own conversations" on public.conversations;
create policy "own conversations" on public.conversations
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "own messages" on public.messages;
create policy "own messages" on public.messages
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Files people attach in chat (photos, PDFs, documents). Private bucket, one folder per person.
insert into storage.buckets (id, name, public, file_size_limit)
values ('files', 'files', false, 26214400)
on conflict (id) do nothing;

drop policy if exists "own files read" on storage.objects;
create policy "own files read" on storage.objects for select
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "own files write" on storage.objects;
create policy "own files write" on storage.objects for insert
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "own files delete" on storage.objects;
create policy "own files delete" on storage.objects for delete
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
