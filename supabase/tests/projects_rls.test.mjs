import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
const db = new PGlite();
const repo = '/home/claude/authentic-/supabase/migrations/';
const A='aaaaaaaa-0000-0000-0000-000000000001', B='bbbbbbbb-0000-0000-0000-000000000002', C='cccccccc-0000-0000-0000-000000000003';
await db.exec(`
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;
insert into auth.users values ('${A}','{"name":"Megan"}'),('${B}','{"name":"Jordan"}'),('${C}','{}');
create schema storage; create table storage.buckets(id text primary key, name text, public bool, file_size_limit bigint);
create table storage.objects(name text, bucket_id text); alter table storage.objects enable row level security;
create function storage.foldername(t text) returns text[] language sql as $$ select string_to_array(t,'/') $$;
create table public.reports (id uuid primary key default gen_random_uuid(), user_id uuid default auth.uid(), content text not null, reason text not null, note text, created_at timestamptz default now());
alter table public.reports enable row level security;
create policy "own reports" on public.reports for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
`);
for (const f of ['20261209_chats_files.sql','20261209b_messages_owner_check.sql','20261211_projects_teams.sql']) await db.exec(fs.readFileSync(repo+f,'utf8'));
await db.exec(`grant usage on schema public to authenticated; grant all on all tables in schema public to authenticated; grant usage on schema auth to authenticated;`);

let pass=0, fail=0;
async function as(uid, sql, params=[]) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub','${uid}', false); set role authenticated;`);
  try { return await db.query(sql, params); } finally { await db.exec('reset role'); }
}
async function expect(name, fn, check) {
  try { const r = await fn(); const ok = check(r, null); ok ? pass++ : fail++; console.log(ok?'PASS':'FAIL', name, ok?'':JSON.stringify(r?.rows ?? r)); }
  catch (e) { const ok = check(null, e); ok ? pass++ : fail++; console.log(ok?'PASS':'FAIL', name, ok?'':e.message); }
}
const rows = (r) => r?.rows ?? [];
const denied = (r, e) => !!e;

// A creates project, becomes owner
const p = rows(await as(A, `insert into projects(name, instructions) values ('Launch','Be concise') returning id`))[0].id;
await expect('owner auto-added as member', () => as(A, `select role, display_name from project_members where project_id=$1`, [p]), (r)=>rows(r)[0]?.role==='owner' && rows(r)[0]?.display_name==='Megan');
await expect('B cannot see project yet', () => as(B, `select * from projects where id=$1`, [p]), (r)=>rows(r).length===0);
await expect('B cannot add himself directly', () => as(B, `insert into project_members(project_id,user_id,role) values ($1,$2,'owner')`, [p,B]), denied);
await expect('B cannot create a link for A\'s project', () => as(B, `insert into project_links(project_id,role) values ($1,'editor')`, [p]), denied);
await expect('B cannot read link tokens', () => as(B, `select * from project_links`), (r)=>rows(r).length===0);

// A chat in the project
const conv = rows(await as(A, `insert into conversations(title, project_id) values ('Plan',$1) returning id`, [p]))[0].id;
await as(A, `insert into messages(conversation_id, role, content) values ($1,'user','secret plan')`, [conv]);
await expect('B cannot read A\'s project chat before joining', () => as(B, `select * from messages where conversation_id=$1`, [conv]), (r)=>rows(r).length===0);
await expect('B cannot put own chat into A\'s project', () => as(B, `insert into conversations(title, project_id) values ('x',$1)`, [p]), denied);

// A makes a viewer link and an editor link
const vtok = rows(await as(A, `insert into project_links(project_id, role) values ($1,'viewer') returning token`, [p]))[0].token;
const etok = rows(await as(A, `insert into project_links(project_id, role) values ($1,'editor') returning token`, [p]))[0].token;
await expect('token is long + random', async()=>({rows:[{l:etok.length}]}), (r)=>rows(r)[0].l>=60);
await expect('B joins via viewer link', () => as(B, `select join_project($1) as id`, [vtok]), (r)=>rows(r)[0]?.id===p);
await expect('B now sees project + chat', () => as(B, `select content from messages where conversation_id=$1`, [conv]), (r)=>rows(r)[0]?.content==='secret plan');
await expect('viewer B cannot edit project', () => as(B, `update projects set instructions='hacked' where id=$1 returning id`, [p]), (r,e)=>!!e || rows(r).length===0);
await expect('viewer B cannot add chat to project', () => as(B, `insert into conversations(title, project_id) values ('x',$1)`, [p]), denied);
await expect('viewer B cannot write into A\'s chat', () => as(B, `insert into messages(conversation_id, role, content) values ($1,'user','x')`, [conv]), denied);
await expect('viewer B cannot promote self', () => as(B, `update project_members set role='owner' where project_id=$1 and user_id=$2`, [p,B]), denied);
await expect('B rejoining with editor link keeps viewer role', async () => { await as(B, `select join_project($1)`, [etok]); return as(B, `select role from project_members where project_id=$1 and user_id=$2`, [p,B]); }, (r)=>rows(r)[0]?.role==='viewer');
await expect('B cannot change roles', () => as(B, `select set_member_role($1,$2,'owner')`, [p,B]), denied);
await expect('A promotes B to editor', async () => { await as(A, `select set_member_role($1,$2,'editor')`, [p,B]); return as(B, `select role from project_members where project_id=$1 and user_id=$2`, [p,B]); }, (r)=>rows(r)[0]?.role==='editor');
await expect('editor B can add a chat', () => as(B, `insert into conversations(title, project_id) values ('B chat',$1) returning id`, [p]), (r)=>rows(r).length===1);
await expect('editor B can edit instructions', () => as(B, `update projects set instructions='Short answers' where id=$1 returning id`, [p]), (r)=>rows(r).length===1);
await expect('editor B cannot steal ownership', () => as(B, `update projects set owner_id=$2 where id=$1`, [p,B]), denied);
await expect('editor B cannot delete project', () => as(B, `delete from projects where id=$1 returning id`, [p]), (r,e)=>!!e || rows(r).length===0);
await expect('editor B cannot edit A\'s chat title', () => as(B, `update conversations set title='x' where id=$1 returning id`, [conv]), (r,e)=>!!e || rows(r).length===0);
await expect('B cannot remove A', () => as(B, `select remove_member($1,$2)`, [p,A]), denied);

// Team chat
await expect('B posts in team chat', () => as(B, `insert into team_messages(project_id,user_id,content) values ($1,$2,'hey team') returning author_name`, [p,B]), (r)=>rows(r)[0]?.author_name==='Jordan');
await expect('B cannot post as A', () => as(B, `insert into team_messages(project_id,user_id,content) values ($1,$2,'fake')`, [p,A]), denied);
await expect('B cannot post as Authentic', () => as(B, `insert into team_messages(project_id,user_id,author,author_name,content) values ($1,$2,'authentic','Authentic','fake')`, [p,B]), denied);
await expect('B cannot spoof display name', () => as(B, `insert into team_messages(project_id,user_id,author_name,content) values ($1,$2,'Megan','x') returning author_name`, [p,B]), (r)=>rows(r)[0]?.author_name==='Jordan');
await expect('C (outsider) cannot read team chat', () => as(C, `select * from team_messages`), (r)=>rows(r).length===0);
await expect('C cannot post into team chat', () => as(C, `insert into team_messages(project_id,user_id,content) values ($1,$2,'spam')`, [p,C]), denied);
await expect('A sees team messages', () => as(A, `select count(*)::int n from team_messages where project_id=$1`, [p]), (r)=>rows(r)[0].n===2);
await as(A, `insert into blocks(blocked) values ($1)`, [B]);
await expect('A blocks B: B\'s messages hidden for A', () => as(A, `select count(*)::int n from team_messages where project_id=$1 and user_id=$2`, [p,B]), (r)=>rows(r)[0].n===0);
await expect('A can report B\'s message', () => as(A, `insert into reports(content,reason,kind,reported_user,project_id) values ('hey team','offensive','team_message',$1,$2) returning id`, [B,p]), (r)=>rows(r).length===1);
await expect('B cannot delete A\'s team message', async () => { const id = rows(await as(A, `insert into team_messages(project_id,user_id,content) values ($1,$2,'mine') returning id`, [p,A]))[0].id; return as(B, `delete from team_messages where id=$1 returning id`, [id]); }, (r,e)=>!!e || rows(r).length===0);

// Leaving / removing
await expect('owner cannot leave without handing over', () => as(A, `select remove_member($1,$2)`, [p,A]), denied);
await expect('A removes B; B loses access', async () => { await as(A, `select remove_member($1,$2)`, [p,B]); return as(B, `select * from projects where id=$1`, [p]); }, (r)=>rows(r).length===0);
await expect('B\'s own chat stays B\'s, out of the project', () => as(B, `select project_id from conversations where title='B chat'`), (r)=>rows(r).length===1 && rows(r)[0].project_id===null);
await expect('expired link refused', async () => { await db.query(`update project_links set expires_at=now()-interval '1 day' where token=$1`, [etok]); return as(C, `select join_project($1)`, [etok]); }, denied);
await expect('revoked link refused', async () => { await db.query(`update project_links set revoked=true where token=$1`, [vtok]); return as(C, `select join_project($1)`, [vtok]); }, denied);
await expect('A hands ownership to C', async () => {
  const t = rows(await as(A, `insert into project_links(project_id, role) values ($1,'editor') returning token`, [p]))[0].token;
  await as(C, `select join_project($1)`, [t]);
  await as(A, `select set_member_role($1,$2,'owner')`, [p,C]);
  return as(C, `select (select owner_id from projects where id=$1) o, (select role from project_members where project_id=$1 and user_id=$2) r, (select role from project_members where project_id=$1 and user_id=$3) ar`, [p,C,A]); },
  (r)=>rows(r)[0]?.o===C && rows(r)[0]?.r==='owner' && rows(r)[0]?.ar==='editor');
await expect('C shown as Member (no email leak)', () => as(C, `select display_name from project_members where project_id=$1 and user_id=$2`, [p,C]), (r)=>rows(r)[0]?.display_name==='Member');
await expect('1.0.1 path still works: plain private chat', () => as(C, `insert into conversations(title) values ('private') returning id`), (r)=>rows(r).length===1);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
