// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Skydive log: jumps you add yourself and a bucket list of jumps you want. Free, private, no AI.
import { supabase } from './supabase';

export type Kind = 'jump' | 'goal';
export type Jump = { id: string; kind: Kind; day: string; place: string; altitude_ft: number | null; notes: string; done: boolean };

export async function listJumps(): Promise<Jump[]> {
  const { data, error } = await supabase.from('skydive_log').select('id, kind, day, place, altitude_ft, notes, done').order('day', { ascending: false }).order('created_at', { ascending: false }).limit(500);
  if (error) throw error;
  return (data ?? []) as Jump[];
}
export async function addJump(j: { kind: Kind; place: string; notes: string; altitude_ft: number | null; day?: string }) {
  const { error } = await supabase.from('skydive_log').insert({ ...j, day: j.day || undefined });
  if (error) throw error;
}
export async function setDone(id: string, done: boolean) {
  const { error } = await supabase.from('skydive_log').update({ done }).eq('id', id);
  if (error) throw error;
}
export async function removeJump(id: string) {
  const { error } = await supabase.from('skydive_log').delete().eq('id', id);
  if (error) throw error;
}
export async function skydiveReady(): Promise<boolean> {
  const { error } = await supabase.from('skydive_log').select('id').limit(1);
  return !error;
}
/** Total jumps and total freefall-ish altitude stats from the jump entries. */
export function stats(items: Jump[]) {
  const jumps = items.filter((i) => i.kind === 'jump');
  const alts = jumps.map((j) => j.altitude_ft).filter((a): a is number => a != null);
  return { count: jumps.length, highest: alts.length ? Math.max(...alts) : null, last: jumps[0]?.day ?? null };
}
