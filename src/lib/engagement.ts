// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Daily streak and the day's progress ring. Everything stays on this device (no tables, nothing sent).
// A day counts when you do something: send a chat message, finish a Today item, or check in with a mood.
import 'expo-sqlite/localStorage/install';

const KEY = 'authentic.engagement';
export const RING_STEPS = 5;
export const MILESTONES = [3, 7, 30];
export type Kind = 'message' | 'item' | 'mood';
export type Engagement = { streak: number; steps: number; day: string; lastDay: string; celebrated: number };

const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const yesterdayKey = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); };

function read(): Engagement {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Engagement | null;
    if (v && typeof v.streak === 'number') return v;
  } catch { /* fall through */ }
  return { streak: 0, steps: 0, day: dayKey(), lastDay: '', celebrated: 0 };
}
function write(v: Engagement) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignore */ } }

/** What to show right now. The ring resets at midnight; a missed day shows the streak as 0. */
export function getEngagement(): Engagement {
  const v = read();
  const today = dayKey();
  return {
    ...v,
    steps: v.day === today ? v.steps : 0,
    streak: v.lastDay === today || v.lastDay === yesterdayKey() ? v.streak : 0,
  };
}

const listeners = new Set<(milestone: number | null) => void>();
export function onEngagement(fn: (milestone: number | null) => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

/** Call when you do something. Returns the milestone (3, 7 or 30) if this action just reached one. */
export function engage(_kind: Kind): number | null {
  const today = dayKey();
  const v = getEngagement();
  let { streak, celebrated } = v;
  if (v.lastDay !== today) {
    streak = v.lastDay === yesterdayKey() ? v.streak + 1 : 1;
    if (streak === 1) celebrated = 0;
  }
  const milestone = MILESTONES.includes(streak) && celebrated !== streak ? streak : null;
  if (milestone) celebrated = streak;
  write({ streak, steps: Math.min(RING_STEPS, v.steps + 1), day: today, lastDay: today, celebrated });
  listeners.forEach((fn) => fn(milestone));
  return milestone;
}
