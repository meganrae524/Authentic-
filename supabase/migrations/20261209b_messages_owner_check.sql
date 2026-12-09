-- Messages can only be added to (or moved into) a conversation the person owns.
-- Restrictive policies are ANDed with the "own messages" policy.
create policy "messages only in own conversation (insert)" on public.messages as restrictive for insert
  with check (exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = (select auth.uid())));
create policy "messages only in own conversation (update)" on public.messages as restrictive for update
  with check (exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = (select auth.uid())));
