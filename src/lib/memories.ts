// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// What Authentic knows about the person (their own rows only).
import { DEMO, supabase } from './supabase';

export type MemoryRow = { id: string; content: string; category: string | null; created_at: string };

// Shown as section names in the You tab, in this order.
export const CATEGORY_NAMES: Record<string, string> = {
  personality: 'About you',
  astrology: 'Your chart',
  communication: 'How you like to be talked to',
  emotional: 'What helps you',
  values: 'What matters to you',
  personal: 'Your life',
  build: 'Projects',
  other: 'Other',
};

export async function listMemories(): Promise<MemoryRow[]> {
  if (DEMO) return [
    { id: 'm1', content: 'Likes hard news straight and blunt.', category: 'communication', created_at: '' },
    { id: 'm2', content: 'Building an AI app and wants to launch it this month.', category: 'build', created_at: '' },
  ];
  const { data, error } = await supabase.from('memories').select('id, content, category, created_at').order('created_at', { ascending: false }).limit(500);
  if (error) throw error;
  return data ?? [];
}

export async function addMemory(content: string, category = 'personal'): Promise<MemoryRow> {
  const { data: u } = await supabase.auth.getUser();
  const { data, error } = await supabase.from('memories').insert({ content, category, user_id: u.user?.id }).select('id, content, category, created_at').single();
  if (error) throw error;
  return data;
}

export async function updateMemory(id: string, content: string) {
  const { error } = await supabase.from('memories').update({ content }).eq('id', id);
  if (error) throw error;
}

export async function deleteMemory(id: string) {
  const { error } = await supabase.from('memories').delete().eq('id', id);
  if (error) throw error;
}
