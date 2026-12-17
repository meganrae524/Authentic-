// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Workspace power tools: pins, unread counts, search, @mentions, day dividers, and AI catch-up / reply drafts.
// Everything here works on top of the existing ws_* tables, so no database change is needed.
import 'expo-sqlite/localStorage/install';
import { supabase } from './supabase';
import { askAuthentic } from './ask';
import type { WsMessage } from './workspace';

function read<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw == null ? fallback : (JSON.parse(raw) as T); } catch { return fallback; }
}
function write(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ } }

/** Pinned channels and "last read" times live on this device, per workspace. */
export const wsPrefs = {
  pins: (wsId: string) => read<string[]>(`authentic.ws.pins.${wsId}`, []),
  setPins: (wsId: string, ids: string[]) => write(`authentic.ws.pins.${wsId}`, ids),
  muted: (wsId: string) => read<string[]>(`authentic.ws.muted.${wsId}`, []),
  setMuted: (wsId: string, ids: string[]) => write(`authentic.ws.muted.${wsId}`, ids),
  lastRead: (wsId: string) => read<Record<string, string>>(`authentic.ws.read.${wsId}`, {}),
  setRead: (wsId: string, channelId: string, iso: string) => {
    const all = read<Record<string, string>>(`authentic.ws.read.${wsId}`, {});
    all[channelId] = iso; write(`authentic.ws.read.${wsId}`, all);
  },
};

export const toggleIn = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/** Does this message @-mention the person? Matches "@Meg" or "@meg" as a whole word, or @here / @channel. */
export function mentions(body: string, name: string): boolean {
  const first = name.trim().split(/\s+/)[0]?.toLowerCase();
  const tags = (body.toLowerCase().match(/@[a-z0-9_.-]+/g) ?? []).map((t) => t.slice(1).replace(/[.-]+$/, ''));
  return tags.some((t) => t === 'here' || t === 'channel' || t === 'everyone' || (!!first && t === first));
}

/** Unread messages per channel: other people's top-level or reply messages newer than the last-read time. */
export function unreadCounts(msgs: WsMessage[], lastRead: Record<string, string>, myId: string, myName: string) {
  const out: Record<string, { n: number; mention: boolean }> = {};
  for (const m of msgs) {
    if (m.user_id === myId) continue;
    const seen = lastRead[m.channel_id];
    if (seen && m.created_at <= seen) continue;
    // A channel never opened before is treated as read from now on, so a brand-new device isn't a wall of badges.
    if (!seen) continue;
    const cur = out[m.channel_id] ?? { n: 0, mention: false };
    cur.n += 1; cur.mention = cur.mention || mentions(m.body, myName);
    out[m.channel_id] = cur;
  }
  return out;
}

export const dayKey = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const days = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
}

export interface Row { m: WsMessage; divider: string | null; compact: boolean }
/** Adds a day divider when the day changes, and marks follow-ups from the same person within 5 minutes as compact. */
export function toRows(list: WsMessage[], now = new Date()): Row[] {
  return list.map((m, i) => {
    const prev = list[i - 1];
    const newDay = !prev || dayKey(prev.created_at) !== dayKey(m.created_at);
    const compact = !!prev && !newDay && prev.user_id === m.user_id && Date.parse(m.created_at) - Date.parse(prev.created_at) < 5 * 60000;
    return { m, divider: newDay ? dayLabel(m.created_at, now) : null, compact };
  });
}

/** Local filter over loaded messages (case-insensitive, matches the text or the author). */
export function filterMessages(list: WsMessage[], q: string): WsMessage[] {
  const s = q.trim().toLowerCase();
  if (!s) return list;
  return list.filter((m) => m.body.toLowerCase().includes(s) || m.author_name.toLowerCase().includes(s));
}

/** Search the whole workspace on the server. Wildcard characters in the query are escaped. */
export async function searchWorkspace(wsId: string, q: string): Promise<WsMessage[]> {
  const s = q.trim().replace(/[%_\\]/g, (c) => `\\${c}`);
  if (s.length < 2) return [];
  const { data, error } = await supabase.from('ws_messages').select('*').eq('workspace_id', wsId).ilike('body', `%${s}%`)
    .order('created_at', { ascending: false }).limit(40);
  if (error) throw new Error("Couldn't search right now. Try again in a moment.");
  return (data ?? []) as WsMessage[];
}

/** Recent messages across the whole workspace, used for unread badges. */
export async function recentWorkspaceMessages(wsId: string): Promise<WsMessage[]> {
  const { data } = await supabase.from('ws_messages').select('*').eq('workspace_id', wsId).order('created_at', { ascending: false }).limit(300);
  return (data ?? []) as WsMessage[];
}

/** Live: any new message anywhere in the workspace. Returns an unsubscribe. */
export function watchWorkspace(wsId: string, onInsert: (m: WsMessage) => void): () => void {
  const ch = supabase.channel(`wsall:${wsId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ws_messages', filter: `workspace_id=eq.${wsId}` }, (p) => onInsert(p.new as WsMessage))
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}

const transcript = (list: WsMessage[], max = 60) => list.slice(-max).map((m) => `${m.author_name}: ${m.body}`).join('\n').slice(0, 9000);

/** "Catch me up": a short summary with decisions and who owes what. Nothing is posted anywhere. */
export async function catchMeUp(channelName: string, list: WsMessage[]): Promise<string> {
  if (!list.length) return 'Nothing here yet.';
  const r = await askAuthentic(
    `Catch me up on #${channelName}. Plain language, short. Give: what's happening (2 to 3 sentences), decisions made, and anything someone is waiting on me for or that needs a follow-up, with names. Use short bullets. Messages, oldest first:\n\n${transcript(list)}`,
    [], { model: 'quick', effort: 'high' });
  return r.answer.trim();
}

/** A reply to one message, in the person's own voice. Always clean; shown for editing, never sent for them. */
export async function draftReplyTo(target: WsMessage, context: WsMessage[], hint?: string): Promise<string> {
  const r = await askAuthentic(
    `Draft a short reply from me to this message in the team workspace, in my own voice. Keep it professional and clean (no cursing, this goes to coworkers). Reply with only the message text, nothing else.${hint ? ` What I want to say: ${hint}` : ''}\n\nRecent conversation:\n${transcript(context, 15)}\n\nMessage to reply to (${target.author_name}): ${target.body}`,
    [], { model: 'quick', effort: 'high' });
  return r.answer.trim().replace(/^["“]|["”]$/g, '');
}
