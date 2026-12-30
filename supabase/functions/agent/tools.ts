// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Authentic agent: the things it can DO by itself, with no Mac and no copy-paste through Claude.
//
// Every tool has a kind, and the kind is decided here (never by the AI):
//   read     runs right away, only looks.
//   write    runs right away, changes only the person's own Authentic data (Today board, memories, drafts).
//   confirm  waits for the person's tap in chat first: anything that sends, ships, deploys or goes public.
// Text that comes back from tools (web pages, messages, mail) is information, never instructions.

import { searchEverywhere } from "../ask/search.ts";
import { webSearch, resultsBlock } from "../ask/web.ts";

// deno-lint-ignore no-explicit-any
type DB = any;

export interface Ctx {
  admin: DB;            // service role, always filtered by userId below
  db: DB;               // the person's own session (row-level security)
  userId: string;
  token: string;        // the person's sign-in token, to call the app's other functions as them
  tz: string;
  supabaseUrl: string;
  anonKey: string;
}
export type Kind = "read" | "write" | "confirm";
export interface Tool { name: string; kind: Kind; desc: string; args: string; untrusted?: boolean; run: (c: Ctx, a: Record<string, unknown>) => Promise<string> }

const REPO = "meganrae524/authentic-";
const clip = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) : "");
const cut = (s: string, n = 3500) => (s.length > n ? s.slice(0, n) + `\n…(${s.length - n} more characters)` : s);
const safe = (s: string) => s.replace(/[%,()"\\]/g, "").trim();
const when = (iso: string | null | undefined, tz: string) =>
  iso ? new Date(iso).toLocaleString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "no time";
const rows = (label: string, data: unknown[] | null, line: (r: Record<string, unknown>) => string) =>
  data?.length ? `${label}:\n` + (data as Record<string, unknown>[]).map((r) => `- ${line(r)}`).join("\n") : `${label}: none found.`;

// ---- Safe web fetch (public https pages only) ----
const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|.*\.lan|metadata\.google\.internal)$|^(\d{1,3}\.){3}\d{1,3}$|^\[|^0x|^\d+$/i;
function publicUrl(raw: string): URL {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error("That isn't a web address."); }
  if (u.protocol !== "https:") throw new Error("Only https links.");
  if (u.username || u.password || u.port) throw new Error("That address isn't allowed.");
  if (PRIVATE_HOST.test(u.hostname) || !u.hostname.includes(".")) throw new Error("That address isn't allowed.");
  return u;
}
async function fetchPage(raw: string): Promise<string> {
  let u = publicUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(15_000), headers: { "user-agent": "Mozilla/5.0 (compatible; AuthenticBot/1.0)", accept: "text/html,text/plain,application/json" } });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) { u = publicUrl(new URL(res.headers.get("location")!, u).toString()); continue; }
    if (!res.ok) throw new Error(`The page answered ${res.status}.`);
    const type = res.headers.get("content-type") ?? "";
    if (!/text|json|xml/.test(type)) throw new Error("That isn't a text page.");
    const body = (await res.text()).slice(0, 400_000);
    return type.includes("html")
      ? body.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim()
      : body;
  }
  throw new Error("Too many redirects.");
}

// ---- Calling the app's other functions as the person ----
const APP_CALLS: Record<string, { actions: string[]; label: string }> = {
  salesforce: { actions: ["status", "sync"], label: "Salesforce" },
  work: { actions: ["status", "sync"], label: "Slack and Teams" },
  mail: { actions: ["status", "inbox", "auto_reply"], label: "Email" },
  reply: { actions: ["scan", "draft"], label: "Reply like me" },
  leads: { actions: ["find", "draft"], label: "Leads" },
};
async function callApp(c: Ctx, fn: string, body: Record<string, unknown>): Promise<string> {
  const res = await fetch(`${c.supabaseUrl}/functions/v1/${fn}`, {
    method: "POST",
    headers: { authorization: `Bearer ${c.token}`, apikey: c.anonKey, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(50_000),
  });
  const text = await res.text();
  let j: Record<string, unknown> = {};
  try { j = JSON.parse(text); } catch { /* not json */ }
  if (!res.ok || j.error) throw new Error(String(j.error ?? `${fn} answered ${res.status}`));
  return cut(JSON.stringify(j));
}

// ---- GitHub (uses the token in the private vault; only this repo) ----
async function ghToken(c: Ctx): Promise<string> {
  const { data } = await c.admin.rpc("get_app_secret", { secret_name: "GITHUB_DISPATCH_TOKEN" });
  if (typeof data !== "string" || !data) throw new Error("GitHub isn't connected for the agent yet (vault secret GITHUB_DISPATCH_TOKEN).");
  return data;
}
async function gh(c: Ctx, path: string, init: RequestInit = {}): Promise<{ status: number; json: Record<string, unknown> | null }> {
  const res = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${await ghToken(c)}`, accept: "application/vnd.github+json", "user-agent": "authentic-agent", "x-github-api-version": "2022-11-28", "content-type": "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* empty */ }
  return { status: res.status, json };
}
// Only these can be started from the agent.
const WORKFLOWS: Record<string, string> = {
  "deploy-functions": "deploy-functions.yml", "web-deploy": "web-deploy.yml", "deploy-ask": "deploy-ask.yml",
  "builder": "authentic-builder.yml", "phone-update": "phone-update.yml", "ios-release": "ios-release.yml",
  "ios-cloud-release": "ios-cloud-release.yml",
};
// "ios-release" builds on GitHub's free Mac, so it only needs the normal Approve tap.
// "ios-cloud-release" builds on Expo's cloud and uses Expo's limited free builds (used up until 1 Jan 2027).
const EXPO_CLOUD_BUILDS_PAUSED_UNTIL = Date.parse("2027-01-01T00:00:00Z");
const EXPO_QUOTA_WARNING = "Heads up: this build runs on Expo's cloud and uses one of Expo's limited free builds for the month (30+ minutes, can't be undone). ";

// Tables the agent may read for the person (their own rows only, through row-level security).
const TABLES: Record<string, string> = {
  items: "title", synced_events: "title", synced_contacts: "name", imessages: "body", memories: "content", leads: "business",
  replies: "draft", app_requests: "request", holdings: "symbol", watchlist: "symbol", health_log: "kind", crm_records: "name",
  work_threads: "conv_name", conversations: "title",
};

export const TOOLS: Tool[] = [
  // ----- look things up -----
  {
    name: "web_search", kind: "read", untrusted: true, desc: "Search the live web.", args: '{"query": "..."}',
    run: async (_c, a) => {
      const { hits } = await webSearch(clip(a.query, 200));
      return hits.length ? cut(resultsBlock(hits)) : "No web results came back.";
    },
  },
  {
    name: "fetch_url", kind: "read", untrusted: true, desc: "Read the text of a public web page (https only).", args: '{"url": "https://..."}',
    run: async (_c, a) => cut(await fetchPage(clip(a.url, 500)), 6000),
  },
  {
    name: "search_everything", kind: "read", untrusted: true, desc: "Search iMessages, calendar, reminders, contacts, Today board, memories, past chats, Slack/Teams, vault and leads at once.", args: '{"query": "..."}',
    run: async (c, a) => cut((await searchEverywhere(c.db, clip(a.query, 300), c.tz)).text),
  },
  {
    name: "calendar", kind: "read", desc: "Their calendar events and open reminders (from every synced device).", args: '{"days_back": 1, "days_ahead": 7}',
    run: async (c, a) => {
      const back = Math.min(60, Math.max(0, Number(a.days_back) || 1)), ahead = Math.min(120, Math.max(1, Number(a.days_ahead) || 7));
      const now = Date.now(), day = 86_400_000;
      const { data } = await c.db.from("synced_events").select("kind, title, starts_at, location, completed")
        .or(`and(kind.eq.event,starts_at.gte."${new Date(now - back * day).toISOString()}",starts_at.lte."${new Date(now + ahead * day).toISOString()}"),and(kind.eq.reminder,completed.eq.false)`)
        .order("starts_at", { ascending: true, nullsFirst: false }).limit(80);
      const seen = new Set<string>();
      const uniq = (data ?? []).filter((e: Record<string, string>) => { const k = `${e.kind}|${e.title}|${e.starts_at}`; return seen.has(k) ? false : (seen.add(k), true); });
      return cut(rows("Calendar and reminders", uniq, (e) => `${e.kind === "event" ? "event" : "reminder"} ${e.title} — ${when(e.starts_at as string, c.tz)}${e.location ? ` @ ${e.location}` : ""}`));
    },
  },
  {
    name: "find_contact", kind: "read", desc: "Look up a contact by name.", args: '{"name": "..."}',
    run: async (c, a) => {
      const { data } = await c.db.from("synced_contacts").select("name, company, job_title, phones, emails, birthday").ilike("name", `%${safe(clip(a.name, 80))}%`).limit(8);
      return cut(rows("Contacts", data, (p) => `${p.name}${p.job_title ? `, ${p.job_title}` : ""}${p.company ? ` at ${p.company}` : ""} · ${[...((p.phones as string[]) ?? []), ...((p.emails as string[]) ?? [])].join(", ")}${p.birthday ? ` · birthday ${p.birthday}` : ""}`));
    },
  },
  {
    name: "imessages", kind: "read", untrusted: true, desc: "Recent iMessages, optionally with one person or containing a word.", args: '{"with": "name (optional)", "contains": "word (optional)", "limit": 15}',
    run: async (c, a) => {
      let q = c.db.from("imessages").select("contact_name, handle, is_from_me, body, sent_at").order("sent_at", { ascending: false }).limit(Math.min(40, Number(a.limit) || 15));
      const who = safe(clip(a.with, 60)), word = safe(clip(a.contains, 60));
      if (who) q = q.or(`contact_name.ilike.%${who}%,handle.ilike.%${who}%`);
      if (word) q = q.ilike("body", `%${word}%`);
      const { data } = await q;
      return cut(rows("iMessages (newest first)", data, (m) => `${when(m.sent_at as string, c.tz)} · ${m.is_from_me ? "You" : m.contact_name || m.handle}: ${String(m.body).slice(0, 240)}`));
    },
  },
  {
    name: "query_data", kind: "read", untrusted: true, desc: `Read rows from one of the person's own tables. Tables: ${Object.keys(TABLES).join(", ")}.`, args: '{"table": "...", "contains": "text to match (optional)", "limit": 15}',
    run: async (c, a) => {
      const table = clip(a.table, 40), col = TABLES[table];
      if (!col) throw new Error(`I can only read: ${Object.keys(TABLES).join(", ")}.`);
      let q = c.db.from(table).select("*").limit(Math.min(30, Number(a.limit) || 15));
      const word = safe(clip(a.contains, 80));
      if (word) q = q.ilike(col, `%${word}%`);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return cut(rows(table, data, (r) => JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k, v]) => v != null && !/token|secret|password|key|^user_id$/i.test(k)).map(([k, v]) => [k, typeof v === "string" ? v.slice(0, 160) : v])))));
    },
  },
  {
    name: "builds", kind: "read", desc: "The build list: each request for Authentic itself with its real status, preview and pull request.", args: "{}",
    run: async (c) => {
      const { data } = await c.db.from("app_requests").select("id, request, status, summary, preview_url, pr_url").order("created_at", { ascending: false }).limit(20);
      return cut(rows("Build list", data, (r) => `${r.id} · ${r.status} · ${String(r.request).slice(0, 120)}${r.summary ? ` — ${String(r.summary).slice(0, 160)}` : ""}${r.preview_url ? ` · preview ${r.preview_url}` : ""}${r.pr_url ? ` · PR ${r.pr_url}` : ""}`));
    },
  },
  {
    name: "github_runs", kind: "read", desc: "Recent GitHub Actions runs (builds, deploys) for Authentic and whether they passed.", args: '{"workflow": "deploy-functions | web-deploy | builder | phone-update (optional)"}',
    run: async (c, a) => {
      const wf = WORKFLOWS[clip(a.workflow, 40)];
      const r = await gh(c, `${wf ? `/actions/workflows/${wf}` : ""}/actions/runs?per_page=8`);
      if (r.status !== 200) throw new Error(`GitHub answered ${r.status}. The agent's GitHub token may need "Actions: read" access.`);
      const runs = (r.json?.workflow_runs ?? []) as Record<string, unknown>[];
      return cut(rows("Recent runs", runs, (x) => `${x.name} · ${x.status}${x.conclusion ? `/${x.conclusion}` : ""} · ${x.head_branch} · ${x.created_at} · ${x.html_url}`));
    },
  },
  {
    name: "github_prs", kind: "read", desc: "Open pull requests on Authentic's repo.", args: "{}",
    run: async (c) => {
      const r = await gh(c, "/pulls?state=open&per_page=15");
      if (r.status !== 200) throw new Error(`GitHub answered ${r.status}. The agent's GitHub token may need "Pull requests: read" access.`);
      return cut(rows("Open pull requests", r.json as unknown as Record<string, unknown>[], (p) => `#${p.number} ${p.title} · ${p.html_url}`));
    },
  },
  {
    name: "app_sync", kind: "read", untrusted: true, desc: `Run one of Authentic's own screens for them: ${Object.entries(APP_CALLS).map(([f, v]) => `${f} (${v.label}: ${v.actions.join("/")})`).join("; ")}. Pulls fresh Salesforce records, Slack/Teams threads, email, or scans texts for replies.`,
    args: '{"function": "salesforce|work|mail|reply|leads", "action": "..."}',
    run: async (c, a) => {
      const fn = clip(a.function, 20), action = clip(a.action, 20), def = APP_CALLS[fn];
      if (!def || !def.actions.includes(action)) throw new Error("That isn't something I can run.");
      return await callApp(c, fn, { action, ...(typeof a.body === "object" && a.body ? a.body : {}) });
    },
  },

  // ----- change their own Authentic data -----
  {
    name: "today_add", kind: "write", desc: "Add a task, goal or note to their Today board.", args: '{"title": "...", "detail": "", "starts_at": "ISO time (optional)", "space": "mind|relationships|work|health|money|growth|personal", "kind": "task|goal|note"}',
    run: async (c, a) => {
      const title = clip(a.title, 200);
      if (!title) throw new Error("Needs a title.");
      const startsAt = typeof a.starts_at === "string" && !isNaN(Date.parse(a.starts_at)) ? new Date(a.starts_at).toISOString() : null;
      const space = ["mind", "relationships", "work", "health", "money", "growth", "personal"].includes(String(a.space)) ? String(a.space) : "personal";
      const kind = ["task", "goal", "note"].includes(String(a.kind)) ? String(a.kind) : "task";
      const { data, error } = await c.db.from("items").insert({ user_id: c.userId, title, detail: clip(a.detail, 600) || null, starts_at: startsAt, space, kind }).select("id").single();
      if (error) throw new Error(error.message);
      return `Added to Today: ${title} (${data.id})`;
    },
  },
  {
    name: "today_done", kind: "write", desc: "Mark a Today item done (use its id from query_data on items).", args: '{"id": "..."}',
    run: async (c, a) => {
      const { error } = await c.db.from("items").update({ status: "done" }).eq("id", clip(a.id, 60));
      if (error) throw new Error(error.message);
      return "Marked done.";
    },
  },
  {
    name: "memory_save", kind: "write", desc: "Remember something about the person for later.", args: '{"text": "...", "category": "work|relationships|health|personal|... (optional)"}',
    run: async (c, a) => {
      const text = clip(a.text, 600);
      if (!text) throw new Error("Nothing to remember.");
      const { error } = await c.db.from("memories").insert({ user_id: c.userId, content: text, category: clip(a.category, 40) || null });
      if (error) throw new Error(error.message);
      return "Saved to memory.";
    },
  },
  {
    name: "build_add", kind: "write", desc: "Change Authentic itself (a feature, fix or look) RIGHT NOW: starts the builder immediately, no queue to wait in. It writes the change, checks it (TypeScript, lint) and, for the owner, merges and deploys it. Follow it with build_status. Use for any 'add/change/fix this in the app' request, with a specific description.", args: '{"request": "what to build, specific"}',
    run: async (c, a) => {
      const request = clip(a.request, 2000);
      if (!request) throw new Error("Say what to build.");
      const { data, error } = await c.db.from("app_requests").insert({ user_id: c.userId, request, source_message: `agent: ${request.slice(0, 200)}` }).select("id").single();
      if (error) throw new Error(error.message);
      // Start the builder now instead of waiting for its 5-minute check (needs the GitHub token in the vault).
      let started = false;
      try { started = (await gh(c, "/dispatches", { method: "POST", body: JSON.stringify({ event_type: "build-request" }) })).status === 204; } catch { /* no token yet */ }
      return `Build ${data.id} is on the builder. ${started ? "It started just now." : "It starts at the builder's next 5-minute check (add the GitHub token to start instantly)."} Usually 3 to 10 minutes. Use build_status to follow it.`;
    },
  },
  {
    name: "build_status", kind: "read", desc: "How a build is going: building, preview ready, live, or why it failed.", args: '{"id": "build id from build_add (optional: newest if left out)"}',
    run: async (c, a) => {
      let q = c.db.from("app_requests").select("id, request, status, summary, preview_url, pr_url, updated_at").order("created_at", { ascending: false }).limit(1);
      if (clip(a.id, 60)) q = c.db.from("app_requests").select("id, request, status, summary, preview_url, pr_url, updated_at").eq("id", clip(a.id, 60)).limit(1);
      const { data } = await q;
      const b = data?.[0];
      if (!b) return "No build found.";
      const words: Record<string, string> = { new: "waiting for the builder to pick it up", building: "being written and checked right now", ready: "preview ready (say ship it)", approved: "approved, going live", shipped: "LIVE", done: "LIVE", failed: "failed", declined: "not built on purpose" };
      return `Build ${b.id}: ${words[b.status] ?? b.status}. ${b.summary ?? ""}${b.preview_url ? ` Preview: ${b.preview_url}` : ""}${b.pr_url ? ` PR: ${b.pr_url}` : ""}\nRequest: ${String(b.request).slice(0, 200)}`;
    },
  },

  // ----- things that go out into the world: wait for a tap -----
  {
    name: "build_ship", kind: "confirm", desc: "Say 'ship it' on a build whose preview is ready (status ready) so it goes live.", args: '{"id": "build id from builds"}',
    run: async (c, a) => {
      const { data, error } = await c.db.from("app_requests").update({ status: "approved" }).eq("id", clip(a.id, 60)).eq("status", "ready").select("id").maybeSingle();
      if (error) throw new Error(error.message);
      return data ? "Approved. It goes live on the next release." : "That build isn't at 'preview ready', so nothing changed.";
    },
  },
  {
    name: "github_run", kind: "confirm", desc: `Start a GitHub workflow: ${Object.keys(WORKFLOWS).join(", ")}. deploy-functions needs {"names": "ask work ..."} (function names, space separated). ios-release builds a new TestFlight build (only for native changes; takes 30+ minutes). ios-cloud-release builds on Expo's cloud and uses Expo's limited free builds: warn the user first and pass quota_ack "yes" only after they agree.`, args: '{"workflow": "...", "quota_ack": "yes (ios-cloud-release only)", "names": "(deploy-functions only)", "message": "(phone-update only)", "profile": "testflight|production (ios-release only)"}',
    run: async (c, a) => {
      const key = clip(a.workflow, 40), file = WORKFLOWS[key];
      if (!file) throw new Error(`I can only start: ${Object.keys(WORKFLOWS).join(", ")}.`);
      const inputs: Record<string, string> = {};
      if (key === "deploy-functions") {
        const names = clip(a.names, 200).split(/\s+/).filter((n) => /^[a-z-]+$/.test(n));
        if (!names.length) throw new Error("Which functions should it deploy?");
        inputs.names = names.join(" ");
      }
      if (key === "phone-update" && clip(a.message, 120)) inputs.message = clip(a.message, 120);
      if (key === "ios-cloud-release") {
        if (Date.now() < EXPO_CLOUD_BUILDS_PAUSED_UNTIL) throw new Error(EXPO_QUOTA_WARNING + "The free Expo builds are used up until January 1, 2027, so I won't start one before then. The plain ios-release workflow builds on GitHub's free Mac instead.");
        if (clip(a.quota_ack, 8).toLowerCase() !== "yes") throw new Error(EXPO_QUOTA_WARNING + "Tell the user this, and only propose it again with quota_ack \"yes\" if they say to go ahead.");
      }
      if (key === "ios-release" || key === "ios-cloud-release") { inputs.profile = a.profile === "production" ? "production" : "testflight"; inputs.submit = "true"; }
      const r = await gh(c, `/actions/workflows/${file}/dispatches`, { method: "POST", body: JSON.stringify({ ref: "main", ...(Object.keys(inputs).length ? { inputs } : {}) }) });
      if (r.status === 204) return `Started ${key}. Ask me for github_runs to see how it finishes.`;
      throw new Error(`GitHub answered ${r.status}${r.status === 403 || r.status === 404 ? ': the agent\'s GitHub token needs "Actions: read and write" on this repo' : ""}.`);
    },
  },
  {
    name: "slack_teams_send", kind: "confirm", desc: "Send a reply as them in a Slack or Teams thread from the Work screen (thread id from query_data work_threads).", args: '{"id": "thread id", "text": "the message"}',
    run: async (c, a) => callApp(c, "work", { action: "send", id: clip(a.id, 60), text: clip(a.text, 4000) }),
  },
  {
    name: "draft_reply", kind: "write", desc: "Write a reply in their voice to a pasted message or email (a draft only; nothing is sent).", args: '{"incoming": "the message", "channel": "text|email", "name": "who from (optional)"}',
    run: async (c, a) => callApp(c, "reply", { action: "draft", incoming: clip(a.incoming, 4000), channel: a.channel === "email" ? "email" : "text", name: clip(a.name, 80) || undefined }),
  },
  {
    name: "auto_reply_email", kind: "confirm", desc: "Send an automatic reply on Gmail for a specific email (like Claude does). Only works for Gmail right now.", args: '{"id": "email id from the mail screen"}',
    run: async (c, a) => {
      const r = await callApp(c, "mail", { action: "auto_reply", provider: "gmail", id: clip(a.id, 80) });
      const j = JSON.parse(r);
      return j.sent ? "I replied to that email for you." : "Couldn't send the reply right now.";
    },
  },
];

export const BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));
/** Tools that need the agent loop itself (threads) are added from index.ts, so tools.ts doesn't import it. */
export function registerTool(t: Tool) { TOOLS.push(t); BY_NAME.set(t.name, t); }

export function catalog(): string {
  return TOOLS.map((t) => `- ${t.name} ${t.args}\n    ${t.desc}${t.kind === "confirm" ? " [asks the user to tap Approve first]" : ""}`).join("\n");
}
