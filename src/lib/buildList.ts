// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// "addbuild": put a change for Authentic itself straight onto the build list (public.app_requests),
// the same list the chat adds to and the builder works from. Each person only sees and adds their own rows (RLS).
import { DEMO, supabase } from './supabase';

/** "/addbuild make the send button bigger" (also "addbuild: …") → "make the send button bigger". */
export function addbuildCommand(text: string): string | null {
  const m = text.trim().match(/^\/?add-?build\b[\s:,-]*([\s\S]*)$/i);
  return m ? m[1].trim() : null;
}

export async function addBuild(description: string): Promise<{ id: string }> {
  const request = description.trim().slice(0, 2000);
  if (!request) throw new Error('Say what you want built first.');
  if (DEMO) return { id: 'demo' };
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('Sign in to add to the build list.');
  const { data, error } = await supabase.from('app_requests')
    .insert({ user_id: u.user.id, request, source_message: `addbuild: ${request}` })
    .select('id').single();
  if (error || !data) throw new Error("Couldn't add that to the build list. Try again in a moment.");
  return { id: data.id as string };
}

export type BuildRow = { id: string; request: string; status: string; summary: string | null; preview_url: string | null; pr_url: string | null; created_at: string };

/** Your build list, newest first, with the real status of each request (RLS: only your own rows). */
export async function listBuilds(): Promise<BuildRow[]> {
  if (DEMO) return [];
  const { data, error } = await supabase.from('app_requests')
    .select('id, request, status, summary, preview_url, pr_url, created_at')
    .order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error("Couldn't load your build list. Pull down to try again.");
  return (data ?? []) as BuildRow[];
}

export const BUILD_STATUS: Record<string, { label: string; hint: string }> = {
  new: { label: 'Waiting', hint: 'In line. Claude builds these in order.' },
  building: { label: 'Building', hint: 'Being built right now.' },
  ready: { label: 'Preview ready', hint: 'Open the preview, then say "ship it" in chat.' },
  approved: { label: 'Going live', hint: 'Approved. It goes live on the next release.' },
  shipped: { label: 'Live', hint: 'Built and in the app.' },
  done: { label: 'Live', hint: 'Built and in the app.' },
  failed: { label: "Couldn't build", hint: "That one didn't work. It needs another try." },
  declined: { label: 'Not building', hint: 'Skipped on purpose. See the note.' },
};
