-- One-time invite links. A code (never stored, only its hash) gives the account that redeems it a set of switches.
-- Create one in the SQL editor: insert into public.user_invite_codes (code_hash, flags)
--   values (encode(extensions.digest('THE-CODE','sha256'),'hex'), '{"tester": true, "neon": true}');
create table if not exists public.user_invite_codes (
  code_hash text primary key,
  flags jsonb not null default '{}'::jsonb,
  used_by uuid references auth.users(id) on delete set null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.user_flags (
  user_id uuid primary key references auth.users(id) on delete cascade,
  flags jsonb not null default '{}'::jsonb
);
alter table public.user_invite_codes enable row level security;
alter table public.user_flags enable row level security;
revoke all on public.user_invite_codes, public.user_flags from anon, authenticated;

create or replace function public.my_flags() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((select flags from public.user_flag_invites where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))), '{}'::jsonb)
      || coalesce((select flags from public.user_flags where user_id = auth.uid()), '{}'::jsonb);
$$;

create or replace function public.redeem_invite(code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare f jsonb;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  update public.user_invite_codes set used_by = auth.uid(), used_at = now()
   where code_hash = encode(extensions.digest(trim(code), 'sha256'), 'hex') and used_at is null
   returning flags into f;
  if f is null then raise exception 'That invite code is not valid or was already used.'; end if;
  insert into public.user_flags (user_id, flags) values (auth.uid(), f)
    on conflict (user_id) do update set flags = public.user_flags.flags || excluded.flags;
  return f;
end $$;
grant execute on function public.redeem_invite(text) to authenticated;
