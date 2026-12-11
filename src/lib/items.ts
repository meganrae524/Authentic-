// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Today board items (tasks, goals, notes), stored privately per person.
import { supabase, DEMO } from './supabase';
import type { ItemKind, SpaceKey } from './spaces';

export interface Item {
  id: string;
  space: Exclude<SpaceKey, 'all'>;
  kind: ItemKind;
  title: string;
  detail: string | null;
  starts_at: string | null;
  status: 'open' | 'done';
}

let demoItems: Item[] = [
  { id: 'd1', space: 'work', kind: 'task', title: 'Finish the proposal draft', detail: 'Send by Friday', starts_at: todayAt(10), status: 'open' },
  { id: 'd2', space: 'relationships', kind: 'task', title: 'Call Mom back', detail: null, starts_at: todayAt(12), status: 'open' },
  { id: 'd3', space: 'growth', kind: 'goal', title: 'Read 20 pages', detail: null, starts_at: null, status: 'open' },
  { id: 'd4', space: 'mind', kind: 'note', title: "Felt off after this morning's meeting", detail: 'Talk it through tonight', starts_at: null, status: 'open' },
  { id: 'd5', space: 'health', kind: 'task', title: 'Walk', detail: null, starts_at: todayAt(18), status: 'done' },
];

function todayAt(h: number) {
  const d = new Date(); d.setHours(h, 0, 0, 0);
  return d.toISOString();
}

/** Open items for today and undated open items, plus anything finished today. */
export async function listToday(space: SpaceKey): Promise<Item[]> {
  if (DEMO) return demoItems.filter((i) => space === 'all' || i.space === space);
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + 86_400_000);
  let q = supabase
    .from('items')
    .select('id, space, kind, title, detail, starts_at, status')
    .or(`starts_at.is.null,and(starts_at.gte."${start.toISOString()}",starts_at.lt."${end.toISOString()}")`)
    .order('starts_at', { ascending: true, nullsFirst: false })
    .limit(200);
  if (space !== 'all') q = q.eq('space', space);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Item[];
}

export async function addItem(item: Omit<Item, 'id' | 'status'>): Promise<void> {
  if (DEMO) {
    demoItems = [...demoItems, { ...item, id: `d${Date.now()}`, status: 'open' }];
    return;
  }
  const { error } = await supabase.from('items').insert(item);
  if (error) throw error;
}

export async function setDone(id: string, done: boolean): Promise<void> {
  if (DEMO) {
    demoItems = demoItems.map((i) => (i.id === id ? { ...i, status: done ? 'done' : 'open' } : i));
    return;
  }
  const { error } = await supabase.from('items').update({ status: done ? 'done' : 'open' }).eq('id', id);
  if (error) throw error;
}

export async function removeItem(id: string): Promise<void> {
  if (DEMO) {
    demoItems = demoItems.filter((i) => i.id !== id);
    return;
  }
  const { error } = await supabase.from('items').delete().eq('id', id);
  if (error) throw error;
}

/** Dated items between two times (the contextual calendar's week view). */
export async function listRange(start: Date, end: Date): Promise<Item[]> {
  if (DEMO) {
    return demoItems.filter((i) => i.starts_at && new Date(i.starts_at) >= start && new Date(i.starts_at) < end);
  }
  const { data, error } = await supabase
    .from('items')
    .select('id, space, kind, title, detail, starts_at, status')
    .gte('starts_at', start.toISOString())
    .lt('starts_at', end.toISOString())
    .order('starts_at', { ascending: true })
    .limit(300);
  if (error) throw error;
  return (data ?? []) as Item[];
}
