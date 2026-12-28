-- Per-person switches. One row per email in user_flag_invites; the app asks my_flags() for the signed-in
-- person's own switches. Rows are added by hand in the SQL editor (never in code), so no emails live in the repo.
-- Example: insert into public.user_flag_invites (email, flags) values ('someone@example.com', '{"tester": true, "neon": true}');
create table if not exists public.user_flag_invites (
  email text primary key,
  flags jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.user_flag_invites enable row level security; -- no policies: the app can't read or change it directly
revoke all on public.user_flag_invites from anon, authenticated;

create or replace function public.my_flags() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((select flags from public.user_flag_invites where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))), '{}'::jsonb);
$$;
grant execute on function public.my_flags() to authenticated;
