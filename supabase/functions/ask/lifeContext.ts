// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Pulls the person's live life context for an answer:
//   Today board items, merged iCloud calendar + reminders (every device), contacts the
//   question mentions, and iMessages (from the Mac bridge) that relate to the question.
// Everything is read with the person's own token, so row-level security keeps it theirs.

// deno-lint-ignore no-explicit-any
type DB = any;

const SPACE_NAMES: Record<string, string> = {
  mind: "Mind", relationships: "Relationships", work: "Work", health: "Health", money: "Money", growth: "Growth", personal: "Personal",
};

const fmt = (iso: string | null, tz: string) =>
  iso ? new Date(iso).toLocaleString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "no time";

const STOP = new Set("the and for with that this what when where who how why are was were you your about from have has had can could would should will just like into than then them they their there here been being does did doing make made more most some such only also very".split(" "));

function terms(text: string): { words: string[]; names: string[] } {
  const words = [...new Set(text.toLowerCase().replace(/[^a-z0-9\s']/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)))].slice(0, 10);
  const names = [...new Set((text.match(/\b[A-Z][a-z]{2,}\b/g) ?? []).filter((w) => !STOP.has(w.toLowerCase())))].slice(0, 6);
  return { words, names };
}

const safe = (s: string) => s.replace(/[%,()]/g, "");

export async function loadLifeContext(db: DB, question: string, space: string, tz: string) {
  const { words, names } = terms(question);
  const now = Date.now();
  const day = 86_400_000;
  const sections: string[] = [];
  let used = false;

  // Today board
  let iq = db.from("items").select("space, kind, title, detail, starts_at, status").eq("status", "open")
    .or(`starts_at.is.null,starts_at.lte."${new Date(now + 7 * day).toISOString()}"`).order("starts_at", { ascending: true }).limit(40);
  if (space && space !== "all") iq = iq.eq("space", space);
  const { data: items } = await iq;
  if (items?.length) {
    used = true;
    sections.push("OPEN ITEMS ON THEIR TODAY BOARD:\n" + items.map((i: Record<string, string>) =>
      `- [${SPACE_NAMES[i.space] ?? i.space} · ${i.kind}] ${i.title}${i.detail ? ` (${i.detail})` : ""} — ${fmt(i.starts_at, tz)}`).join("\n"));
  }

  // Calendar (yesterday → next 7 days) + open reminders, merged from every device; dedupe copies.
  const { data: evs } = await db.from("synced_events").select("kind, calendar, title, starts_at, all_day, location, completed")
    .or(`and(kind.eq.event,starts_at.gte."${new Date(now - day).toISOString()}",starts_at.lte."${new Date(now + 7 * day).toISOString()}"),and(kind.eq.reminder,completed.eq.false)`)
    .order("starts_at", { ascending: true, nullsFirst: false }).limit(150);
  if (evs?.length) {
    used = true;
    const seen = new Set<string>();
    const lines: string[] = [];
    for (const e of evs) {
      const key = `${e.kind}|${e.title}|${e.starts_at}`;
      if (seen.has(key)) continue;
      seen.add(key);
      lines.push(`- ${e.kind === "event" ? "📅" : "☐"} ${e.title} — ${e.kind === "event" ? fmt(e.starts_at, tz) : e.starts_at ? `due ${fmt(e.starts_at, tz)}` : "no due date"}${e.location ? ` @ ${e.location}` : ""}${e.calendar ? ` [${e.calendar}]` : ""}`);
      if (lines.length >= 35) break;
    }
    sections.push("THEIR CALENDAR (next 7 days) AND OPEN REMINDERS, from all their devices:\n" + lines.join("\n"));
  }

  // Contacts the question mentions
  if (names.length) {
    const { data: people } = await db.from("synced_contacts").select("name, company, job_title, phones, emails, birthday")
      .or(names.map((n) => `name.ilike.%${safe(n)}%`).join(",")).limit(12);
    if (people?.length) {
      used = true;
      const seen = new Set<string>();
      sections.push("CONTACTS MENTIONED:\n" + people.filter((p: Record<string, string>) => !seen.has(p.name) && seen.add(p.name)).map((p: Record<string, unknown>) =>
        `- ${p.name}${p.job_title ? `, ${p.job_title}` : ""}${p.company ? ` at ${p.company}` : ""}${(p.phones as string[])?.length ? ` · ${(p.phones as string[]).join(", ")}` : ""}${(p.emails as string[])?.length ? ` · ${(p.emails as string[]).join(", ")}` : ""}${p.birthday ? ` · birthday ${p.birthday}` : ""}`).join("\n"));
    }
  }

  // iMessages: ones that relate to the question (people or words), last 60 days, plus the latest few
  const msgFilter = [...names.map((n) => `contact_name.ilike.%${safe(n)}%`), ...words.slice(0, 6).map((w) => `body.ilike.%${safe(w)}%`)];
  const since = new Date(now - 60 * day).toISOString();
  const [{ data: related }, { data: latest }] = await Promise.all([
    msgFilter.length
      ? db.from("imessages").select("chat, contact_name, handle, is_from_me, body, sent_at").gte("sent_at", since).or(msgFilter.join(",")).order("sent_at", { ascending: false }).limit(16)
      : Promise.resolve({ data: [] }),
    // Latest texts only when the question is about texts or people; otherwise they're noise (and cost).
    /\b(text|texts|texted|message|messages|imessage|said|reply|replied|respond|conversation|chat)\b/i.test(question) || names.length
      ? db.from("imessages").select("chat, contact_name, handle, is_from_me, body, sent_at").order("sent_at", { ascending: false }).limit(8)
      : Promise.resolve({ data: [] }),
  ]);
  const msgs = [...(related ?? []), ...(latest ?? [])];
  if (msgs.length) {
    used = true;
    const seen = new Set<string>();
    const lines = msgs
      .filter((m: Record<string, string>) => { const k = `${m.sent_at}${m.body}`; return seen.has(k) ? false : (seen.add(k), true); })
      .sort((a: Record<string, string>, b: Record<string, string>) => a.sent_at.localeCompare(b.sent_at))
      .map((m: Record<string, unknown>) => {
        const who = m.is_from_me ? "User" : (m.contact_name || m.handle || "Them");
        return `- ${fmt(m.sent_at as string, tz)} · ${who}${m.chat && m.chat !== m.handle ? ` (in ${m.chat})` : ""}: ${String(m.body).slice(0, 220)}`;
      });
    sections.push("THEIR iMESSAGES (related + most recent):\n" + lines.join("\n"));
  }

  // Investing: their goals, holdings and watchlist (Invest tab)
  const [{ data: prof }, { data: holds }, { data: watch }] = await Promise.all([
    db.from("invest_profile").select("goal, horizon, risk, monthly").maybeSingle(),
    db.from("holdings").select("symbol, shares, cost_basis, account").limit(100),
    db.from("watchlist").select("symbol").limit(60),
  ]);
  if (prof || holds?.length || watch?.length) {
    used = true;
    const lines: string[] = [];
    if (prof) lines.push(`- Goals: ${prof.goal ?? "not set"} · horizon ${prof.horizon ?? "not set"} · risk ${prof.risk ?? "not set"}${prof.monthly ? ` · can invest about $${prof.monthly}/month` : ""}`);
    if (holds?.length) lines.push("- Holdings: " + holds.map((h: Record<string, unknown>) => `${h.symbol} ${h.shares} sh${h.cost_basis ? ` @ $${h.cost_basis}` : ""}${h.account ? ` (${h.account})` : ""}`).join("; "));
    if (watch?.length) lines.push("- Watchlist: " + watch.map((w: Record<string, string>) => w.symbol).join(", "));
    sections.push("THEIR INVESTING (from the Invest tab; prices are NOT here, look them up):\n" + lines.join("\n"));
  }

  return { text: sections.join("\n\n"), used };
}
