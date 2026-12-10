// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Lead agents: find businesses, write each one a personal email, send from your own mail app, track replies.
import { Linking } from 'react-native';
import 'expo-sqlite/localStorage/install';
import { supabase } from './supabase';

export type LeadStatus = 'found' | 'drafted' | 'sent' | 'replied' | 'booked' | 'not_interested';
export interface Lead {
  id: string; campaign: string; business: string; city: string | null; website: string | null;
  email: string | null; phone: string | null; hook: string | null; subject: string | null; draft: string | null;
  status: LeadStatus; sent_at: string | null; created_at: string;
}

export const STATUS_LABEL: Record<LeadStatus, string> = {
  found: 'Found', drafted: 'Ready', sent: 'Sent', replied: 'Replied', booked: 'Booked', not_interested: 'Not interested',
};

// What you're pitching. Saved on this device.
export interface Offer { who: string; where: string; offer: string; senderName: string; address: string; phone: string }
const KEY = 'authentic.leadOffer';
export const DEFAULT_OFFER: Offer = {
  who: 'independent used car dealerships',
  where: 'Marietta, GA',
  offer:
    'I built an AI assistant for independent dealers that texts back every internet lead within 60 seconds, day or night, in English or Spanish, answers questions about the cars on the lot, and books test drives on your calendar. It follows up for 30 days so leads don\'t go cold. $299/month, no contract, and I\'ll set it up free for a 2-week trial so you can see the appointments it books before you pay anything. I ran operations at a dealership, so I built it around how a small lot actually works.',
  senderName: 'Megan',
  address: '',
  phone: '',
};
export function loadOffer(): Offer {
  try { return { ...DEFAULT_OFFER, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return DEFAULT_OFFER; }
}
export function saveOffer(o: Offer) {
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* ignore */ }
}

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('leads', { body });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  return data;
}

export const findLeads = (who: string, where: string, count: number) =>
  call({ action: 'find', who, where, count }) as Promise<{ found: number; added: number; withEmail: number; cost: number }>;

export const draftEmails = (ids: string[], o: Offer) =>
  call({ action: 'draft', ids, offer: o.offer, senderName: o.senderName, address: o.address, phone: o.phone }) as Promise<{ drafted: number; cost: number }>;

export async function listLeads(): Promise<Lead[]> {
  const { data, error } = await supabase.from('leads').select('*').order('created_at', { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []) as Lead[];
}

export async function setStatus(id: string, status: LeadStatus) {
  const patch: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
  if (status === 'sent') patch.sent_at = new Date().toISOString();
  const { error } = await supabase.from('leads').update(patch).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteLead(id: string) {
  const { error } = await supabase.from('leads').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// Opens your mail app with the email filled in. You read it and tap Send.
export async function openEmail(l: Lead) {
  if (!l.email || !l.draft) return false;
  const q = `subject=${encodeURIComponent(l.subject ?? '')}&body=${encodeURIComponent(l.draft)}`;
  await Linking.openURL(`mailto:${l.email}?${q}`);
  return true;
}
