-- Spaces on chats: each chat can belong to one Space (Mind, Work, Money…), so the chat list can be
-- filtered the same way Chat and Today already are. Additive and nullable: older app versions
-- ignore it, and a chat with no Space shows under Everything.
alter table public.conversations add column if not exists space text
  check (space is null or space in ('mind','reflect','relationships','work','health','money','growth','personal'));
create index if not exists conversations_user_space_updated
  on public.conversations (user_id, space, updated_at desc);
