// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Authentic's emotional layer, server side.
//  - The app reads the mood of each message on the device and sends only a label
//    (calm / stressed / excited / low + strength 1-3). Never the reasoning or the words.
//  - "Did that land?" answers (public.reply_feedback, the person's own rows) pick which of two
//    tones works for them in each mood, and steer away from what they said missed.
//  - Memory chips: which saved memories this answer actually drew on, so the app can show them.

export type Mood = "calm" | "stressed" | "excited" | "low";
const MOODS: Mood[] = ["calm", "stressed", "excited", "low"];

export function cleanMood(v: unknown): { mood: Mood; strength: number } | null {
  // deno-lint-ignore no-explicit-any
  const o = v as any;
  if (!o || !MOODS.includes(o.mood)) return null;
  const s = Number(o.strength);
  return { mood: o.mood, strength: s >= 1 && s <= 3 ? Math.round(s) : 1 };
}

// Two ways to meet each mood. "a" is the default; "b" wins if it's landing better for this person.
const STYLES: Record<Mood, { a: string; b: string }> = {
  stressed: {
    a: "Steady and grounding. Open by naming what's weighing on them in their own key words (one short line, specific, not generic). Then short sentences, lower the temperature, and give ONE clear next step before anything else. No pep talk, no lists of ten things.",
    b: "Calm and practical. Skip the feelings talk beyond a few words; go straight to a tight plan they can act on in the next hour, most important thing first. Make it lighter by taking work off their plate.",
  },
  low: {
    a: "Warm and gentle. Reflect back what they said in their own words so they feel heard, validate the effort they're putting in (specifically, not 'you're great'), then ask one soft question about what would make this easier. Small steps only.",
    b: "Honest friend. Acknowledge it in one line, then gently widen the view: one true, specific thing that's going right, and one tiny doable step for today. Encouraging without sugarcoating.",
  },
  excited: {
    a: "Match their energy. Celebrate the specific win or idea (name exactly what's good about it), then build on it with them: the next move that keeps the momentum.",
    b: "Excited with them, then sharpen it: celebrate in one line, then the one risk or blind spot worth checking, framed as making the win bigger.",
  },
  calm: {
    a: "Their normal: clear, warm, direct.",
    b: "Extra concise: get to the point fast, keep the warmth in the wording rather than extra sentences.",
  },
};

const REASON_NOTE: Record<string, string> = {
  too_soft: "came across too soft (be more direct)",
  too_blunt: "came across too blunt (be gentler in how you say it, same truth)",
  too_long: "were too long (be shorter)",
  missed_point: "missed what they actually meant (reflect their point back before answering)",
};

// deno-lint-ignore no-explicit-any
export async function toneFor(supabase: any, read: { mood: Mood; strength: number } | null) {
  const mood: Mood = read?.mood ?? "calm";
  let rows: { mood: string; style: string; landed: boolean; reason: string | null }[] = [];
  try {
    const { data } = await supabase.from("reply_feedback").select("mood, style, landed, reason").order("created_at", { ascending: false }).limit(80);
    rows = data ?? [];
  } catch { /* no feedback yet: defaults */ }

  // Score each style for this mood: recent answers count more.
  const score = { a: 0, b: 0 };
  rows.filter((r) => r.mood === mood).forEach((r, i) => {
    const w = 1 / (1 + i * 0.15);
    if (r.style === "a" || r.style === "b") score[r.style] += (r.landed ? 1 : -1.2) * w;
  });
  const style: "a" | "b" = score.b > score.a + 0.5 ? "b" : score.a < -1.5 && score.b >= 0 ? "b" : "a";

  // What they've told us missed lately when they felt like this (or at all).
  const misses = rows.filter((r) => !r.landed && r.reason && (r.mood === mood || rows.indexOf(r) < 10));
  const counts: Record<string, number> = {};
  for (const m of misses) counts[m.reason!] = (counts[m.reason!] ?? 0) + 1;
  const notes = Object.entries(counts).filter(([, n]) => n >= 1).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => REASON_NOTE[k]).filter(Boolean);
  const landed = rows.filter((r) => r.landed).length;

  const feel = read && read.mood !== "calm"
    ? `${read.mood}${read.strength >= 3 ? " (strongly)" : read.strength === 2 ? "" : " (a little)"}`
    : "calm / neutral";
  const prompt = `

HOW THEY SEEM RIGHT NOW (a quick read of this message, could be wrong): ${feel}.
TONE FOR THIS REPLY: ${STYLES[mood][style]}
HOW TO MAKE IT LAND (always): listen first: mirror one or two of their exact key words so they know you heard them. Validate specifics, never generic praise ("you handled X well", not "you're amazing"). When helping, ask or answer "what would make this easier for you?". Match timing: mid-stress is for relief, not lessons; save bigger reflections for when they're calmer. Never label their emotion clinically or say "I detect"; just respond like someone who gets it.${notes.length ? `
THEY TOLD YOU recently that replies ${notes.join(" and ")}. Adjust for that.` : ""}${landed >= 3 ? `
They've said your replies landed ${landed} times lately: keep what's working.` : ""}`;
  // A one-line version for the free engine's small "slim" retry, which has a tight size cap.
  const short = `\nTONE (they seem ${feel}): ${STYLES[mood][style]} Mirror their key words; praise specifics, not generic.`;
  return { prompt, short, tone: { mood, style } };
}

// ---------- Memory chips ----------
const STOP = new Set("a an the and or but if is are was were be been to of in on at for with my me i you it this that what how why when where who do does did can should would could about from your they them their she he her his has have had not just like really very also into than then there here".split(" "));
const words = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9\s']/g, " ").split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w)));

export type MemoryChip = { text: string; category: string | null; at: string | null };

/** Saved memories that the answer clearly drew on: they share distinctive words with it. Up to 2. */
export function memoriesUsed(related: { content: string; category: string | null; created_at?: string | null }[], answer: string): MemoryChip[] {
  const a = words(answer);
  return related
    .map((m) => {
      const w = [...words(m.content)];
      const hits = w.filter((x) => a.has(x)).length;
      return { m, hits, ratio: w.length ? hits / w.length : 0 };
    })
    .filter((x) => x.hits >= 2 && x.ratio >= 0.25)
    .sort((x, y) => y.ratio - x.ratio)
    .slice(0, 2)
    .map(({ m }) => ({ text: m.content.slice(0, 140), category: m.category, at: m.created_at ?? null }));
}
