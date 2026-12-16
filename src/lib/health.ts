// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Health log: numbers you add yourself. Free, private, no AI.
import { supabase } from './supabase';

export const METRICS = [
  { key: 'sleep', label: 'Sleep', unit: 'hours', hint: '7.5' },
  { key: 'steps', label: 'Steps', unit: 'steps', hint: '8000' },
  { key: 'water', label: 'Water', unit: 'glasses', hint: '6' },
  { key: 'weight', label: 'Weight', unit: 'lb', hint: '140' },
  { key: 'energy', label: 'Energy', unit: '1 to 10', hint: '7' },
] as const;
export type Metric = (typeof METRICS)[number]['key'];
export type Entry = { id: string; day: string; metric: Metric; value: number };

export async function listEntries(): Promise<Entry[]> {
  const { data, error } = await supabase.from('health_log').select('id, day, metric, value').order('day', { ascending: false }).order('created_at', { ascending: false }).limit(400);
  if (error) throw error;
  return (data ?? []).map((r) => ({ ...r, value: Number(r.value) })) as Entry[];
}
export async function addEntry(metric: Metric, value: number) {
  const { error } = await supabase.from('health_log').insert({ metric, value });
  if (error) throw error;
}
export async function removeEntry(id: string) {
  const { error } = await supabase.from('health_log').delete().eq('id', id);
  if (error) throw error;
}
export async function healthReady(): Promise<boolean> {
  const { error } = await supabase.from('health_log').select('id').limit(1);
  return !error;
}
/** Average of the newest `n` days that have an entry for this metric. */
export function recentAverage(entries: Entry[], metric: Metric, n = 7): number | null {
  const byDay = new Map<string, number[]>();
  for (const e of entries) if (e.metric === metric) byDay.set(e.day, [...(byDay.get(e.day) ?? []), e.value]);
  const days = [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, n);
  if (!days.length) return null;
  return days.reduce((s, [, v]) => s + v[0]!, 0) / days.length;
}
