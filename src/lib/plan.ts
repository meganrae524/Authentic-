// Your plan (Free / Plus / Max) and how much of this month's AI allowance you've used.
// Plans are changed only by the server (after a payment), never by the app.
import { Linking } from 'react-native';
import { DEMO, supabase } from './supabase';

export type Tier = 'free' | 'plus' | 'max' | 'owner';

export const PLAN_INFO: Record<Tier, { name: string; price?: string; perks: string }> = {
  free: { name: 'Free', perks: 'Sonnet · Deep thinking · a monthly allowance of answers' },
  plus: { name: 'Authentic Plus', price: process.env.EXPO_PUBLIC_PLUS_PRICE || '$14.99/month', perks: 'Opus + Sonnet · Deeper thinking · about 5× the answers' },
  max: { name: 'Authentic Max', price: process.env.EXPO_PUBLIC_MAX_PRICE || '$39.99/month', perks: 'Every model incl. Fable · Max thinking · about 15× the answers' },
  owner: { name: 'Owner', perks: 'Everything, unlimited' },
};

// Stripe Payment Links (set in .env / EAS env). Buttons hide until they're set.
const LINKS = {
  plus: process.env.EXPO_PUBLIC_PLUS_URL,
  max: process.env.EXPO_PUBLIC_MAX_URL,
  manage: process.env.EXPO_PUBLIC_MANAGE_URL, // Stripe customer portal login link
};

export const canUpgrade = (t: 'plus' | 'max') => !!LINKS[t];
export const canManage = () => !!LINKS.manage;

export async function loadPlan(): Promise<{ tier: Tier; spentUsd: number }> {
  if (DEMO) return { tier: 'plus', spentUsd: 0 };
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { tier: 'free', spentUsd: 0 };
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const [{ data: plan }, { data: rows }] = await Promise.all([
    supabase.from('plans').select('tier, current_period_end').maybeSingle(),
    supabase.from('usage_log').select('cost_usd').gte('created_at', monthStart),
  ]);
  let tier = (plan?.tier as Tier) ?? 'free';
  if ((tier === 'plus' || tier === 'max') && plan?.current_period_end && new Date(plan.current_period_end) < now) tier = 'free';
  const spentUsd = (rows ?? []).reduce((s, r) => s + Number(r.cost_usd), 0);
  return { tier, spentUsd };
}

// Opens checkout with their account attached, so the payment lands on the right person.
export async function upgrade(t: 'plus' | 'max') {
  const base = LINKS[t];
  if (!base) return;
  const { data } = await supabase.auth.getUser();
  const u = data.user;
  if (!u) return;
  const q = new URLSearchParams({ client_reference_id: u.id, ...(u.email ? { prefilled_email: u.email } : {}) });
  await Linking.openURL(`${base}${base.includes('?') ? '&' : '?'}${q.toString()}`);
}

export async function manage() {
  if (LINKS.manage) await Linking.openURL(LINKS.manage);
}
