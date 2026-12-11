// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Work: your Slack and Microsoft Teams threads, triaged. Authentic flags what's urgent and drafts replies;
// nothing is sent unless you tap Send. The work happens on the server (supabase/functions/work).
import { Linking, Platform } from 'react-native';
import * as ExpoLinking from 'expo-linking';
import { supabase } from './supabase';

export type Provider = 'slack' | 'teams';
export interface WorkMsg { from: string; text: string; at: string; me: boolean }
export interface WorkThread {
  id: string; provider: Provider; conv_id: string; conv_name: string | null; conv_kind: 'dm' | 'group' | 'channel';
  permalink: string | null; last_from: string | null; last_text: string | null; last_at: string | null;
  messages: WorkMsg[]; mentions_me: boolean; urgent: boolean; urgent_why: string | null; summary: string | null;
  needs_reply: boolean; draft: string | null; status: 'open' | 'sent' | 'done'; error: string | null; sent_at: string | null;
}
export interface WorkStatus {
  available: Record<Provider, boolean>;
  connections: { provider: Provider; team_name: string | null; account_name: string | null; synced_at: string | null }[];
  redirect_uri: string;
}

export const PROVIDER_LABEL: Record<Provider, string> = { slack: 'Slack', teams: 'Microsoft Teams' };

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('work', { body });
  if (error) throw new Error("Couldn't reach Authentic. Try again in a moment.");
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export const workStatus = () => call<WorkStatus>({ action: 'status' });
export const syncWork = () => call<{ pulled: number; urgent: number; drafted: number; problems: string[] }>({ action: 'sync' });
export const redraft = (id: string, note?: string) => call<{ draft: string }>({ action: 'redraft', id, note });
// Only called from a tap on Send.
export const sendReply = (id: string, text: string) => call<{ ok: true }>({ action: 'send', id, text });
export const disconnect = (provider: Provider) => call<{ ok: true }>({ action: 'disconnect', provider });

// Sign in to Slack / Teams. On the web the page goes to the sign-in and comes back here;
// on iPhone it opens the browser and comes back to the app (authentic://work).
export async function connect(provider: Provider) {
  const back = Platform.OS === 'web' && typeof window !== 'undefined'
    ? `${window.location.origin}${window.location.pathname}`
    : ExpoLinking.createURL('work');
  const { url } = await call<{ url: string }>({ action: 'connect', provider, return_to: back });
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.assign(url);
  else await Linking.openURL(url);
}

export async function listThreads(): Promise<WorkThread[]> {
  const { data, error } = await supabase.from('work_threads').select('*')
    .order('urgent', { ascending: false }).order('last_at', { ascending: false }).limit(150);
  if (error) throw new Error(error.message);
  return (data ?? []) as WorkThread[];
}

export async function setStatus(id: string, status: WorkThread['status']) {
  const { error } = await supabase.from('work_threads').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function saveDraft(id: string, draft: string) {
  await supabase.from('work_threads').update({ draft, updated_at: new Date().toISOString() }).eq('id', id);
}

export function ago(iso: string | null) {
  if (!iso) return '';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.round(m / 60)}h`;
  return `${Math.round(m / 1440)}d`;
}
