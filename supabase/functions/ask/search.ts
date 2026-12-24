// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Search across every platform Authentic is connected to, in one query: iMessages, calendar and
// reminders, contacts, the Today board, saved memories, past chats, Slack/Teams threads, the vault,
// workspace channels and leads. Read with the person's own token, so row-level security keeps it theirs.
// Each hit carries the platform it came from, so the answer can say where it found it.

// deno-lint-ignore no-explicit-any
type DB = any;

export type Found = { source: string; count: number; samples: string[] };

// Asking to search/find/look for something across their stuff (or the app's Search toggle) turns this on.
export const WANTS_SEARCH = /\b(search|find|look(ing)? (for|up|through)|where did|when did|did (i|we|he|she|they)|who (said|told|sent|texted|mentioned)|remember when|what did .* (say|text)|pull up|dig up|anything (about|on|from)|mentioned|search everything)\b/i;

const STOP = new Set("the and for with that this what when where who how why are was were you your about from have has had can could would should will just like into than then them they their there here been being does did doing make made more most some such only also very search find look looking pull dig mentioned anything everything please tell show give".split(" "));

const safe = (s: string) => s.replace(/[%,()"\\]/g, "").trim();

function keywords(q: string): string[] {
  const quoted = [...q.matchAll(/"([^"]{2,60})"/g)].map((m) => m[1]);
  const words = q.toLowerCase().replace(/[^a-z0-9\s'@.-]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
  return [...new Set([...quoted, ...words])].map(safe).filter(Boolean).slice(0, 6);
}

const ors = (cols: string[], kws: string[]) => cols.flatMap((c) => kws.map((k) => `${c}.ilike.%${k}%`)).join(",");
const clip = (s: unknown, n = 200) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const fmt = (iso: string | null | undefined, tz: string) =>
  iso ? new Date(iso).toLocaleString("en-US", { timeZone: tz, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "";

export async function searchEverywhere(db: DB, question: string, tz: string, skipConversation?: string | null) {
  const kws = keywords(question);
  if (!kws.length) return { text: "", found: [] as Found[] };
  const groups: { source: string; lines: string[] }[] = [];
  const add = (source: string, lines: string[]) => { if (lines.length) groups.push({ source, lines }); };
  // Each platform is tried alone: one that fails or isn't set up never blocks the rest.
  const q = async (fn: () => Promise<void>) => { try { await fn(); } catch (e) { console.error("search source", e instanceof Error ? e.message : e); } };

  await Promise.all([
    q(async () => {
      const { data } = await db.from("imessages").select("contact_name, handle, is_from_me, body, sent_at").or(ors(["body", "contact_name", "handle"], kws)).order("sent_at", { ascending: false }).limit(12);
      add("iMessages", (data ?? []).map((m: Record<string, unknown>) => `${fmt(m.sent_at as string, tz)} · ${m.is_from_me ? "You" : m.contact_name || m.handle || "Them"}: ${clip(m.body)}`));
    }),
    q(async () => {
      const { data } = await db.from("synced_events").select("kind, title, starts_at, location, calendar, completed").or(ors(["title", "location"], kws)).order("starts_at", { ascending: false, nullsFirst: false }).limit(30);
      const seen = new Set<string>();
      const ev: string[] = []; const rem: string[] = [];
      for (const e of data ?? []) {
        const k = `${e.kind}|${e.title}|${e.starts_at}`; if (seen.has(k)) continue; seen.add(k);
        const line = `${e.title}${e.starts_at ? ` — ${fmt(e.starts_at, tz)}` : ""}${e.location ? ` @ ${e.location}` : ""}${e.completed ? " (done)" : ""}`;
        (e.kind === "event" ? ev : rem).push(line);
      }
      add("Calendar", ev.slice(0, 8)); add("Reminders", rem.slice(0, 8));
    }),
    q(async () => {
      const { data } = await db.from("synced_contacts").select("name, company, job_title, phones, emails").or(ors(["name", "company", "job_title"], kws)).limit(8);
      const seen = new Set<string>();
      add("Contacts", (data ?? []).filter((p: Record<string, string>) => !seen.has(p.name) && seen.add(p.name)).map((p: Record<string, unknown>) =>
        `${p.name}${p.job_title ? `, ${p.job_title}` : ""}${p.company ? ` at ${p.company}` : ""}${(p.phones as string[])?.length ? ` · ${(p.phones as string[])[0]}` : ""}${(p.emails as string[])?.length ? ` · ${(p.emails as string[])[0]}` : ""}`));
    }),
    q(async () => {
      const { data } = await db.from("items").select("space, kind, title, detail, starts_at, status").or(ors(["title", "detail"], kws)).order("created_at", { ascending: false }).limit(8);
      add("Today board", (data ?? []).map((i: Record<string, string>) => `[${i.kind}] ${i.title}${i.detail ? ` (${clip(i.detail, 100)})` : ""}${i.starts_at ? ` — ${fmt(i.starts_at, tz)}` : ""} · ${i.status}`));
    }),
    q(async () => {
      const { data } = await db.from("memories").select("content, category, created_at").or(ors(["content"], kws)).order("created_at", { ascending: false }).limit(8);
      add("Memory", (data ?? []).map((m: Record<string, string>) => `${clip(m.content)}${m.category ? ` [${m.category}]` : ""}`));
    }),
    q(async () => {
      let qb = db.from("messages").select("role, content, created_at, conversation_id, conversations(title)").or(ors(["content"], kws)).order("created_at", { ascending: false }).limit(10);
      if (skipConversation) qb = qb.neq("conversation_id", skipConversation);
      const { data } = await qb;
      add("Past chats", (data ?? []).map((m: Record<string, unknown>) => `${fmt(m.created_at as string, tz)} · ${(m.conversations as { title?: string } | null)?.title ?? "chat"} · ${m.role === "user" ? "You" : "Authentic"}: ${clip(m.content, 180)}`));
    }),
    q(async () => {
      const { data } = await db.from("work_threads").select("provider, conv_name, last_from, last_text, summary, last_at").or(ors(["conv_name", "last_from", "last_text", "summary"], kws)).order("last_at", { ascending: false }).limit(10);
      const slack: string[] = []; const teams: string[] = [];
      for (const t of data ?? []) (t.provider === "teams" ? teams : slack).push(`${fmt(t.last_at, tz)} · ${t.conv_name ?? "chat"} · ${t.last_from ?? "?"}: ${clip(t.last_text ?? t.summary, 180)}`);
      add("Slack", slack); add("Teams", teams);
    }),
    q(async () => {
      const { data } = await db.from("vault_items").select("kind, title, notes, file_name").or(ors(["title", "notes", "file_name"], kws)).limit(6);
      add("Vault", (data ?? []).map((v: Record<string, string>) => `[${v.kind}] ${v.title}${v.notes ? ` — ${clip(v.notes, 120)}` : ""}${v.file_name ? ` (${v.file_name})` : ""}`));
    }),
    q(async () => {
      const { data } = await db.from("ws_messages").select("author_name, body, created_at").or(ors(["body"], kws)).order("created_at", { ascending: false }).limit(8);
      add("Workforce chat", (data ?? []).map((m: Record<string, string>) => `${fmt(m.created_at, tz)} · ${m.author_name}: ${clip(m.body, 180)}`));
    }),
    q(async () => {
      const { data } = await db.from("leads").select("business, city, status, hook, email, phone").or(ors(["business", "city", "hook", "email"], kws)).limit(6);
      add("Leads", (data ?? []).map((l: Record<string, string>) => `${l.business}${l.city ? `, ${l.city}` : ""} · ${l.status}${l.hook ? ` — ${clip(l.hook, 100)}` : ""}`));
    }),
  ]);

  const found: Found[] = groups.map((g) => ({ source: g.source, count: g.lines.length, samples: g.lines.slice(0, 2).map((l) => clip(l, 90)) }));
  const text = groups.length
    ? `SEARCH RESULTS ACROSS THEIR CONNECTED PLATFORMS for "${kws.join(" ")}" (each group is a platform; name the platform when you use a result, and say plainly if nothing relevant turned up):\n` +
      groups.map((g) => `[${g.source}]\n` + g.lines.map((l) => `- ${l}`).join("\n")).join("\n\n")
    : `SEARCH ACROSS THEIR CONNECTED PLATFORMS for "${kws.join(" ")}" found NOTHING in iMessages, calendar, reminders, contacts, Today board, memory, past chats, Slack, Teams, vault, workforce chat or leads. Say so plainly; don't invent results.`;
  return { text, found };
}
