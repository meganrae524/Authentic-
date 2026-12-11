-- Authentic Workspace: your own Slack/Teams-style space inside Authentic.
-- Workspaces with members, channels, messages and thread replies, live via Realtime.
-- Join by invite code. Row-level security: you only see workspaces you belong to.

create table if not exists public.ws_workspaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  owner_id    uuid not null references auth.users(id) on delete cascade,
  invite_code text not null unique default substr(md5(random()::text || clock_timestamp()::text), 1, 8),
  created_at  timestamptz not null default now()
);
create table if not exists public.ws_members (
  workspace_id uuid not null references public.ws_workspaces(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  role         text not null default 'member' check (role in ('owner', 'member')),
  display_name text not null default 'Member',
  joined_at    timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create table if not exists public.ws_channels (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.ws_workspaces(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 40),
  topic        text,
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (workspace_id, name)
);
create table if not exists public.ws_messages (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.ws_workspaces(id) on delete cascade,
  channel_id   uuid not null references public.ws_channels(id) on delete cascade,
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name  text not null default 'Member',
  body         text not null check (char_length(body) between 1 and 4000),
  parent_id    uuid references public.ws_messages(id) on delete cascade,  -- set = a thread reply
  created_at   timestamptz not null default now()
);
create index if not exists ws_messages_channel_idx on public.ws_messages (channel_id, created_at);
create index if not exists ws_messages_parent_idx on public.ws_messages (parent_id);

-- Membership check used by the policies (security definer so the policies don't recurse).
create or replace function public.ws_is_member(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.ws_members where workspace_id = ws and user_id = auth.uid());
$$;

alter table public.ws_workspaces enable row level security;
alter table public.ws_members enable row level security;
alter table public.ws_channels enable row level security;
alter table public.ws_messages enable row level security;

create policy ws_workspaces_read on public.ws_workspaces for select using (public.ws_is_member(id));
create policy ws_members_read on public.ws_members for select using (public.ws_is_member(workspace_id));
create policy ws_members_rename on public.ws_members for update using (user_id = auth.uid()) with check (user_id = auth.uid() and role = (select m.role from public.ws_members m where m.workspace_id = ws_members.workspace_id and m.user_id = auth.uid()));
create policy ws_members_leave on public.ws_members for delete using (user_id = auth.uid() and role <> 'owner');
create policy ws_channels_read on public.ws_channels for select using (public.ws_is_member(workspace_id));
create policy ws_channels_add on public.ws_channels for insert with check (public.ws_is_member(workspace_id) and created_by = auth.uid());
create policy ws_messages_read on public.ws_messages for select using (public.ws_is_member(workspace_id));
create policy ws_messages_send on public.ws_messages for insert with check (user_id = auth.uid() and public.ws_is_member(workspace_id));
create policy ws_messages_delete on public.ws_messages for delete using (user_id = auth.uid());

-- Create a workspace (you become owner, with a #general channel).
create or replace function public.ws_create(p_name text, p_display text) returns uuid
language plpgsql security definer set search_path = public as $$
declare ws uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  insert into ws_workspaces (name, owner_id) values (left(trim(p_name), 60), auth.uid()) returning id into ws;
  insert into ws_members (workspace_id, user_id, role, display_name) values (ws, auth.uid(), 'owner', coalesce(nullif(left(trim(p_display), 40), ''), 'Owner'));
  insert into ws_channels (workspace_id, name, topic, created_by) values (ws, 'general', 'Everything and everyone', auth.uid());
  return ws;
end $$;

-- Join with an invite code.
create or replace function public.ws_join(p_code text, p_display text) returns uuid
language plpgsql security definer set search_path = public as $$
declare ws uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  select id into ws from ws_workspaces where invite_code = lower(trim(p_code));
  if ws is null then raise exception 'That invite code is not valid.'; end if;
  insert into ws_members (workspace_id, user_id, display_name) values (ws, auth.uid(), coalesce(nullif(left(trim(p_display), 40), ''), 'Member'))
  on conflict do nothing;
  return ws;
end $$;

revoke all on function public.ws_create(text, text), public.ws_join(text, text) from public, anon;
grant execute on function public.ws_create(text, text), public.ws_join(text, text) to authenticated;

-- Live updates.
alter publication supabase_realtime add table public.ws_messages;
