// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// CRM: your Salesforce tasks, leads, opportunities and contacts, triaged. Read-only: nothing is ever written
// back to Salesforce. The work happens on the server (supabase/functions/salesforce).
import { Linking, Platform } from 'react-native';
import * as ExpoLinking from 'expo-linking';
import { supabase } from './supabase';

export type CrmKind = 'task' | 'lead' | 'opportunity' | 'contact';
export interface CrmRecord {
  id: string; kind: CrmKind; sf_id: string; title: string; subtitle: string | null; amount: number | null; stage: string | null;
  due_at: string | null; url: string | null; summary: string | null; next_step: string | null; urgent: boolean; urgent_why: string | null;
  status: 'open' | 'done';
}
export interface CrmStatus {
  available: boolean;
  connections: { org_name: string | null; account_name: string | null; synced_at: string | null }[];
  redirect_uri: string;
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('salesforce', { body });
  if (error) throw new Error("Couldn't reach Authentic. Try again in a moment.");
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export const crmStatus = () => call<CrmStatus>({ action: 'status' });
export const syncCrm = () => call<{ pulled: number; urgent: number; problems: string[] }>({ action: 'sync' });
export const markDone = (id: string) => call<{ ok: true }>({ action: 'done', id });
export const disconnectCrm = () => call<{ ok: true }>({ action: 'disconnect' });

export async function connectCrm(sandbox = false) {
  const back = Platform.OS === 'web' && typeof window !== 'undefined'
    ? `${window.location.origin}${window.location.pathname}`
    : ExpoLinking.createURL('crm');
  const { url } = await call<{ url: string }>({ action: 'connect', return_to: back, sandbox });
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.assign(url);
  else await Linking.openURL(url);
}

export async function listRecords(): Promise<CrmRecord[]> {
  const { data, error } = await supabase.from('crm_records').select('*').eq('status', 'open')
    .order('urgent', { ascending: false }).order('due_at', { ascending: true, nullsFirst: false }).limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as CrmRecord[];
}

export const KIND_LABEL: Record<CrmKind, string> = { task: 'Tasks', opportunity: 'Opportunities', lead: 'Leads', contact: 'Contacts' };
export const money = (n: number | null) => (n == null ? '' : `$${Math.round(n).toLocaleString('en-US')}`);
