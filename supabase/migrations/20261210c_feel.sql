-- Authentic's emotional layer.
-- mood_log: one label per message (calm / stressed / excited / low + strength 1-3). Never the text.
-- reply_feedback: "Did that land?" answers, used to pick the tone that works for each mood.
-- Each person can only see, add and delete their own rows.

create table if not exists public.mood_log (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  mood        text not null check (mood in ('calm', 'stressed', 'excited', 'low')),
  strength    smallint not null default 1 check (strength between 1 and 3),
  created_at  timestamptz not null default now()
);
create index if not exists mood_log_user_time_idx on public.mood_log (user_id, created_at desc);
alter table public.mood_log enable row level security;

drop policy if exists "own mood read" on public.mood_log;
create policy "own mood read" on public.mood_log for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "own mood add" on public.mood_log;
create policy "own mood add" on public.mood_log for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "own mood delete" on public.mood_log;
create policy "own mood delete" on public.mood_log for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.reply_feedback (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  mood        text not null check (mood in ('calm', 'stressed', 'excited', 'low')),
  style       text not null check (style in ('a', 'b')),
  landed      boolean not null,
  reason      text check (reason in ('too_soft', 'too_blunt', 'too_long', 'missed_point')),
  created_at  timestamptz not null default now()
);
create index if not exists reply_feedback_user_time_idx on public.reply_feedback (user_id, created_at desc);
alter table public.reply_feedback enable row level security;

drop policy if exists "own feedback read" on public.reply_feedback;
create policy "own feedback read" on public.reply_feedback for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "own feedback add" on public.reply_feedback;
create policy "own feedback add" on public.reply_feedback for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "own feedback delete" on public.reply_feedback;
create policy "own feedback delete" on public.reply_feedback for delete to authenticated using ((select auth.uid()) = user_id);
