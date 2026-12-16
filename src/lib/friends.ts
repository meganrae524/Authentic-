// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Friends: add each other by share code, then a Co-Star-style compatibility read (free, on the device).
import { supabase } from './supabase';

export const SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'] as const;
export type Sign = (typeof SIGNS)[number];
export type MyProfile = { code: string; display_name: string; sign: Sign | null };
export type Friend = { id: string; status: 'pending' | 'accepted'; incoming: boolean; display_name: string; sign: Sign | null };

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => ALPHABET[b % ALPHABET.length]).join('');

export async function getMyProfile(): Promise<MyProfile | null> {
  const { data, error } = await supabase.from('friend_profiles').select('code, display_name, sign').maybeSingle();
  if (error) throw error;
  return (data as MyProfile | null) ?? null;
}

export async function saveMyProfile(name: string, sign: Sign | null): Promise<MyProfile> {
  const existing = await getMyProfile();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('Sign in first.');
  for (let i = 0; i < 5; i++) {
    const code = existing?.code ?? newCode();
    const { error } = await supabase.from('friend_profiles').upsert({ user_id: u.user.id, code, display_name: name.trim(), sign, updated_at: new Date().toISOString() });
    if (!error) return { code, display_name: name.trim(), sign };
    if (existing || error.code !== '23505') throw error;
  }
  throw new Error("Couldn't make your code. Try again.");
}

export async function listFriends(): Promise<Friend[]> {
  const { data, error } = await supabase.rpc('friend_list');
  if (error) throw error;
  return (data ?? []) as Friend[];
}
export async function requestByCode(code: string): Promise<'sent' | 'accepted' | 'not_found' | 'self'> {
  const { data, error } = await supabase.rpc('friend_request', { p_code: code });
  if (error) throw error;
  return data as 'sent' | 'accepted' | 'not_found' | 'self';
}
export async function acceptFriend(id: string) {
  const { error } = await supabase.rpc('friend_accept', { p_id: id });
  if (error) throw error;
}
export async function removeFriend(id: string) {
  const { error } = await supabase.from('friendships').delete().eq('id', id);
  if (error) throw error;
}

// ---- Compatibility (for fun) ----
const ELEMENT: Record<Sign, 'fire' | 'earth' | 'air' | 'water'> = {
  aries: 'fire', leo: 'fire', sagittarius: 'fire', taurus: 'earth', virgo: 'earth', capricorn: 'earth',
  gemini: 'air', libra: 'air', aquarius: 'air', cancer: 'water', scorpio: 'water', pisces: 'water',
};
const MODE: Record<Sign, 'cardinal' | 'fixed' | 'mutable'> = {
  aries: 'cardinal', cancer: 'cardinal', libra: 'cardinal', capricorn: 'cardinal',
  taurus: 'fixed', leo: 'fixed', scorpio: 'fixed', aquarius: 'fixed',
  gemini: 'mutable', virgo: 'mutable', sagittarius: 'mutable', pisces: 'mutable',
};
const FRIENDLY: Record<string, string> = { 'fire-air': 'fire and air feed each other', 'air-fire': 'fire and air feed each other', 'earth-water': 'earth and water grow things together', 'water-earth': 'earth and water grow things together' };

export function compatibility(a: Sign, b: Sign): { score: number; line: string; tip: string } {
  const ea = ELEMENT[a], eb = ELEMENT[b];
  let score = 55;
  let line: string;
  if (ea === eb) { score += 25; line = `You share the ${ea} element, so you get each other fast.`; }
  else if (FRIENDLY[`${ea}-${eb}`]) { score += 20; line = `${cap(FRIENDLY[`${ea}-${eb}`]!)}.`; }
  else { score += 5; line = `${cap(ea)} meets ${eb}: different pace, so you balance each other out.`; }
  const same = a === b;
  if (same) score += 5;
  else if (MODE[a] === MODE[b]) score -= 3;
  else score += 5;
  const tip = MODE[a] === MODE[b] && !same
    ? `You're both ${MODE[a]}: you'll move at the same speed, so say out loud who leads.`
    : 'Ask what the other needs before you offer a fix.';
  return { score: Math.max(40, Math.min(98, score)), line, tip };
}
