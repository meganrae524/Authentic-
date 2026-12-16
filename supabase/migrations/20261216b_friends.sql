-- Friends: add each other with a share code, then see a Co-Star-style compatibility read.
-- friend_profiles: your name, your sign (optional) and your share code. friendships: requests and accepted friends.
-- You can only see the name, sign and code of people you are friends with (through the functions below).
create table if not exists public.friend_profiles (
  user_id       uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  code          text not null unique check (code ~ '^[A-Z0-9]{8}$'),
  display_name  text not null check (char_length(display_name) between 1 and 40),
  sign          text check (sign in ('aries','taurus','gemini','cancer','leo','virgo','libra','scorpio','sagittarius','capricorn','aquarius','pisces')),
  updated_at    timestamptz not null default now()
);
alter table public.friend_profiles enable row level security;
drop policy if exists "own friend profile" on public.friend_profiles;
create policy "own friend profile" on public.friend_profiles for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table if not exists public.friendships (
  id          uuid primary key default gen_random_uuid(),
  requester   uuid not null references auth.users(id) on delete cascade,
  addressee   uuid not null references auth.users(id) on delete cascade,
  status      text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at  timestamptz not null default now(),
  check (requester <> addressee)
);
create unique index if not exists friendships_pair_idx on public.friendships (least(requester, addressee), greatest(requester, addressee));
alter table public.friendships enable row level security;
drop policy if exists "see own friendships" on public.friendships;
create policy "see own friendships" on public.friendships for select to authenticated
  using ((select auth.uid()) in (requester, addressee));
drop policy if exists "remove own friendships" on public.friendships;
create policy "remove own friendships" on public.friendships for delete to authenticated
  using ((select auth.uid()) in (requester, addressee));

-- Send a request using someone's share code.
create or replace function public.friend_request(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid;
begin
  if me is null then raise exception 'sign in'; end if;
  select user_id into them from friend_profiles where code = upper(trim(p_code));
  if them is null then return 'not_found'; end if;
  if them = me then return 'self'; end if;
  -- they already asked me: accept
  update friendships set status = 'accepted' where requester = them and addressee = me and status = 'pending';
  if found then return 'accepted'; end if;
  insert into friendships (requester, addressee) values (me, them) on conflict do nothing;
  return 'sent';
end $$;

create or replace function public.friend_accept(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update friendships set status = 'accepted' where id = p_id and addressee = auth.uid() and status = 'pending';
$$;

-- Friends and requests with the other person's name and sign.
create or replace function public.friend_list() returns table (id uuid, status text, incoming boolean, display_name text, sign text)
language sql security definer set search_path = public as $$
  select f.id, f.status, (f.addressee = auth.uid()),
         coalesce(p.display_name, 'A friend'),
         case when f.status = 'accepted' then p.sign end
  from friendships f
  left join friend_profiles p on p.user_id = case when f.requester = auth.uid() then f.addressee else f.requester end
  where auth.uid() in (f.requester, f.addressee)
  order by f.created_at desc;
$$;
revoke all on function public.friend_request(text), public.friend_accept(uuid), public.friend_list() from public, anon;
grant execute on function public.friend_request(text), public.friend_accept(uuid), public.friend_list() to authenticated;
