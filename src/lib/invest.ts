// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Invest tab data: live quotes and charts (public market data), plus each person's
// private watchlist, holdings and long-term goals.
import { DEMO, supabase, supabaseUrl, supabasePublishableKey } from './supabase';

export interface Quote {
  symbol: string;
  name?: string;
  price?: number;
  change?: number;
  changePct?: number;
  currency?: string;
  error?: string;
}
export interface Holding { id: string; symbol: string; shares: number; cost_basis: number | null; account: string | null }
export interface InvestProfile { goal: string | null; horizon: string | null; risk: string | null; monthly: number | null }
export interface History { symbol: string; name: string; price: number; prevClose: number; points: { t: number; c: number }[] }
export type Range = '1mo' | '6mo' | '1y' | '5y';

export const RISK_LEVELS = ['conservative', 'balanced', 'growth', 'aggressive'] as const;
export const cleanSymbol = (s: string) => s.trim().toUpperCase().replace(/[^A-Z0-9.\-^=]/g, '').slice(0, 15);

async function market(params: string) {
  const r = await fetch(`${supabaseUrl}/functions/v1/market?${params}`, { headers: { apikey: supabasePublishableKey } });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error ?? `Market data unavailable (${r.status})`);
  return j;
}

export async function getQuotes(symbols: string[]): Promise<Quote[]> {
  if (!symbols.length) return [];
  if (DEMO) return symbols.map(demoQuote);
  const j = await market(`symbols=${encodeURIComponent(symbols.join(','))}`);
  return j.quotes as Quote[];
}

export async function getHistory(symbol: string, range: Range): Promise<History> {
  if (DEMO) return demoHistory(symbol, range);
  return (await market(`symbol=${encodeURIComponent(symbol)}&range=${range}`)) as History;
}

// ---------- Watchlist ----------
let demoWatch = ['VOO', 'AAPL', 'NVDA', 'MSFT'];
export async function listWatchlist(): Promise<string[]> {
  if (DEMO) return demoWatch;
  const { data, error } = await supabase.from('watchlist').select('symbol').order('added_at');
  if (error) throw error;
  return (data ?? []).map((r) => r.symbol as string);
}
export async function addToWatchlist(symbol: string) {
  if (DEMO) { if (!demoWatch.includes(symbol)) demoWatch = [...demoWatch, symbol]; return; }
  const { error } = await supabase.from('watchlist').upsert({ symbol }, { onConflict: 'user_id,symbol', ignoreDuplicates: true });
  if (error) throw error;
}
export async function removeFromWatchlist(symbol: string) {
  if (DEMO) { demoWatch = demoWatch.filter((s) => s !== symbol); return; }
  const { error } = await supabase.from('watchlist').delete().eq('symbol', symbol);
  if (error) throw error;
}

// ---------- Holdings ----------
let demoHoldings: Holding[] = [
  { id: 'h1', symbol: 'VOO', shares: 12, cost_basis: 480, account: 'Roth IRA' },
  { id: 'h2', symbol: 'AAPL', shares: 8, cost_basis: 190, account: 'Brokerage' },
];
export async function listHoldings(): Promise<Holding[]> {
  if (DEMO) return demoHoldings;
  const { data, error } = await supabase.from('holdings').select('id, symbol, shares, cost_basis, account').order('created_at');
  if (error) throw error;
  return (data ?? []).map((h) => ({ ...h, shares: Number(h.shares), cost_basis: h.cost_basis == null ? null : Number(h.cost_basis) })) as Holding[];
}
export async function addHolding(h: Omit<Holding, 'id'>) {
  if (DEMO) { demoHoldings = [...demoHoldings, { ...h, id: `h${Date.now()}` }]; return; }
  const { error } = await supabase.from('holdings').insert(h);
  if (error) throw error;
}
export async function deleteHolding(id: string) {
  if (DEMO) { demoHoldings = demoHoldings.filter((h) => h.id !== id); return; }
  const { error } = await supabase.from('holdings').delete().eq('id', id);
  if (error) throw error;
}

// ---------- Long-term goals ----------
let demoProfile: InvestProfile = { goal: 'Buy a home, then retire early', horizon: '10+ years', risk: 'growth', monthly: 500 };
export async function getInvestProfile(): Promise<InvestProfile | null> {
  if (DEMO) return demoProfile;
  const { data, error } = await supabase.from('invest_profile').select('goal, horizon, risk, monthly').maybeSingle();
  if (error) throw error;
  return data ? { ...data, monthly: data.monthly == null ? null : Number(data.monthly) } as InvestProfile : null;
}
export async function saveInvestProfile(p: InvestProfile) {
  if (DEMO) { demoProfile = p; return; }
  const { data: u } = await supabase.auth.getUser();
  const { error } = await supabase.from('invest_profile').upsert({ ...p, user_id: u.user?.id, updated_at: new Date().toISOString() });
  if (error) throw error;
}

// ---------- Formatting ----------
export const money = (n: number | undefined, digits = 2) =>
  n == null || Number.isNaN(n) ? '—' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits });
export const pct = (n: number | undefined) => (n == null || Number.isNaN(n) ? '—' : `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`);

// ---------- Sample data for demo mode ----------
const DEMO_PRICES: Record<string, [string, number, number]> = {
  VOO: ['Vanguard S&P 500 ETF', 662.89, -0.97], AAPL: ['Apple Inc.', 349.46, 1.04],
  NVDA: ['NVIDIA Corporation', 130.87, -5.72], MSFT: ['Microsoft Corporation', 458.57, 0.42],
};
function demoQuote(symbol: string): Quote {
  const [name, price, changePct] = DEMO_PRICES[symbol] ?? [symbol, 100, 0.5];
  return { symbol, name, price, changePct, change: (price * changePct) / 100, currency: 'USD' };
}
function demoHistory(symbol: string, range: Range): History {
  const q = demoQuote(symbol);
  const n = { '1mo': 22, '6mo': 126, '1y': 252, '5y': 260 }[range];
  let v = q.price! * 0.8;
  const points = Array.from({ length: n }, (_, i) => {
    v = v * (1 + Math.sin(i / 7) * 0.004 + 0.0012);
    return { t: Date.now() - (n - i) * 86_400_000, c: v };
  });
  points[points.length - 1].c = q.price!;
  return { symbol, name: q.name!, price: q.price!, prevClose: q.price! - q.change!, points };
}
