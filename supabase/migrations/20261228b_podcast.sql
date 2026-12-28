-- Podcast: one show per person, episodes with audio in a public "podcast" storage bucket
-- (podcast apps need to fetch audio without signing in). The RSS feed is served by the podcast-feed function.
create table if not exists public.podcast_shows (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  slug        text not null unique check (slug ~ '^[a-z0-9-]{3,60}$'),
  title       text not null default 'Authentic Uncensored' check (char_length(title) between 1 and 200),
  description text not null default '' check (char_length(description) <= 4000),
  author      text not null default '' check (char_length(author) <= 200),
  email       text not null default '' check (char_length(email) <= 200),
  cover_path  text,
  explicit    boolean not null default true,
  created_at  timestamptz not null default now()
);
create table if not exists public.podcast_episodes (
  id          uuid primary key default gen_random_uuid(),
  show_id     uuid not null references public.podcast_shows(id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  description text not null default '' check (char_length(description) <= 4000),
  audio_path  text not null,
  mime        text not null default 'audio/mpeg',
  bytes       bigint not null default 0,
  duration_s  integer,
  published   boolean not null default true,
  pub_date    timestamptz not null default now()
);
create index if not exists podcast_episodes_show_idx on public.podcast_episodes (show_id, pub_date desc);
alter table public.podcast_shows enable row level security;
alter table public.podcast_episodes enable row level security;
-- Shows and published episodes are public (that is what a feed is); owners see and change their own.
drop policy if exists "podcast show read" on public.podcast_shows;
create policy "podcast show read" on public.podcast_shows for select using (true);
drop policy if exists "podcast show add" on public.podcast_shows;
create policy "podcast show add" on public.podcast_shows for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "podcast show update" on public.podcast_shows;
create policy "podcast show update" on public.podcast_shows for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "podcast ep read" on public.podcast_episodes;
create policy "podcast ep read" on public.podcast_episodes for select using (published or (select auth.uid()) = user_id);
drop policy if exists "podcast ep add" on public.podcast_episodes;
create policy "podcast ep add" on public.podcast_episodes for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "podcast ep update" on public.podcast_episodes;
create policy "podcast ep update" on public.podcast_episodes for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "podcast ep delete" on public.podcast_episodes;
create policy "podcast ep delete" on public.podcast_episodes for delete to authenticated using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit)
values ('podcast', 'podcast', true, 52428800)
on conflict (id) do nothing;
drop policy if exists "podcast files write" on storage.objects;
create policy "podcast files write" on storage.objects for insert to authenticated
  with check (bucket_id = 'podcast' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "podcast files delete" on storage.objects;
create policy "podcast files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'podcast' and (storage.foldername(name))[1] = (select auth.uid())::text);
