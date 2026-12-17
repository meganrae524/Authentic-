// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Authentic Workforce, the Slack-style extras: reactions, edit, pinned messages, saved items, DMs, status, presence, typing.
// Needs migration 20261212_workforce_plus.sql. Until it has run, `probe()` says false and the app hides these.
import { supabase } from './supabase';
import { myUserId, type Channel, type WsMessage } from './workspace';

export interface Reaction { message_id: string; user_id: string; emoji: string }
export interface Member { user_id: string; display_name: string; status_emoji?: string | null; status_text?: string | null }

export const QUICK_EMOJI = ['👍', '❤️', '😂', '🎉', '👀', '🙏', '🔥', '✅'];
export const MORE_EMOJI = ['😀', '😍', '🥹', '😮', '😢', '😡', '🤔', '💯', '🚀', '💪', '👏', '🙌', '☕', '🌸', '⭐', '❗', '❓', '✨', '📌', '🫶'];

/** True once the extras migration has been applied. */
export async function probe(): Promise<boolean> {
  const { error } = await supabase.from('ws_reactions').select('message_id').limit(1);
  return !error;
}

export async function listMembers(wsId: string): Promise<Member[]> {
  const q = await supabase.from('ws_members').select('*').eq('workspace_id', wsId).order('display_name');
  return (q.data ?? []) as Member[];
}

export async function setMyStatus(wsId: string, emoji: string, text: string) {
  const uid = await myUserId();
  const { error } = await supabase.from('ws_members').update({ status_emoji: emoji.trim() || null, status_text: text.trim().slice(0, 80) || null }).eq('workspace_id', wsId).eq('user_id', uid);
  if (error) throw new Error("Couldn't save your status.");
}

export async function listReactions(channelId: string): Promise<Reaction[]> {
  const { data } = await supabase.from('ws_reactions').select('message_id, user_id, emoji').eq('channel_id', channelId).limit(2000);
  return (data ?? []) as Reaction[];
}

export async function toggleReaction(m: WsMessage, emoji: string, mine: boolean) {
  if (mine) {
    const uid = await myUserId();
    const { error } = await supabase.from('ws_reactions').delete().eq('message_id', m.id).eq('user_id', uid).eq('emoji', emoji);
    if (error) throw new Error("Couldn't remove that reaction.");
  } else {
    const { error } = await supabase.from('ws_reactions').insert({ message_id: m.id, workspace_id: m.workspace_id, channel_id: m.channel_id, emoji });
    if (error && error.code !== '23505') throw new Error("Couldn't add that reaction.");
  }
}

/** Groups reactions per message as [emoji, count, mine]. */
export function tally(list: Reaction[], messageId: string, myId: string): [string, number, boolean][] {
  const by = new Map<string, { n: number; mine: boolean }>();
  list.filter((r) => r.message_id === messageId).forEach((r) => {
    const cur = by.get(r.emoji) ?? { n: 0, mine: false }; cur.n += 1; cur.mine = cur.mine || r.user_id === myId; by.set(r.emoji, cur);
  });
  return [...by.entries()].map(([e, v]) => [e, v.n, v.mine] as [string, number, boolean]);
}

export function watchReactions(channelId: string, onChange: (kind: 'add' | 'remove', r: Reaction) => void): () => void {
  const ch = supabase.channel(`wsr:${channelId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ws_reactions', filter: `channel_id=eq.${channelId}` }, (p) => onChange('add', p.new as Reaction))
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'ws_reactions' }, (p) => onChange('remove', p.old as Reaction))
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}

export async function editMessage(id: string, body: string) {
  const t = body.trim();
  if (!t) throw new Error('A message cannot be empty. Delete it instead.');
  const { error } = await supabase.from('ws_messages').update({ body: t.slice(0, 4000) }).eq('id', id);
  if (error) throw new Error("Couldn't save that edit.");
}

export async function listPins(channelId: string): Promise<string[]> {
  const { data } = await supabase.from('ws_pins').select('message_id').eq('channel_id', channelId);
  return (data ?? []).map((r) => r.message_id as string);
}
export async function setPinned(m: WsMessage, on: boolean) {
  const { error } = on
    ? await supabase.from('ws_pins').insert({ message_id: m.id, workspace_id: m.workspace_id, channel_id: m.channel_id })
    : await supabase.from('ws_pins').delete().eq('message_id', m.id);
  if (error && error.code !== '23505') throw new Error("Couldn't change that pin.");
}

export async function listSaved(): Promise<WsMessage[]> {
  const { data } = await supabase.from('ws_saved').select('message_id, ws_messages(*)').order('created_at', { ascending: false }).limit(100);
  return ((data ?? []) as unknown as { ws_messages: WsMessage | null }[]).map((r) => r.ws_messages).filter((m): m is WsMessage => !!m);
}
export async function savedIds(): Promise<string[]> {
  const { data } = await supabase.from('ws_saved').select('message_id');
  return (data ?? []).map((r) => r.message_id as string);
}
export async function setSaved(id: string, on: boolean) {
  const { error } = on ? await supabase.from('ws_saved').insert({ message_id: id }) : await supabase.from('ws_saved').delete().eq('message_id', id);
  if (error && error.code !== '23505') throw new Error("Couldn't change saved items.");
}

export async function openDm(wsId: string, otherId: string): Promise<string> {
  const { data, error } = await supabase.rpc('ws_open_dm', { p_ws: wsId, p_other: otherId });
  if (error) throw new Error("Couldn't open that conversation.");
  return data as string;
}
export const isDm = (c: Pick<Channel, 'dm_a'>) => !!c.dm_a;
export const dmPartner = (c: Channel, myId: string) => (c.dm_a === myId ? c.dm_b : c.dm_a) ?? '';

export async function updateChannel(id: string, patch: { description?: string | null; archived?: boolean; topic?: string | null }) {
  const { error } = await supabase.from('ws_channels').update(patch).eq('id', id);
  if (error) throw new Error("Couldn't update that channel.");
}

/** Who's online in the workforce, and who's typing in a channel. No database; uses live presence. */
export function joinPresence(wsId: string, me: { id: string; name: string }, onOnline: (ids: string[]) => void): () => void {
  const ch = supabase.channel(`wsp:${wsId}`, { config: { presence: { key: me.id } } });
  ch.on('presence', { event: 'sync' }, () => onOnline(Object.keys(ch.presenceState())))
    .subscribe((s) => { if (s === 'SUBSCRIBED') ch.track({ name: me.name, at: Date.now() }); });
  return () => { supabase.removeChannel(ch); };
}

export function joinTyping(channelId: string, me: { id: string; name: string }, onTyping: (names: string[]) => void): { ping: () => void; stop: () => void } {
  const seen = new Map<string, { name: string; at: number }>();
  const emit = () => { const now = Date.now(); [...seen].forEach(([k, v]) => { if (now - v.at > 4000) seen.delete(k); }); onTyping([...seen.values()].map((v) => v.name)); };
  const ch = supabase.channel(`wst:${channelId}`, { config: { broadcast: { self: false } } });
  ch.on('broadcast', { event: 'typing' }, ({ payload }) => { seen.set(payload.id, { name: payload.name, at: Date.now() }); emit(); }).subscribe();
  const timer = setInterval(emit, 2000);
  let last = 0;
  return {
    ping: () => { if (Date.now() - last > 2500) { last = Date.now(); ch.send({ type: 'broadcast', event: 'typing', payload: { id: me.id, name: me.name } }); } },
    stop: () => { clearInterval(timer); supabase.removeChannel(ch); },
  };
}

/** Slash commands: /shrug, /me, /tableflip, /poll Question | A | B. Returns the text to send. */
export function applySlash(text: string, name: string): string {
  if (/^\/shrug\b/.test(text)) return `${text.replace(/^\/shrug\s*/, '')} ¯\\_(ツ)_/¯`.trim();
  if (/^\/me\s/.test(text)) return `_${name} ${text.replace(/^\/me\s+/, '')}_`;
  if (/^\/poll\s/.test(text)) {
    const [q, ...opts] = text.replace(/^\/poll\s+/, '').split('|').map((x) => x.trim()).filter(Boolean);
    const nums = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];
    if (q && opts.length >= 2) return `📊 **${q}**\n${opts.slice(0, 5).map((o, i) => `${nums[i]} ${o}`).join('\n')}\n\nReact with a number to vote.`;
  }
  if (/^\/tableflip\b/.test(text)) return `${text.replace(/^\/tableflip\s*/, '')} (╯°□°)╯︵ ┻━┻`.trim();
  return text;
}

/** A free video room per channel (Jitsi Meet). The channel id keeps the room name private to the team. */
export const huddleUrl = (channelId: string) => `https://meet.jit.si/AuthenticWorkforce-${channelId.replace(/-/g, '')}`;
export const huddleMessage = (name: string, channelId: string) => `📞 **${name} started a huddle.** Tap to join: ${huddleUrl(channelId)}`;

/** "Build with Authentic": hands the channel's recent talk to Authentic chat with a ready-made ask. */
export const BUILD_ASKS: { label: string; ask: string }[] = [
  { label: 'Plan a product', ask: 'Turn this team conversation into a product plan: goal, who it is for, scope, milestones and who owns what.' },
  { label: 'Design it', ask: 'Based on this team conversation, design the product: key screens, layout, colors and copy.' },
  { label: 'Build the website', ask: 'Based on this team conversation, build the website for it. Give me the full code.' },
  { label: 'Build the app', ask: 'Based on this team conversation, build the app for it. Give me the full code.' },
  { label: 'Make a task list', ask: 'Turn this team conversation into a checklist of tasks with owners and due dates.' },
];
export function buildPrompt(ask: string, channel: string, recent: { author_name: string; body: string }[]): string {
  const talk = recent.slice(-20).map((m) => `${m.author_name}: ${m.body}`).join('\n').slice(0, 1800);
  return `${ask}\n\nTeam conversation from #${channel}:\n${talk}`;
}
