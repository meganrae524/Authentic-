// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Saves what the person chose to keep from an import into their own chats and memories (RLS keeps it theirs).
import { DEMO, supabase } from './supabase';
import type { ImportedChat, ImportedMemory } from './importers';

const CHUNK = 150;

/** Titles + dates of chats already saved, so running an import twice doesn't duplicate anything. */
export async function existingChatKeys(): Promise<Set<string>> {
  if (DEMO) return new Set();
  const out = new Set<string>();
  for (let from = 0; from < 10000; from += 1000) {
    const { data, error } = await supabase.from('conversations').select('title, created_at').range(from, from + 999);
    if (error) throw error;
    for (const r of data ?? []) out.add(`${r.title}|${String(r.created_at).slice(0, 10)}`);
    if ((data?.length ?? 0) < 1000) break;
  }
  return out;
}
export const chatDupKey = (c: ImportedChat) => `${c.title}|${c.at.slice(0, 10)}`;

export async function existingMemoryTexts(): Promise<Set<string>> {
  if (DEMO) return new Set();
  const { data, error } = await supabase.from('memories').select('content').limit(5000);
  if (error) throw error;
  return new Set((data ?? []).map((m) => String(m.content).trim().toLowerCase()));
}

export async function saveImport(chats: ImportedChat[], memories: ImportedMemory[], progress: (done: number, total: number) => void) {
  if (DEMO) return;
  const { data: u } = await supabase.auth.getUser();
  const uid = u.user?.id;
  if (!uid) throw new Error('Sign in to import.');
  const total = chats.length + (memories.length ? 1 : 0);
  let done = 0;
  for (let i = 0; i < chats.length; i += CHUNK) {
    const slice = chats.slice(i, i + CHUNK);
    const last = (c: ImportedChat) => c.messages[c.messages.length - 1].at ?? c.at;
    const { data: convs, error } = await supabase.from('conversations')
      .insert(slice.map((c) => ({ user_id: uid, title: c.title, created_at: c.at, updated_at: last(c) > c.at ? last(c) : c.at })))
      .select('id');
    if (error || !convs || convs.length !== slice.length) throw new Error("Couldn't save some chats. Run the import again; ones already saved are skipped.");
    const rows = slice.flatMap((c, k) => c.messages.map((m, j) => ({
      conversation_id: convs[k].id, user_id: uid, role: m.role, content: m.content, attachments: [], meta: { imported: c.source },
      // Keep the order even when a message has no time of its own.
      created_at: new Date(new Date(m.at ?? c.at).getTime() + j).toISOString(),
    })));
    for (let r = 0; r < rows.length; r += 400) {
      const { error: e2 } = await supabase.from('messages').insert(rows.slice(r, r + 400));
      if (e2) {
        await supabase.from('conversations').delete().in('id', convs.map((c) => c.id)); // no half-saved chats
        throw new Error("Couldn't save some messages. Run the import again; ones already saved are skipped.");
      }
    }
    done += slice.length;
    progress(done, total);
  }
  if (memories.length) {
    for (let i = 0; i < memories.length; i += 200) {
      const { error } = await supabase.from('memories').insert(memories.slice(i, i + 200).map((m) => ({ user_id: uid, content: m.content, category: m.category })));
      if (error) throw new Error("Couldn't save the memories. Try again.");
    }
    progress(total, total);
  }
}
