// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Email: Gmail and Outlook, read-only. Authentic flags what's urgent and drafts replies you can copy.
// It never sends or changes anything in your mailbox. The work happens on the server (supabase/functions/mail).
import { Linking, Platform } from 'react-native';
import * as ExpoLinking from 'expo-linking';
import { supabase } from './supabase';

export type MailProvider = 'gmail' | 'outlook';
export const MAIL_LABEL: Record<MailProvider, string> = { gmail: 'Gmail', outlook: 'Outlook' };
export interface MailItem { id: string; provider: MailProvider; from: string; subject: string; snippet: string; at: string; link: string; summary: string | null; urgent: boolean; needs_reply: boolean; draft: string | null }
export interface MailStatus { available: Record<MailProvider, boolean>; connections: { provider: MailProvider; account_email: string | null }[]; redirect_uri: string }

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('mail', { body });
  if (error) throw new Error("Couldn't reach Authentic. Try again in a moment.");
  if (data?.error) throw new Error(data.error);
  return data as T;
}
export const mailStatus = () => call<MailStatus>({ action: 'status' });
export const mailInbox = () => call<{ mails: MailItem[]; problems: string[] }>({ action: 'inbox' });
export const mailDisconnect = (provider: MailProvider) => call<{ ok: true }>({ action: 'disconnect', provider });
export const mailAutoReply = (provider: MailProvider, id: string) => call<{ ok: true; sent: boolean }>({ action: 'auto_reply', provider, id });

export async function mailConnect(provider: MailProvider) {
  const back = Platform.OS === 'web' && typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : ExpoLinking.createURL('mail');
  const { url } = await call<{ url: string }>({ action: 'connect', provider, return_to: back });
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.assign(url);
  else await Linking.openURL(url);
}
