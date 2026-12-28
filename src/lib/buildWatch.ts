// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Follows a change Authentic is building and tells you in the chat the moment it's live (or why it didn't work),
// so you never have to go check a build list. The build list stays as history.
import { DEMO, supabase } from './supabase';
import type { Task } from './command';

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Ids of changes an agent task just put on the builder. */
export function buildIds(task: Task): string[] {
  return task.steps.filter((s) => s.tool === 'build_add' && s.status === 'done').map((s) => (s.output ?? '').match(UUID)?.[0]).filter((x): x is string => !!x);
}

type Row = { id: string; request: string; status: string; summary: string | null; preview_url: string | null; pr_url: string | null; updated_at: string };

/** What to say for a finished (or stuck-for-your-OK) build; null while it's still going. */
export function buildMessage(b: Row): string | null {
  const what = b.request.length > 90 ? `${b.request.slice(0, 90)}…` : b.request;
  if (b.status === 'shipped' || b.status === 'done') return `✓ **Live:** ${what}\n\n${b.summary ?? 'It\'s in the app.'}\n\nThe web has it now. Phones get it the next time Authentic opens (close it fully and reopen).`;
  if (b.status === 'ready') return `✓ **Built, waiting for your OK:** ${what}\n\n${b.summary ?? ''}${b.preview_url ? `\n\nPreview: ${b.preview_url}` : ''}\n\nSay "ship it" and it goes live.`;
  if (b.status === 'approved') return null;
  if (b.status === 'failed') return `✕ **That build didn't work:** ${what}\n\n${b.summary ?? 'The checks failed.'}\n\nTell me to try again, or tell me what to change.`;
  if (b.status === 'declined') return `I didn't build this one on purpose: ${what}\n\n${b.summary ?? ''}`;
  return null;
}

/** Checks every 20 seconds for up to 40 minutes. Returns a stop function. */
export function watchBuild(id: string, onDone: (text: string) => void): () => void {
  if (DEMO) return () => {};
  let stopped = false;
  const started = Date.now();
  const tick = async () => {
    if (stopped) return;
    const { data } = await supabase.from('app_requests').select('id, request, status, summary, preview_url, pr_url, updated_at').eq('id', id).maybeSingle();
    const text = data ? buildMessage(data as Row) : null;
    if (text) { stopped = true; onDone(text); return; }
    if (Date.now() - started > 40 * 60_000) { stopped = true; return; }
    timer = setTimeout(tick, 20_000);
  };
  let timer = setTimeout(tick, 8_000);
  return () => { stopped = true; clearTimeout(timer); };
}

/** Builds still going from the last few hours (so a closed and reopened chat keeps following them). */
export async function pendingBuildIds(): Promise<string[]> {
  if (DEMO) return [];
  const since = new Date(Date.now() - 3 * 3600_000).toISOString();
  const { data } = await supabase.from('app_requests').select('id').in('status', ['new', 'building']).gte('created_at', since).limit(5);
  return (data ?? []).map((r) => r.id as string);
}
