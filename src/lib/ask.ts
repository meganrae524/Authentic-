// Talks to the Supabase "ask" brain (supabase/functions/ask).
import { supabase } from './supabase';

export type ModelKey = 'sonnet' | 'opus' | 'fable';
export type Effort = 'high' | 'xhigh' | 'max';
export type ChatTurn = { role: 'user' | 'assistant'; content: string };

export const MODEL_OPTIONS: { key: ModelKey; name: string; desc: string; badge?: string }[] = [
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
}

export async function askAuthentic(
  message: string,
  history: ChatTurn[],
  opts: { model: ModelKey; effort: Effort; space?: string },
): Promise<AuthenticReply> {
  if (process.env.EXPO_PUBLIC_DEMO === '1') return demoReply(opts);
  const { data, error } = await supabase.functions.invoke('ask', {
    body: {
      message, history, model: opts.model, effort: opts.effort, space: opts.space,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data as AuthenticReply;
}

export function knowledgeLabel(r: AuthenticReply): string {
  const parts = ['Deep'];
  if (r.knowledge.emotionalProfile) parts.push('Knows you');
  if (r.knowledge.yourData) parts.push('Your data');
  if (r.knowledge.realSources) parts.push('Real sources');
  return parts.join(' · ');
}

// Sample answer for demo mode (screenshots), never used in the real app.
async function demoReply(opts: { model: ModelKey; effort: Effort }): Promise<AuthenticReply> {
  await new Promise((r) => setTimeout(r, 600));
  return {
    answer:
      "You've got a full week, so let's protect your energy first.\n\n**Monday**\n- Two balayage clients, block 30 min between them\n- Airbnb turnover at 11, cleaner confirmed\n\n**Wednesday**\n- Dealership ops review, bring the inventory numbers\n\nOne thing: you've stacked three late nights. Want me to move Thursday's call so you get a real evening off?",
    knowledge: { emotionalProfile: true, yourData: true, realSources: true },
    sources: [{ title: 'Atlanta events this week', url: 'https://www.discoveratlanta.com/events/', cited: true }],
    model: opts.model,
    effort: opts.effort,
  };
}
