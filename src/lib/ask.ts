// Talks to the Supabase "ask" brain (supabase/functions/ask).
import { DEMO, supabase } from './supabase';

export type ModelKey = 'haiku' | 'sonnet' | 'opus' | 'fable';
export type Effort = 'high' | 'xhigh' | 'max';
export type ChatTurn = { role: 'user' | 'assistant'; content: string };

export const MODEL_OPTIONS: { key: ModelKey; name: string; desc: string; badge?: string }[] = [
  { key: 'haiku', name: 'Haiku 5.5', desc: 'Quick answers, the most of them on Free' },
  { key: 'sonnet', name: 'Sonnet 5.5', desc: 'Fast and smart for everyday questions' },
  { key: 'opus', name: 'Opus 5.5', desc: 'Deep answers on anything' },
  { key: 'fable', name: 'Fable 5.2', desc: 'Most capable, for the hardest problems', badge: 'Highest' },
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
}

export async function askAuthentic(
  message: string,
  history: ChatTurn[],
  opts: { model: ModelKey; effort: Effort; space?: string; voice?: boolean },
): Promise<AuthenticReply> {
  if (DEMO) return demoReply(opts);
  const body = {
    message, history, model: opts.model, effort: opts.effort, space: opts.space, voice: opts.voice,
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

export function knowledgeLabel(r: AuthenticReply): string {
  const parts = ['Deep'];
  if (r.knowledge.emotionalProfile) parts.push('Knows you');
  if (r.knowledge.yourData) parts.push('Your data');
  if (r.knowledge.realSources) parts.push('Real sources');
  if (r.plan?.requested) {
    const used = MODEL_OPTIONS.find((m) => m.key === r.model)?.name ?? r.model;
    parts.push(`Answered by ${used} · upgrade in Settings for more`);
  }
  return parts.join(' · ');
}

// Sample answer for demo mode (screenshots), never used in the real app.
async function demoReply(opts: { model: ModelKey; effort: Effort }): Promise<AuthenticReply> {
  await new Promise((r) => setTimeout(r, 600));
  return {
    answer:
      "You've got a full week, so let's protect your energy first.\n\n**Monday**\n- Finish the proposal draft in the morning, when you think clearest\n- Block 30 minutes after lunch with nothing in it\n\n**Wednesday**\n- Team check-in, bring the two decisions you need from them\n\nOne thing: you've stacked three late nights. Want me to move Thursday's call so you get a real evening off?",
    knowledge: { emotionalProfile: true, yourData: true, realSources: true },
    sources: [{ title: 'How to protect your energy at work', url: 'https://hbr.org/', cited: true }],
    model: opts.model,
    effort: opts.effort,
  };
}
