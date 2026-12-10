-- Projects + teams: group chats into a project, give it shared instructions, share it with people
-- (owner / editor / viewer), and talk in a live team chat where anyone can @Authentic.
--
-- Additive only: new tables, one nullable column on conversations, a few extra columns on reports.
-- Version 1.0.1 of the app keeps working unchanged (its chats simply have no project).

-- ---------------------------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------------------------
create table if not exists public.projects (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name         text not null check (length(btrim(name)) between 1 and 80),
  description  text check (description is null or length(description) <= 500),
  instructions text check (instructions is null or length(instructions) <= 8000), -- how Authentic should work in this project
  icon         text not null default '◆' check (length(icon) <= 8),
  space        text not null default 'personal',                                   -- which Space it lives in
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists projects_owner on public.projects (owner_id);

create table if not exists public.project_members (
  project_id   uuid not null references public.projects(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  role         text not null default 'editor' check (role in ('owner','editor','viewer')),
  display_name text not null default 'Member' check (length(display_name) between 1 and 60),
  joined_at    timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index if not exists project_members_user on public.project_members (user_id);

-- Share links: whoever opens the link (and is signed in) joins with the link's role.
create table if not exists public.project_links (
  token        text primary key default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  project_id   uuid not null references public.projects(id) on delete cascade,
  role         text not null default 'editor' check (role in ('editor','viewer')),
  created_by   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '14 days',
  revoked      boolean not null default false
);
create index if not exists project_links_project on public.project_links (project_id);

-- Membership helpers. SECURITY DEFINER so policies can ask "is this person in the project?"
-- without recursing through project_members' own policies.
create or replace function public.project_role(p uuid)
returns text language sql stable security definer set search_path = public as $$
  select role from public.project_members where project_id = p and user_id = auth.uid()
$$;

create or replace function public.is_project_member(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.project_members where project_id = p and user_id = auth.uid())
$$;

create or replace function public.can_edit_project(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.project_members where project_id = p and user_id = auth.uid() and role in ('owner','editor'))
$$;

revoke all on function public.project_role(uuid), public.is_project_member(uuid), public.can_edit_project(uuid) from public, anon;
grant execute on function public.project_role(uuid), public.is_project_member(uuid), public.can_edit_project(uuid) to authenticated;

-- A short, friendly name for the person (shown to teammates). Never their email address.
create or replace function public.member_name()
returns text language sql stable security definer set search_path = public, auth as $$
  select left(coalesce(
    nullif(btrim(u.raw_user_meta_data->>'name'), ''),
    nullif(btrim(u.raw_user_meta_data->>'full_name'), ''),
    nullif(btrim(u.raw_user_meta_data->>'display_name'), ''),
    'Member'), 60)
  from auth.users u where u.id = auth.uid()
$$;
revoke all on function public.member_name() from public, anon;

-- The person who creates a project becomes its owner.
create or replace function public.projects_add_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.project_members (project_id, user_id, role, display_name)
  values (new.id, new.owner_id, 'owner', coalesce(public.member_name(), 'Owner'))
  on conflict (project_id, user_id) do update set role = 'owner';
  return new;
end $$;
drop trigger if exists projects_add_owner on public.projects;
create trigger projects_add_owner after insert on public.projects
  for each row execute function public.projects_add_owner();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists projects_touch on public.projects;
create trigger projects_touch before update on public.projects
  for each row execute function public.touch_updated_at();

alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.project_links enable row level security;

drop policy if exists "projects: members read" on public.projects;
create policy "projects: members read" on public.projects for select
  using (owner_id = (select auth.uid()) or public.is_project_member(id));  -- owner check lets insert ... returning work
drop policy if exists "projects: create own" on public.projects;
create policy "projects: create own" on public.projects for insert
  with check (owner_id = (select auth.uid()));
drop policy if exists "projects: editors update" on public.projects;
create policy "projects: editors update" on public.projects for update
  using (public.can_edit_project(id)) with check (public.can_edit_project(id));
drop policy if exists "projects: owner deletes" on public.projects;
create policy "projects: owner deletes" on public.projects for delete
  using (owner_id = (select auth.uid()));
-- Only the owner can hand ownership over (owner_id can't be changed by editors).
create or replace function public.projects_guard_owner()
returns trigger language plpgsql as $$
begin
  if new.owner_id is distinct from old.owner_id and old.owner_id is distinct from auth.uid() then
    raise exception 'Only the owner can transfer a project';
  end if;
  return new;
end $$;
drop trigger if exists projects_guard_owner on public.projects;
create trigger projects_guard_owner before update on public.projects
  for each row execute function public.projects_guard_owner();

-- Members: everyone in a project sees who else is in it. Changes go through the functions below.
drop policy if exists "members: see teammates" on public.project_members;
create policy "members: see teammates" on public.project_members for select
  using (public.is_project_member(project_id));
drop policy if exists "members: rename self" on public.project_members;
create policy "members: rename self" on public.project_members for update
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- Role changes are not allowed through a plain update (only display_name may change).
create or replace function public.project_members_guard()
returns trigger language plpgsql as $$
begin
  if new.role is distinct from old.role and current_setting('authentic.role_change', true) is distinct from 'on' then
    raise exception 'Use set_member_role to change roles';
  end if;
  if new.project_id <> old.project_id or new.user_id <> old.user_id then
    raise exception 'Membership cannot be moved';
  end if;
  return new;
end $$;
drop trigger if exists project_members_guard on public.project_members;
create trigger project_members_guard before update on public.project_members
  for each row execute function public.project_members_guard();

drop policy if exists "links: editors manage" on public.project_links;
create policy "links: editors manage" on public.project_links for all
  using (public.can_edit_project(project_id))
  with check (public.can_edit_project(project_id) and created_by = (select auth.uid()));

-- Join with a share link. Returns the project id.
create or replace function public.join_project(link text)
returns uuid language plpgsql security definer set search_path = public as $$
declare l public.project_links; me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first'; end if;
  select * into l from public.project_links where token = link;
  if not found or l.revoked or l.expires_at < now() then raise exception 'This invite link has expired. Ask for a new one.'; end if;
  insert into public.project_members (project_id, user_id, role, display_name)
  values (l.project_id, me, l.role, coalesce(public.member_name(), 'Member'))
  on conflict (project_id, user_id) do nothing;   -- already in: keep their current role
  return l.project_id;
end $$;

-- Owner changes someone's role (editor / viewer), or hands the project over (owner).
create or replace function public.set_member_role(p uuid, member uuid, new_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.project_role(p) is distinct from 'owner' then raise exception 'Only the owner can change roles'; end if;
  if new_role not in ('owner','editor','viewer') then raise exception 'Unknown role'; end if;
  if member = auth.uid() then raise exception 'Hand the project to someone else instead'; end if;
  if not exists (select 1 from public.project_members where project_id = p and user_id = member) then raise exception 'Not a member'; end if;
  perform set_config('authentic.role_change', 'on', true);
  if new_role = 'owner' then
    update public.project_members set role = 'editor' where project_id = p and user_id = auth.uid();
    update public.projects set owner_id = member where id = p;
  end if;
  update public.project_members set role = new_role where project_id = p and user_id = member;
  perform set_config('authentic.role_change', 'off', true);
end $$;

-- Owner removes someone, or anyone leaves (the owner must hand the project over first).
create or replace function public.remove_member(p uuid, member uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r text := public.project_role(p);
begin
  if member <> auth.uid() and r is distinct from 'owner' then raise exception 'Only the owner can remove people'; end if;
  if member = auth.uid() and r = 'owner' then raise exception 'Hand the project to someone else before leaving, or delete it'; end if;
  delete from public.project_members where project_id = p and user_id = member;
  -- Their chats stay theirs, just no longer inside the project.
  update public.conversations set project_id = null where project_id = p and user_id = member;
end $$;

revoke all on function public.join_project(text), public.set_member_role(uuid, uuid, text), public.remove_member(uuid, uuid) from public, anon;
grant execute on function public.join_project(text), public.set_member_role(uuid, uuid, text), public.remove_member(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Chats inside projects. Your chats stay yours; in a project, teammates can read them.
-- ---------------------------------------------------------------------------------------------
alter table public.conversations add column if not exists project_id uuid references public.projects(id) on delete set null;
create index if not exists conversations_project_updated on public.conversations (project_id, updated_at desc) where project_id is not null;

drop policy if exists "project chats: teammates read" on public.conversations;
create policy "project chats: teammates read" on public.conversations for select
  using (project_id is not null and public.is_project_member(project_id));
-- You can only put a chat in a project you can edit (viewers can read but not add chats).
drop policy if exists "chats only in editable projects (insert)" on public.conversations;
create policy "chats only in editable projects (insert)" on public.conversations as restrictive for insert
  with check (project_id is null or public.can_edit_project(project_id));
drop policy if exists "chats only in editable projects (update)" on public.conversations;
create policy "chats only in editable projects (update)" on public.conversations as restrictive for update
  with check (project_id is null or public.can_edit_project(project_id));

drop policy if exists "project chats: teammates read messages" on public.messages;
create policy "project chats: teammates read messages" on public.messages for select
  using (exists (select 1 from public.conversations c
                 where c.id = conversation_id and c.project_id is not null and public.is_project_member(c.project_id)));

-- ---------------------------------------------------------------------------------------------
-- Team chat: people + Authentic, live.
-- ---------------------------------------------------------------------------------------------
create table if not exists public.team_messages (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  user_id     uuid references auth.users(id) on delete set null,          -- null = Authentic
  author      text not null default 'person' check (author in ('person','authentic')),
  author_name text not null default 'Member' check (length(author_name) between 1 and 60),
  content     text not null check (length(btrim(content)) between 1 and 8000),
  reply_to    uuid references public.team_messages(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists team_messages_project_created on public.team_messages (project_id, created_at desc);

-- Blocking someone hides their team messages from you everywhere (App Store Guideline 1.2).
create table if not exists public.blocks (
  blocker    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  blocked    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
alter table public.blocks enable row level security;
drop policy if exists "blocks: own" on public.blocks;
create policy "blocks: own" on public.blocks for all
  using (blocker = (select auth.uid())) with check (blocker = (select auth.uid()));

alter table public.team_messages enable row level security;
drop policy if exists "team chat: members read" on public.team_messages;
create policy "team chat: members read" on public.team_messages for select
  using (public.is_project_member(project_id)
         and (user_id is null or not exists (select 1 from public.blocks b where b.blocker = (select auth.uid()) and b.blocked = team_messages.user_id)));
-- People post as themselves only. Authentic's replies are written by the server.
drop policy if exists "team chat: members post" on public.team_messages;
create policy "team chat: members post" on public.team_messages for insert
  with check (public.is_project_member(project_id) and user_id = (select auth.uid()) and author = 'person');
drop policy if exists "team chat: delete own or owner" on public.team_messages;
create policy "team chat: delete own or owner" on public.team_messages for delete
  using (user_id = (select auth.uid()) or public.project_role(project_id) = 'owner');

-- Fill in the poster's project display name so nobody can post under someone else's name.
create or replace function public.team_messages_name()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.author = 'person' then
    select display_name into new.author_name from public.project_members where project_id = new.project_id and user_id = new.user_id;
    new.author_name := coalesce(new.author_name, 'Member');
  end if;
  return new;
end $$;
drop trigger if exists team_messages_name on public.team_messages;
create trigger team_messages_name before insert on public.team_messages
  for each row execute function public.team_messages_name();

-- Live updates for the team chat.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'team_messages') then
    alter publication supabase_realtime add table public.team_messages;
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Reports now also cover teammates' messages.
-- ---------------------------------------------------------------------------------------------
alter table public.reports add column if not exists kind text not null default 'answer';
alter table public.reports add column if not exists ref_id uuid;
alter table public.reports add column if not exists reported_user uuid references auth.users(id) on delete set null;
alter table public.reports add column if not exists project_id uuid references public.projects(id) on delete set null;
