// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Chat history: saved conversations and their messages (each person only sees their own).
import { DEMO, supabase } from './supabase';
import type { AuthenticReply, ModelKey, Effort } from './ask';
import type { SpaceKey } from './spaces';

export type Conversation = { id: string; title: string; updated_at: string; space?: ChatSpace | null };
type ChatSpace = Exclude<SpaceKey, 'all'>;
export type SavedMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  attachments: { name: string; type: string; path?: string | null }[];
  meta: { sources?: AuthenticReply['sources']; knowledge?: AuthenticReply['knowledge']; model?: ModelKey; effort?: Effort; memories?: AuthenticReply['memories']; found?: AuthenticReply['found'] } | null;
};

export async function listConversations(search = '', space: SpaceKey = 'all'): Promise<Conversation[]> {
  if (DEMO) {
    const demo: Conversation[] = [
      { id: 'd1', title: 'Plan my week around my energy', updated_at: new Date().toISOString(), space: 'work' },
      { id: 'd2', title: 'Write a hard message that is kind but clear', updated_at: new Date(Date.now() - 86400000).toISOString(), space: 'relationships' },
      { id: 'd3', title: 'Why do I feel drained after meetings?', updated_at: new Date(Date.now() - 3 * 86400000).toISOString(), space: 'mind' },
    ];
    return demo.filter((c) => space === 'all' || c.space === space);
  }
  let q = supabase.from('conversations').select('id, title, updated_at, space').order('updated_at', { ascending: false }).limit(200);
  if (space !== 'all') q = q.eq('space', space);
  if (search.trim()) {
    const term = search.trim().replace(/[%,()*]/g, '');
    // Match the title or any message inside the chat.
    const { data: hits } = await supabase.from('messages').select('conversation_id').ilike('content', `%${term}%`).limit(300);
    const ids = [...new Set((hits ?? []).map((h: { conversation_id: string }) => h.conversation_id))];
    q = q.or(ids.length ? `title.ilike.%${term}%,id.in.(${ids.join(',')})` : `title.ilike.%${term}%`);
  }
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
}

export async function loadMessages(conversationId: string): Promise<SavedMessage[]> {
  if (DEMO) return [
    { id: `${conversationId}-u`, role: 'user', content: 'Help me write a hard message that is kind but clear.', attachments: [], meta: null },
    { id: `${conversationId}-a`, role: 'assistant', content: "Sure. Who's it to, and what's the one thing you need them to understand?", attachments: [],
      meta: { knowledge: { emotionalProfile: true, yourData: false, realSources: false }, sources: [], model: 'smart', effort: 'high' } },
  ];
  const { data, error } = await supabase.from('messages')
    .select('id, role, content, attachments, meta').eq('conversation_id', conversationId).order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as SavedMessage[];
}

export async function deleteConversation(id: string) {
  const { error } = await supabase.from('conversations').delete().eq('id', id);
  if (error) throw error;
}

/** Put a chat in a Space ('all' or null takes it out of every Space). */
export async function setConversationSpace(id: string, space: SpaceKey | null) {
  if (DEMO) return;
  const { error } = await supabase.from('conversations').update({ space: space && space !== 'all' ? space : null }).eq('id', id);
  if (error) throw error;
}

export async function renameConversation(id: string, title: string) {
  const { error } = await supabase.from('conversations').update({ title: title.trim().slice(0, 80) || 'Chat' }).eq('id', id);
  if (error) throw error;
}

/** "Today", "Yesterday", "Mon", or "Dec 3". */
export function when(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const days = Math.floor((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  if (days === 0) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (days === 1) return 'Yesterday';
  if (days < 7) return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}
