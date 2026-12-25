-- Start the builder the moment a request lands on the build list.
-- Needs the vault secret GITHUB_DISPATCH_TOKEN (fine-grained GitHub token, this repo only, Contents: read & write).
-- Without it this does nothing and the 5-minute schedule picks the request up instead.
create extension if not exists pg_net with schema extensions;

create or replace function private.kick_builder() returns trigger
language plpgsql security definer set search_path = '' as $$
declare tok text;
begin
  select value into tok from private.app_secrets where name = 'GITHUB_DISPATCH_TOKEN';
  if tok is not null and tok <> '' then
    perform net.http_post(
      url := 'https://api.github.com/repos/meganrae524/authentic-/dispatches',
      headers := jsonb_build_object('Authorization', 'Bearer ' || tok, 'Accept', 'application/vnd.github+json', 'User-Agent', 'authentic-builder', 'X-GitHub-Api-Version', '2022-11-28'),
      body := '{"event_type":"build-request"}'::jsonb);
  end if;
  return new;
exception when others then
  return new; -- never block adding to the build list
end $$;

drop trigger if exists app_requests_kick_builder on public.app_requests;
create trigger app_requests_kick_builder after insert on public.app_requests
  for each row execute function private.kick_builder();
