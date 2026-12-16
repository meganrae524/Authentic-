-- Authentic Workforce, round 2: reactions, message editing, pinned messages, saved items, private DMs,
-- channel descriptions and archiving, and member status. Safe to run twice.

alter table public.ws_messages add column if not exists edited_at timestamptz;
alter table public.ws_channels add column if not exists description text;
alter table public.ws_channels add column if not exists archived boolean not null default false;
alter table public.ws_channels add column if not exists dm_a uuid references auth.users(id) on delete cascade;
alter table public.ws_channels add column if not exists dm_b uuid references auth.users(id) on delete cascade;
alter table public.ws_members add column if not exists status_emoji text check (char_length(status_emoji) <= 16);
alter table public.ws_members add column if not exists status_text text check (char_length(status_text) <= 80);

-- Can this person see this channel? Members see normal channels; only the two people see a DM.
create or replace function public.ws_can_see(ch uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.ws_channels c
    where c.id = ch and public.ws_is_member(c.workspace_id) and (c.dm_a is null or auth.uid() in (c.dm_a, c.dm_b))
  );
$$;

drop policy if exists ws_channels_read on public.ws_channels;
create policy ws_channels_read on public.ws_channels for select
  using (public.ws_is_member(workspace_id) and (dm_a is null or auth.uid() in (dm_a, dm_b)));
drop policy if exists ws_channels_add on public.ws_channels;
create policy ws_channels_add on public.ws_channels for insert
  with check (public.ws_is_member(workspace_id) and created_by = auth.uid() and dm_a is null and dm_b is null);
drop policy if exists ws_channels_edit on public.ws_channels;
create policy ws_channels_edit on public.ws_channels for update
  using (public.ws_is_member(workspace_id) and dm_a is null) with check (public.ws_is_member(workspace_id) and dm_a is null and dm_b is null);

drop policy if exists ws_messages_read on public.ws_messages;
create policy ws_messages_read on public.ws_messages for select using (public.ws_can_see(channel_id));
drop policy if exists ws_messages_send on public.ws_messages;
create policy ws_messages_send on public.ws_messages for insert
  with check (user_id = auth.uid() and public.ws_can_see(channel_id) and public.ws_is_member(workspace_id));
drop policy if exists ws_messages_edit on public.ws_messages;
create policy ws_messages_edit on public.ws_messages for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Editing only changes the text, and stamps "edited".
create or replace function public.ws_messages_edit_guard() returns trigger language plpgsql as $$
begin
  new.workspace_id := old.workspace_id; new.channel_id := old.channel_id; new.user_id := old.user_id;
  new.parent_id := old.parent_id; new.created_at := old.created_at; new.author_name := old.author_name;
  if new.body is distinct from old.body then new.edited_at := now(); end if;
  return new;
end $$;
drop trigger if exists ws_messages_edit_guard on public.ws_messages;
create trigger ws_messages_edit_guard before update on public.ws_messages for each row execute function public.ws_messages_edit_guard();

create table if not exists public.ws_reactions (
  message_id   uuid not null references public.ws_messages(id) on delete cascade,
  workspace_id uuid not null references public.ws_workspaces(id) on delete cascade,
  channel_id   uuid not null references public.ws_channels(id) on delete cascade,
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  emoji        text not null check (char_length(emoji) between 1 and 16),
  created_at   timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);
create index if not exists ws_reactions_channel_idx on public.ws_reactions (channel_id);
alter table public.ws_reactions enable row level security;
drop policy if exists ws_reactions_read on public.ws_reactions;
create policy ws_reactions_read on public.ws_reactions for select using (public.ws_can_see(channel_id));
drop policy if exists ws_reactions_add on public.ws_reactions;
create policy ws_reactions_add on public.ws_reactions for insert with check (user_id = auth.uid() and public.ws_can_see(channel_id));
drop policy if exists ws_reactions_remove on public.ws_reactions;
create policy ws_reactions_remove on public.ws_reactions for delete using (user_id = auth.uid());

create table if not exists public.ws_pins (
  message_id   uuid primary key references public.ws_messages(id) on delete cascade,
  workspace_id uuid not null references public.ws_workspaces(id) on delete cascade,
  channel_id   uuid not null references public.ws_channels(id) on delete cascade,
  pinned_by    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at   timestamptz not null default now()
);
create index if not exists ws_pins_channel_idx on public.ws_pins (channel_id);
alter table public.ws_pins enable row level security;
drop policy if exists ws_pins_read on public.ws_pins;
create policy ws_pins_read on public.ws_pins for select using (public.ws_can_see(channel_id));
drop policy if exists ws_pins_add on public.ws_pins;
create policy ws_pins_add on public.ws_pins for insert with check (pinned_by = auth.uid() and public.ws_can_see(channel_id));
drop policy if exists ws_pins_remove on public.ws_pins;
create policy ws_pins_remove on public.ws_pins for delete using (public.ws_can_see(channel_id));

-- Saved items are private to you.
create table if not exists public.ws_saved (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  message_id uuid not null references public.ws_messages(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id)
);
alter table public.ws_saved enable row level security;
drop policy if exists ws_saved_own on public.ws_saved;
create policy ws_saved_own on public.ws_saved for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Open (or find) a private DM with another member.
create or replace function public.ws_open_dm(p_ws uuid, p_other uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare a uuid; b uuid; cid uuid;
begin
  if auth.uid() is null or not public.ws_is_member(p_ws) then raise exception 'Not a member.'; end if;
  if not exists (select 1 from ws_members where workspace_id = p_ws and user_id = p_other) then raise exception 'They are not in this workforce.'; end if;
  a := least(auth.uid(), p_other); b := greatest(auth.uid(), p_other);
  select id into cid from ws_channels where workspace_id = p_ws and dm_a = a and dm_b = b;
  if cid is null then
    insert into ws_channels (workspace_id, name, topic, created_by, dm_a, dm_b)
    values (p_ws, 'dm-' || substr(a::text, 1, 8) || '-' || substr(b::text, 1, 8), 'Direct messages', auth.uid(), a, b) returning id into cid;
  end if;
  return cid;
end $$;
revoke all on function public.ws_open_dm(uuid, uuid) from public, anon;
grant execute on function public.ws_open_dm(uuid, uuid) to authenticated;

do $$ begin
  begin alter publication supabase_realtime add table public.ws_reactions; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.ws_pins; exception when duplicate_object then null; end;
end $$;
