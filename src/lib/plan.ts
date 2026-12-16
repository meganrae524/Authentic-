// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Your plan (Free / Plus / Max) and how much of this month's AI allowance you've used.
// Plans are changed only by the server (after a payment), never by the app.
import { Linking, Platform } from 'react-native';
import { DEMO, supabase } from './supabase';

export type Tier = 'free' | 'go' | 'plus' | 'max' | 'owner';

export const PLAN_INFO: Record<Tier, { name: string; price?: string; perks: string }> = {
  free: { name: 'Free', perks: 'Knows you · web sources · photos & files · voice · a fair daily share' },
  go: { name: 'Authentic Go', price: process.env.EXPO_PUBLIC_GO_PRICE || '$7.99/month', perks: 'Smart as your default · Deeper thinking · more answers' },
  plus: { name: 'Authentic Plus', price: process.env.EXPO_PUBLIC_PLUS_PRICE || '$19.99/month', perks: 'Deep model · Deeper thinking · about 7× Free' },
  max: { name: 'Authentic Max', price: process.env.EXPO_PUBLIC_MAX_PRICE || '$99.99/month', perks: 'Every model incl. Deepest · Max thinking · about 35× Free' },
  owner: { name: 'Owner', perks: 'Everything, unlimited' },
};

// Paid plans are sold on the WEBSITE ONLY. Checkout uses Stripe payment links.
// Hard rule: never show a Stripe buy button on iOS — Apple requires In-App Purchase for digital
// subscriptions (Guideline 3.1.1), so selling plans through Stripe on iPhone gets the app rejected.
// The Android app stays free for now too. Set EXPO_PUBLIC_SELL_PLANS=0 to force selling off anywhere.
const SELL = Platform.OS === 'web' && process.env.EXPO_PUBLIC_SELL_PLANS !== '0';
const LINKS = {
  go: SELL ? process.env.EXPO_PUBLIC_GO_URL || 'https://buy.stripe.com/9B6bJ39Yc7c9fQnfDx1kA00' : undefined,
  plus: SELL ? process.env.EXPO_PUBLIC_PLUS_URL || 'https://buy.stripe.com/aFa9AV9Yc7c95bJ2QL1kA01' : undefined,
  max: SELL ? process.env.EXPO_PUBLIC_MAX_URL || 'https://buy.stripe.com/00w4gBfiwbspfQnfDx1kA02' : undefined,
  manage: process.env.EXPO_PUBLIC_MANAGE_URL, // Stripe customer portal login link
};

export const sellingPlans = SELL;
export const canUpgrade = (t: 'go' | 'plus' | 'max') => !!LINKS[t];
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
  if ((tier === 'go' || tier === 'plus' || tier === 'max') && plan?.current_period_end && new Date(plan.current_period_end) < now) tier = 'free';
  const spentUsd = (rows ?? []).reduce((s, r) => s + Number(r.cost_usd), 0);
  return { tier, spentUsd };
}

// Opens checkout with their account attached, so the payment lands on the right person.
export async function upgrade(t: 'go' | 'plus' | 'max') {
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

/** True only for the owner account (plans.tier = 'owner'). Used to hide builder tools from everyone else. */
export async function isOwner(): Promise<boolean> {
  try { return (await loadPlan()).tier === 'owner'; } catch { return false; }
}
