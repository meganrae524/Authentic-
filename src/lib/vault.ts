// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Vault: important documents and medical records, behind Face ID (iPhone/Android) or a PIN (web).
import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as LocalAuthentication from 'expo-local-authentication';
import { readAsStringAsync } from 'expo-file-system/legacy';
import { base64ToBytes } from './attach';
import { DEMO, supabase } from './supabase';

export const KINDS = [
  { key: 'document', label: 'Documents' },
  { key: 'medical', label: 'Medical' },
  { key: 'insurance', label: 'Insurance' },
  { key: 'id', label: 'IDs' },
  { key: 'other', label: 'Other' },
] as const;
export type VaultKind = (typeof KINDS)[number]['key'];
export type VaultItem = { id: string; kind: VaultKind; title: string; notes: string | null; file_path: string | null; file_name: string | null; created_at: string };

const MAX_BYTES = 15 * 1024 * 1024;

export async function listItems(): Promise<VaultItem[]> {
  if (DEMO) return [];
  const { data, error } = await supabase.from('vault_items').select('id, kind, title, notes, file_path, file_name, created_at').order('created_at', { ascending: false }).limit(500);
  if (error) throw error;
  return (data ?? []) as VaultItem[];
}

export type Picked = { name: string; type: string; bytes: Uint8Array } | null;

export async function pickVaultFile(): Promise<Picked> {
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (r.canceled || !r.assets?.[0]) return null;
  const a = r.assets[0];
  if (a.size && a.size > MAX_BYTES) throw new Error('That file is over 15 MB.');
  let bytes: Uint8Array;
  if (Platform.OS === 'web') bytes = new Uint8Array(await (a.file ?? (await (await fetch(a.uri)).blob())).arrayBuffer());
  else bytes = base64ToBytes(await readAsStringAsync(a.uri, { encoding: 'base64' }));
  if (bytes.length > MAX_BYTES) throw new Error('That file is over 15 MB.');
  return { name: a.name, type: a.mimeType || 'application/octet-stream', bytes };
}

export async function addItem(kind: VaultKind, title: string, notes: string, file: Picked): Promise<void> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('Sign in first.');
  let file_path: string | null = null;
  if (file) {
    const safe = file.name.replace(/[^A-Za-z0-9._-]/g, '_');
    file_path = `${u.user.id}/${Date.now()}-${safe}`;
    const { error } = await supabase.storage.from('vault').upload(file_path, file.bytes, { contentType: file.type, upsert: false });
    if (error) throw error;
  }
  const { error } = await supabase.from('vault_items').insert({ kind, title: title.trim(), notes: notes.trim() || null, file_path, file_name: file?.name ?? null });
  if (error) {
    if (file_path) await supabase.storage.from('vault').remove([file_path]);
    throw error;
  }
}

export async function openItem(i: VaultItem): Promise<string | null> {
  if (!i.file_path) return null;
  const { data, error } = await supabase.storage.from('vault').createSignedUrl(i.file_path, 120);
  if (error) throw error;
  return data.signedUrl;
}

export async function removeItem(i: VaultItem): Promise<void> {
  if (i.file_path) await supabase.storage.from('vault').remove([i.file_path]);
  const { error } = await supabase.from('vault_items').delete().eq('id', i.id);
  if (error) throw error;
}

// ---- The lock ----
/** iPhone/Android: Face ID (or the device passcode). Returns false if cancelled or the device has no lock set up. */
export async function unlockNative(): Promise<{ ok: boolean; reason?: string }> {
  const hw = await LocalAuthentication.hasHardwareAsync();
  const enrolled = hw && (await LocalAuthentication.isEnrolledAsync());
  if (!enrolled) return { ok: false, reason: 'Set up Face ID or a passcode on this device to open your Vault.' };
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Open your Vault' });
  return { ok: r.success };
}

// Web has no Face ID, so the Vault uses a PIN that stays on this browser (stored as a salted hash).
const PIN_KEY = 'authentic.vaultPin';
async function hash(pin: string, salt: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${pin}`));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
export const hasPin = () => typeof localStorage !== 'undefined' && !!localStorage.getItem(PIN_KEY);
export async function setPin(pin: string) {
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(8))).map((b) => b.toString(16).padStart(2, '0')).join('');
  localStorage.setItem(PIN_KEY, JSON.stringify({ salt, h: await hash(pin, salt) }));
}
export async function checkPin(pin: string): Promise<boolean> {
  try {
    const { salt, h } = JSON.parse(localStorage.getItem(PIN_KEY) ?? '');
    return (await hash(pin, salt)) === h;
  } catch { return false; }
}
