-- Founder-only quick build notes (the little side chat on every screen).
-- Only the account listed in founder_account can add or read notes; checked here in the database, not just in the app.
create table if not exists public.founder_account (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.founder_account enable row level security; -- no policies: the app can't read or change it directly
revoke all on public.founder_account from anon, authenticated;
insert into public.founder_account (user_id) values ('8864ae60-99b8-47a3-b42a-8f65f07238a6') on conflict do nothing;

create or replace function public.is_founder() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.founder_account where user_id = auth.uid());
$$;

-- Add a note: goes onto the build list (and the insert trigger starts the builder right away).
create or replace function public.founder_note_add(note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare rid uuid; t text := left(trim(coalesce(note, '')), 2000);
begin
  if not public.is_founder() then raise exception 'not allowed'; end if;
  if t = '' then raise exception 'empty note'; end if;
  insert into public.app_requests (user_id, request, source_message)
    values (auth.uid(), t, 'founder-note: ' || left(t, 200)) returning id into rid;
  return rid;
end $$;

-- Recent notes with their real status.
create or replace function public.founder_notes()
returns table (id uuid, request text, status text, summary text, preview_url text, pr_url text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_founder() then raise exception 'not allowed'; end if;
  return query select r.id, r.request, r.status, r.summary, r.preview_url, r.pr_url, r.created_at
    from public.app_requests r where r.user_id = auth.uid() and r.source_message like 'founder-note:%'
    order by r.created_at desc limit 30;
end $$;

revoke all on function public.is_founder(), public.founder_note_add(text), public.founder_notes() from public, anon;
grant execute on function public.is_founder(), public.founder_note_add(text), public.founder_notes() to authenticated;
