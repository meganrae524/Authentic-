// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Talks to the Supabase "ask" brain (supabase/functions/ask).
import { fetch as streamFetch } from 'expo/fetch';
import { DEMO, supabase, supabaseUrl, supabasePublishableKey } from './supabase';
import { prefs } from './localPrefs';
import type { MoodRead, VoiceStyle } from './feel';

export type ModelKey = 'quick' | 'smart' | 'deep' | 'deepest';
// Picks saved by older versions used other names; they mean the same levels.
const OLD_MODEL_NAMES: Record<string, ModelKey> = { haiku: 'quick', sonnet: 'smart', opus: 'deep', fable: 'deepest' };
export function toModelKey(v: unknown, fallback: ModelKey = 'smart'): ModelKey {
  const k = typeof v === 'string' ? (OLD_MODEL_NAMES[v] ?? v) : '';
  return (['quick', 'smart', 'deep', 'deepest'] as string[]).includes(k) ? (k as ModelKey) : fallback;
}
export type Effort = 'high' | 'xhigh' | 'max';
export type ChatTurn = { role: 'user' | 'assistant'; content: string };
export type Attachment = { name: string; type: string; data: string; uri?: string; path?: string };

export const MODEL_OPTIONS: { key: ModelKey; name: string; desc: string; badge?: string }[] = [
  { key: 'quick', name: 'Quick', desc: 'Quick answers, the most of them on Free' },
  { key: 'smart', name: 'Smart', desc: 'Fast and smart for everyday questions' },
  { key: 'deep', name: 'Deep', desc: 'Deep answers on anything' },
  { key: 'deepest', name: 'Deepest', desc: 'Most capable, for the hardest problems', badge: 'Highest' },
];

export const EFFORT_OPTIONS: { key: Effort; name: string; desc: string }[] = [
  { key: 'high', name: 'Deep', desc: 'Thinks it through' },
  { key: 'xhigh', name: 'Deeper', desc: 'Extra reasoning' },
  { key: 'max', name: 'Max', desc: "Everything it's got, slower" },
];

export interface AuthenticReply {
  answer: string;
  knowledge: { emotionalProfile: boolean; yourData: boolean; realSources: boolean };
  sources: { title: string; url: string; cited: boolean }[];
  model: ModelKey;
  effort: Effort;
  // Set when their pick wasn't in their plan and a lighter one answered instead.
  plan?: { tier: string; usedPct: number; requested?: { model: ModelKey; effort: Effort } };
  // Emotional layer: which tone it used (for "Did that land?") and saved memories it drew on.
  tone?: { mood: MoodRead['mood']; style: string };
  memories?: { text: string; category: string | null; at: string | null }[];
  // Which connected platforms the search turned something up in (iMessages, Calendar, Slack...).
  found?: { source: string; count: number; samples: string[] }[];
}

export async function askAuthentic(
  message: string,
  history: ChatTurn[],
  opts: { model: ModelKey; effort: Effort; space?: string; voice?: boolean },
): Promise<AuthenticReply> {
  if (DEMO) return demoReply(opts);
  const body = {
    message, history, model: opts.model, effort: opts.effort, space: opts.space, voice: opts.voice, curse: prefs.curse(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
  let { data, error } = await supabase.functions.invoke('ask', { body });
  // A dropped connection (phone switching networks, app waking up): try once more.
  if (error && /Failed to send a request/i.test(error.message)) {
    await new Promise((r) => setTimeout(r, 1200));
    ({ data, error } = await supabase.functions.invoke('ask', { body }));
  }
  if (error) {
    if (/Failed to send a request/i.test(error.message)) throw new Error("Couldn't reach Authentic. Check your connection and try again.");
    throw error;
  }
  if (data?.error) throw new Error(data.error);
  return data as AuthenticReply;
}

// Newer path: the answer arrives word by word (like ChatGPT), and the chat is saved to history.
export async function streamAuthentic(
  message: string,
  history: ChatTurn[],
  opts: { model: ModelKey; effort: Effort; space?: string; voice?: boolean; conversationId?: string | null; attachments?: Attachment[]; mood?: MoodRead | null; voiceStyle?: VoiceStyle | null; search?: boolean },
  on: { delta: (t: string) => void; status?: (s: string) => void; conversation?: (id: string) => void },
): Promise<AuthenticReply> {
  if (DEMO) {
    const r = await demoReply({ ...opts, message });
    for (const w of r.answer.split(/(\s+)/)) { on.delta(w); await new Promise((x) => setTimeout(x, process.env.EXPO_PUBLIC_DEMO_SLOW === '1' ? 90 : 12)); }
    return r;
  }
  const { data: s } = await supabase.auth.getSession();
  const token = s.session?.access_token;
  if (!token) throw new Error('Please sign in again.');
  const body = JSON.stringify({
    message, history, model: opts.model, effort: opts.effort, space: opts.space, voice: opts.voice, curse: prefs.curse(),
    conversationId: opts.conversationId ?? null, stream: true,
    ...(opts.search ? { search: true } : {}),
    ...(opts.mood ? { mood: opts.mood } : {}),
    ...(opts.voiceStyle && opts.voiceStyle !== 'auto' ? { voiceStyle: opts.voiceStyle } : {}),
    attachments: (opts.attachments ?? []).map((a) => ({ name: a.name, type: a.type, data: a.data, path: a.path })),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  const call = () => streamFetch(`${supabaseUrl}/functions/v1/ask`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, apikey: supabasePublishableKey, 'content-type': 'application/json', accept: 'application/x-ndjson' },
    body,
  });
  let res;
  try { res = await call(); } catch {
    await new Promise((r) => setTimeout(r, 1200));
    try { res = await call(); } catch { throw new Error("Couldn't reach Authentic. Check your connection and try again."); }
  }
  if (!res.ok || !res.body) throw new Error(res.status === 401 ? 'Please sign in again.' : `Authentic had a problem (${res.status}). Try again.`);
  // A plan limit or other problem comes back as one plain JSON object, not a stream.
  if ((res.headers.get('content-type') ?? '').includes('application/json')) {
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(j.error ?? 'Something went wrong. Try again.');
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let done: AuthenticReply | null = null;
  let failure: string | null = null;
  const handle = (line: string) => {
    if (!line) return;
    let ev: { t?: string; text?: string; conversationId?: string; reply?: AuthenticReply; error?: string };
    try { ev = JSON.parse(line); } catch { return; }
    if (ev.t === 'delta' && ev.text) on.delta(ev.text);
    else if (ev.t === 'status' && ev.text) on.status?.(ev.text);
    else if (ev.t === 'meta' && ev.conversationId) on.conversation?.(ev.conversationId);
    else if (ev.t === 'done' && ev.reply) done = ev.reply;
    else if (ev.t === 'error' || (!ev.t && ev.error)) failure = ev.error ?? 'Something went wrong.';
  };
  while (true) {
    const { done: end, value } = await reader.read();
    if (end) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf('\n')) >= 0) {
      handle(buf.slice(0, nl).trim());
      buf = buf.slice(nl + 1);
    }
  }
  buf += dec.decode();
  handle(buf.trim());
  if (failure) throw new Error(failure);
  if (!done) throw new Error('The answer got cut off. Try again.');
  return done;
}

export function knowledgeLabel(r: AuthenticReply): string {
  const parts = ['Deep'];
  if (r.knowledge.emotionalProfile) parts.push('Knows you');
  if (r.knowledge.yourData) parts.push('Your data');
  if (r.knowledge.realSources) parts.push('Searched the web');
  if (r.plan?.requested) {
    const used = MODEL_OPTIONS.find((m) => m.key === toModelKey(r.model))?.name ?? r.model;
    parts.push(`Answered by ${used} · upgrade in Settings for more`);
  }
  return parts.join(' · ');
}

// Sample answer for demo mode (screenshots), never used in the real app.
async function demoReply(opts: { model: ModelKey; effort: Effort; mood?: MoodRead | null; message?: string }): Promise<AuthenticReply> {
  await new Promise((r) => setTimeout(r, process.env.EXPO_PUBLIC_DEMO_SLOW === '1' ? 4000 : 600));
  const base = { knowledge: { emotionalProfile: true, yourData: false, realSources: false }, sources: [], model: opts.model, effort: opts.effort };
  if (/\b(code|script|function)\b/i.test(opts.message ?? '')) {
    return { ...base, answer: "Here's a small script that renames every photo in a folder by the date it was taken.\n\n```python\nimport os\nfrom datetime import datetime\n\nfolder = \"photos\"\n\nfor name in sorted(os.listdir(folder)):\n    path = os.path.join(folder, name)\n    if not name.lower().endswith((\".jpg\", \".png\")):\n        continue\n    taken = datetime.fromtimestamp(os.path.getmtime(path))\n    new = taken.strftime(\"%Y-%m-%d_%H%M%S\") + os.path.splitext(name)[1]\n    os.rename(path, os.path.join(folder, new))\n    print(f\"{name} -> {new}\")\n```\n\nRun it from the folder above `photos`. Want it to skip files it already renamed?" };
  }
  if (/\b(list|packing)\b/i.test(opts.message ?? '')) {
    return { ...base, answer: "Here's your Tulum list:\n\n- Passport and a copy of it\n- Reef safe sunscreen\n- Two swimsuits\n- Linen cover up\n- Sandals you can walk in\n- Cash in pesos for the cenotes\n- Bug spray\n\nTick them off as you pack." };
  }
  if (/\b(toast|write)\b/i.test(opts.message ?? '')) {
    return { ...base, answer: "To my sister, who has always been the calm in every storm I made.\n\nI watched you grow from the girl who lent me her favorite sweater, and never got it back, into a woman who gives without keeping score. Tonight you married someone who sees that in you too.\n\nSo raise a glass: to love that feels like coming home. To my sister and her person." };
  }
  if (opts.mood && opts.mood.mood !== 'calm') {
    return {
      answer: "That sounds like a lot landing on you at once, and you're still showing up for all of it.\n\nLet's make the next hour lighter. **One thing first:** send the short update you've been putting off. Two lines is enough, and it takes the biggest weight off.\n\nEverything else can wait until that's done. What would make the rest of today easier for you?",
      knowledge: { emotionalProfile: true, yourData: true, realSources: false },
      sources: [],
      model: opts.model,
      effort: opts.effort,
      tone: { mood: opts.mood.mood, style: 'a' },
      memories: [{ text: 'Works best with one clear next step when things pile up', category: 'communication', at: new Date(Date.now() - 6 * 86400_000).toISOString() }],
    };
  }
  return {
    answer:
      "You've got a full week, so let's protect your energy first.\n\n**Monday**\n- Finish the proposal draft in the morning, when you think clearest\n- Block 30 minutes after lunch with nothing in it\n\n**Wednesday**\n- Team check-in, bring the two decisions you need from them\n\nOne thing: you've stacked three late nights. Want me to move Thursday's call so you get a real evening off?",
    knowledge: { emotionalProfile: true, yourData: true, realSources: true },
    sources: [{ title: 'How to protect your energy at work', url: 'https://hbr.org/', cited: true }],
    model: opts.model,
    effort: opts.effort,
  };
}
