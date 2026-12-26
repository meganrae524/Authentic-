// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Where the sign-in session (the access and refresh tokens) is kept.
// On iPhone/Android: the system Keychain/Keystore (expo-secure-store), not the plain SQLite file.
// On the web, or in an older app build that doesn't include the secure-store module yet: the old
// storage, so nothing breaks. Anything already saved in the old place moves to the Keychain the
// first time it's read, and is removed from the old place.
import 'expo-sqlite/localStorage/install';
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

type Secure = { getItemAsync(k: string): Promise<string | null>; setItemAsync(k: string, v: string): Promise<void>; deleteItemAsync(k: string): Promise<void> } | null;

let secure: Secure | undefined;
function store(): Secure {
  if (secure !== undefined) return secure;
  secure = null;
  if (Platform.OS !== 'web' && requireOptionalNativeModule('ExpoSecureStore')) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    try { secure = require('expo-secure-store') as Secure; } catch { secure = null; }
  }
  return secure;
}

// Keychain values are kept small, so a long session is split into pieces.
const CHUNK = 1800;
const key = (k: string, i: number) => `${k.replace(/[^A-Za-z0-9._-]/g, '_')}.${i}`;

async function readSecure(s: NonNullable<Secure>, k: string): Promise<string | null> {
  const count = await s.getItemAsync(key(k, 0));
  if (count == null) return null;
  const n = Number(count);
  let out = '';
  for (let i = 1; i <= n; i++) {
    const part = await s.getItemAsync(key(k, i));
    if (part == null) return null;
    out += part;
  }
  return out;
}

async function removeSecure(s: NonNullable<Secure>, k: string) {
  const count = await s.getItemAsync(key(k, 0));
  const n = count == null ? 0 : Number(count);
  for (let i = 1; i <= n; i++) await s.deleteItemAsync(key(k, i));
  await s.deleteItemAsync(key(k, 0));
}

export const sessionStorage = {
  async getItem(k: string): Promise<string | null> {
    const s = store();
    if (!s) return localStorage.getItem(k);
    // If the phone's secure storage misbehaves (some Android phones do), fall back to the plain one
    // instead of leaving the app stuck on the start-up screen.
    let v: string | null = null;
    try { v = await readSecure(s, k); } catch { v = null; }
    if (v != null) return v;
    const old = localStorage.getItem(k); // moves over once
    if (old != null) {
      try {
        await sessionStorage.setItem(k, old);
        localStorage.removeItem(k);
      } catch { /* keep it where it is */ }
    }
    return old;
  },
  async setItem(k: string, v: string): Promise<void> {
    const s = store();
    if (!s) { localStorage.setItem(k, v); return; }
    try {
      await removeSecure(s, k);
      const parts: string[] = [];
      for (let i = 0; i < v.length; i += CHUNK) parts.push(v.slice(i, i + CHUNK));
      for (let i = 0; i < parts.length; i++) await s.setItemAsync(key(k, i + 1), parts[i]);
      await s.setItemAsync(key(k, 0), String(parts.length));
      localStorage.removeItem(k);
    } catch {
      localStorage.setItem(k, v); // secure storage failed: still keep the sign-in
    }
  },
  async removeItem(k: string): Promise<void> {
    const s = store();
    if (s) { try { await removeSecure(s, k); } catch { /* ignore */ } }
    localStorage.removeItem(k);
  },
};
