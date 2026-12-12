// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Authentic Workspace: your own Slack/Teams-style space. Workspaces, channels, messages and thread replies,
// live through Supabase Realtime. Data lives in the ws_* tables (row-level security: members only).
import { supabase } from './supabase';

export interface Workspace { id: string; name: string; owner_id: string; invite_code: string }
export interface Channel { id: string; workspace_id: string; name: string; topic: string | null; description?: string | null; archived?: boolean; dm_a?: string | null; dm_b?: string | null }
export interface WsMessage { id: string; workspace_id: string; channel_id: string; user_id: string; author_name: string; body: string; parent_id: string | null; created_at: string; edited_at?: string | null }

const fail = (what: string): never => { throw new Error(`Couldn't ${what}. Try again in a moment.`); };

export async function myUserId(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? '';
}

export async function listWorkspaces(): Promise<Workspace[]> {
  const { data, error } = await supabase.from('ws_workspaces').select('id, name, owner_id, invite_code').order('created_at');
  if (error) fail('load your workspaces');
  return (data ?? []) as Workspace[];
}

export async function createWorkspace(name: string, displayName: string): Promise<string> {
  if (!name.trim()) throw new Error('Give your workspace a name.');
  const { data, error } = await supabase.rpc('ws_create', { p_name: name, p_display: displayName });
  if (error) fail('create that workspace');
  return data as string;
}

export async function joinWorkspace(code: string, displayName: string): Promise<string> {
  if (!code.trim()) throw new Error('Paste the invite code first.');
  const { data, error } = await supabase.rpc('ws_join', { p_code: code, p_display: displayName });
  if (error) throw new Error(error.message.includes('not valid') ? 'That invite code is not valid.' : "Couldn't join. Try again in a moment.");
  return data as string;
}

export async function listChannels(workspaceId: string): Promise<Channel[]> {
  const { data, error } = await supabase.from('ws_channels').select('*').eq('workspace_id', workspaceId).order('name');
  if (error) fail('load channels');
  return (data ?? []) as Channel[];
}

/** "Team Updates!" -> "team-updates" */
export const channelSlug = (s: string) => s.toLowerCase().trim().replace(/^#/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

/** A channel's category is stored in its topic column. Empty means "General". */
export const channelCategory = (c: Pick<Channel, 'topic'>) => (c.topic?.trim() ? c.topic.trim().slice(0, 30) : 'General');

/** Groups channels into categories ("General" first, then A to Z), channels A to Z inside each. */
export function groupChannels(list: Channel[]): { category: string; channels: Channel[] }[] {
  const by = new Map<string, Channel[]>();
  list.forEach((c) => { const k = channelCategory(c); by.set(k, [...(by.get(k) ?? []), c]); });
  return [...by.entries()]
    .sort(([a], [b]) => (a === 'General' ? -1 : b === 'General' ? 1 : a.localeCompare(b)))
    .map(([category, channels]) => ({ category, channels: channels.sort((x, y) => x.name.localeCompare(y.name)) }));
}

export async function addChannel(workspaceId: string, name: string, category?: string): Promise<Channel> {
  const slug = channelSlug(name);
  if (!slug) throw new Error('Give the channel a name.');
  const uid = await myUserId();
  const topic = category?.trim() && category.trim().toLowerCase() !== 'general' ? category.trim().slice(0, 30) : null;
  const { data, error } = await supabase.from('ws_channels').insert({ workspace_id: workspaceId, name: slug, topic, created_by: uid })
    .select('id, workspace_id, name, topic').single();
  if (error || !data) throw new Error(error?.code === '23505' ? 'That channel already exists.' : "Couldn't add that channel.");
  return data as Channel;
}

export async function listMessages(channelId: string): Promise<WsMessage[]> {
  const { data, error } = await supabase.from('ws_messages').select('*').eq('channel_id', channelId).order('created_at', { ascending: false }).limit(200);
  if (error) fail('load messages');
  return ((data ?? []) as WsMessage[]).reverse();
}

export async function sendMessage(ws: Workspace, channelId: string, body: string, authorName: string, parentId?: string | null) {
  const text = body.trim();
  if (!text) return;
  const { error } = await supabase.from('ws_messages').insert({
    workspace_id: ws.id, channel_id: channelId, body: text.slice(0, 4000), author_name: authorName, parent_id: parentId ?? null,
  });
  if (error) fail('send that');
}

export async function deleteMessage(id: string) {
  const { error } = await supabase.from('ws_messages').delete().eq('id', id);
  if (error) fail('delete that');
}

export async function myDisplayName(workspaceId: string): Promise<string> {
  const uid = await myUserId();
  const { data } = await supabase.from('ws_members').select('display_name').eq('workspace_id', workspaceId).eq('user_id', uid).maybeSingle();
  return (data?.display_name as string | undefined) ?? 'Me';
}

export async function memberCount(workspaceId: string): Promise<number> {
  const { count } = await supabase.from('ws_members').select('user_id', { count: 'exact', head: true }).eq('workspace_id', workspaceId);
  return count ?? 1;
}

/** Live: calls back for every new or deleted message in the channel. Returns an unsubscribe. */
export function watchChannel(channelId: string, onInsert: (m: WsMessage) => void, onDelete: (id: string) => void, onUpdate?: (m: WsMessage) => void): () => void {
  const ch = supabase.channel(`ws:${channelId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ws_messages', filter: `channel_id=eq.${channelId}` }, (p) => onInsert(p.new as WsMessage))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'ws_messages', filter: `channel_id=eq.${channelId}` }, (p) => onUpdate?.(p.new as WsMessage))
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'ws_messages' }, (p) => onDelete((p.old as { id: string }).id))
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}

export const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
