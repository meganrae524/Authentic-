-- Vault: important documents and medical/health records, private to each person.
-- vault_items holds the details; files go in the private "vault" storage bucket, one folder per person.
create table if not exists public.vault_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null default 'document' check (kind in ('document', 'medical', 'insurance', 'id', 'other')),
  title       text not null check (char_length(title) between 1 and 200),
  notes       text check (char_length(notes) <= 5000),
  file_path   text,
  file_name   text,
  created_at  timestamptz not null default now()
);
create index if not exists vault_items_user_time_idx on public.vault_items (user_id, created_at desc);
alter table public.vault_items enable row level security;
drop policy if exists "own vault read" on public.vault_items;
create policy "own vault read" on public.vault_items for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "own vault add" on public.vault_items;
create policy "own vault add" on public.vault_items for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "own vault delete" on public.vault_items;
create policy "own vault delete" on public.vault_items for delete to authenticated using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit)
values ('vault', 'vault', false, 15728640)
on conflict (id) do nothing;
drop policy if exists "own vault files read" on storage.objects;
create policy "own vault files read" on storage.objects for select
  using (bucket_id = 'vault' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "own vault files write" on storage.objects;
create policy "own vault files write" on storage.objects for insert
  with check (bucket_id = 'vault' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "own vault files delete" on storage.objects;
create policy "own vault files delete" on storage.objects for delete
  using (bucket_id = 'vault' and (storage.foldername(name))[1] = (select auth.uid())::text);
