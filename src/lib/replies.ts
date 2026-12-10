// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// "Reply like me": drafts replies to your texts and emails in your voice.
// iMessage replies you approve are sent by your Mac (Authentic Mac helper, every minute).
import { Linking, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { supabase, supabaseUrl } from './supabase';

export type ReplyStatus = 'pending' | 'needs_you' | 'approved' | 'sending' | 'sent' | 'skipped' | 'failed';
export type ContactMode = 'ask' | 'auto' | 'never';
export interface Reply {
  id: string; channel: 'imessage' | 'email' | 'text'; handle: string | null; contact_name: string | null;
  incoming: string; incoming_at: string | null; subject: string | null; draft: string | null; reason: string | null;
  status: ReplyStatus; error: string | null; created_at: string; sent_at: string | null;
}

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('reply', { body });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  return data;
}

export const scanNow = () =>
  call({ action: 'scan' }) as Promise<{ checked: number; drafted: number; skipped?: number; autoSending?: number }>;

export const draftFor = (incoming: string, channel: 'email' | 'text', extra: { name?: string; to?: string; note?: string } = {}) =>
  call({ action: 'draft', incoming, channel, ...extra }) as Promise<{ reply: Reply }>;

// iPhone (no Mac needed): pick a screenshot of the conversation; Authentic reads it and writes your reply.
export async function pickScreenshot(): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (res.canceled || !res.assets?.[0]) return null;
  const img = await ImageManipulator.manipulate(res.assets[0].uri).resize({ width: 1100, height: null }).renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.6, base64: true });
  return out.base64 ?? null;
}

export const draftFromScreenshot = (image: string, channel: 'email' | 'text', note?: string) =>
  call({ action: 'draft', image, channel, note }) as Promise<{ reply: Reply }>;

// iPhone auto-reply (no Mac): a personal key for the Shortcuts automation. Shown once; making a new one replaces the old.
export const newShortcutKey = () => call({ action: 'new_key' }) as Promise<{ key: string }>;
export const SHORTCUT_URL = `${supabaseUrl}/functions/v1/reply`;

export async function listReplies(): Promise<Reply[]> {
  const { data, error } = await supabase.from('replies').select('*').order('created_at', { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as Reply[];
}

export async function listModes(): Promise<Record<string, ContactMode>> {
  const { data } = await supabase.from('reply_contacts').select('handle, mode');
  return Object.fromEntries((data ?? []).map((r: { handle: string; mode: ContactMode }) => [r.handle, r.mode]));
}

export async function setMode(handle: string, contact_name: string | null, mode: ContactMode) {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;
  const { error } = await supabase.from('reply_contacts')
    .upsert({ user_id: auth.user.id, handle, contact_name, mode, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export async function updateReply(id: string, patch: Partial<Pick<Reply, 'draft' | 'status'>>) {
  const { error } = await supabase.from('replies').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new Error(error.message);
}

// iMessage: hand it to your Mac to send. Text/email: open Messages or Mail with it filled in.
export async function send(r: Reply, draft: string) {
  if (r.channel === 'imessage') {
    await updateReply(r.id, { draft, status: 'approved' });
    return 'mac';
  }
  if (r.channel === 'email') {
    const q = `subject=${encodeURIComponent(r.subject ?? '')}&body=${encodeURIComponent(draft)}`;
    await Linking.openURL(`mailto:${r.handle ?? ''}?${q}`);
  } else {
    const sep = Platform.OS === 'ios' ? '&' : '?';
    await Linking.openURL(`sms:${r.handle ?? ''}${sep}body=${encodeURIComponent(draft)}`);
  }
  await updateReply(r.id, { draft, status: 'sent' });
  return 'opened';
}

// No Mac on? Send an iMessage reply from this iPhone instead (opens Messages filled in).
export async function sendFromPhone(r: Reply, draft: string) {
  const sep = Platform.OS === 'ios' ? '&' : '?';
  await Linking.openURL(`sms:${r.handle ?? ''}${sep}body=${encodeURIComponent(draft)}`);
  await updateReply(r.id, { draft, status: 'sent' });
}
