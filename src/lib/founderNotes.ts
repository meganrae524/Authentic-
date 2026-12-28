// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Founder-only quick build notes: the little side chat on every screen. Only the founder's own account is allowed;
// that is enforced in the database (is_founder / founder_note_add / founder_notes), the app only hides the button.
import { DEMO, supabase } from './supabase';

export type FounderNote = { id: string; request: string; status: string; summary: string | null; preview_url: string | null; pr_url: string | null; created_at: string };

export async function isFounder(): Promise<boolean> {
  if (DEMO) return false;
  try { const { data, error } = await supabase.rpc('is_founder'); return !error && data === true; } catch { return false; }
}

/** Puts the note on the build list; the builder is started the moment it lands. */
export async function addFounderNote(text: string): Promise<string> {
  const { data, error } = await supabase.rpc('founder_note_add', { note: text });
  if (error || !data) throw new Error("Couldn't send that note. Try again.");
  return data as string;
}

export async function listFounderNotes(): Promise<FounderNote[]> {
  const { data, error } = await supabase.rpc('founder_notes');
  if (error) throw new Error("Couldn't load your notes.");
  return (data ?? []) as FounderNote[];
}

export const noteState = (s: string): { label: string; done: boolean; failed: boolean } => {
  if (s === 'shipped' || s === 'done') return { label: 'Done, live', done: true, failed: false };
  if (s === 'ready') return { label: 'Built, preview ready', done: true, failed: false };
  if (s === 'approved') return { label: 'Approved, going live', done: true, failed: false };
  if (s === 'building') return { label: 'Building now…', done: false, failed: false };
  if (s === 'failed') return { label: "Couldn't build", done: false, failed: true };
  if (s === 'declined') return { label: 'Skipped', done: false, failed: true };
  return { label: 'Sent, starting…', done: false, failed: false };
};
