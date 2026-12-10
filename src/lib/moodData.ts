// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Mood history + "Did that land?" feedback, saved to the person's own rows (RLS).
// Only labels are stored: a mood word and strength, or which tone landed. Never message text.
import { DEMO, supabase } from './supabase';
import { feelPrefs, type Mood } from './feel';

export type Tone = { mood: Mood; style: string };
export type MissReason = 'too_soft' | 'too_blunt' | 'too_long' | 'missed_point';
export const MISS_REASONS: { key: MissReason; label: string }[] = [
  { key: 'too_soft', label: 'Too soft' },
  { key: 'too_blunt', label: 'Too blunt' },
  { key: 'too_long', label: 'Too long' },
  { key: 'missed_point', label: 'Missed the point' },
];

async function me() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

export async function logMood(mood: Mood, strength: number) {
  if (DEMO || !feelPrefs.moodRead()) return;
  const uid = await me();
  if (!uid) return;
  await supabase.from('mood_log').insert({ user_id: uid, mood, strength }).then(() => {}, () => {});
}

export type MoodDay = { day: string; mood: Mood | null; score: number | null };
const VALUE: Record<Mood, number> = { excited: 1, calm: 0.5, stressed: -0.6, low: -1 };

/** The last 7 days, oldest first: each day's average feel (-1 low … +1 lit up) and its main mood. */
export async function loadWeek(): Promise<MoodDay[]> {
  const days: MoodDay[] = [];
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);
  const keyOf = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    days.push({ day: d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 1), mood: null, score: null });
  }
  let rows: { mood: Mood; strength: number; created_at: string }[] = [];
  if (DEMO) {
    const sample: Mood[] = ['calm', 'stressed', 'stressed', 'low', 'calm', 'excited', 'calm'];
    rows = sample.map((m, i) => ({ mood: m, strength: 2, created_at: new Date(start.getTime() + i * 86400_000 + 3600_000 * 12).toISOString() }));
  } else {
    if (!feelPrefs.moodRead()) return days;
    const { data } = await supabase.from('mood_log').select('mood, strength, created_at').gte('created_at', start.toISOString()).order('created_at');
    rows = (data ?? []) as typeof rows;
  }
  const idx = new Map(days.map((_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return [keyOf(d), i] as const; }));
  const sums = days.map(() => ({ total: 0, weight: 0, counts: {} as Record<string, number> }));
  for (const r of rows) {
    const i = idx.get(keyOf(new Date(r.created_at)));
    if (i == null) continue;
    const w = r.strength || 1;
    sums[i].total += VALUE[r.mood] * w;
    sums[i].weight += w;
    sums[i].counts[r.mood] = (sums[i].counts[r.mood] ?? 0) + w;
  }
  return days.map((d, i) => {
    const s = sums[i];
    if (!s.weight) return d;
    const main = Object.entries(s.counts).sort((a, b) => b[1] - a[1])[0][0] as Mood;
    return { ...d, mood: main, score: s.total / s.weight };
  });
}

export async function clearMoodHistory(): Promise<boolean> {
  if (DEMO) return true;
  const uid = await me();
  if (!uid) return false;
  const a = await supabase.from('mood_log').delete().eq('user_id', uid);
  const b = await supabase.from('reply_feedback').delete().eq('user_id', uid);
  return !a.error && !b.error;
}

/** "Did that land?" Yes / not quite (+ why). Feeds how Authentic picks its tone next time. */
export async function sendFeedback(tone: Tone | undefined, landed: boolean, reason?: MissReason) {
  if (DEMO) return;
  const uid = await me();
  if (!uid) return;
  await supabase.from('reply_feedback').insert({
    user_id: uid, mood: tone?.mood ?? 'calm', style: tone?.style ?? 'a', landed, reason: reason ?? null,
  }).then(() => {}, () => {});
}
