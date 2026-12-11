// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Catches the app's own start-up errors so a bad build shows what went wrong (and keeps it for next time)
// instead of closing at once with no explanation. Must be the FIRST import in the root layout.
import 'expo-sqlite/localStorage/install';

const KEY = 'authentic.lastError';
let current: string | null = null;
const listeners = new Set<(m: string | null) => void>();

export function lastError(): string | null {
  try { return current ?? (typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null); } catch { return current; }
}
export function clearLastError() {
  current = null;
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  listeners.forEach((l) => l(null));
}
export function onCrash(cb: (m: string | null) => void) { listeners.add(cb); return () => { listeners.delete(cb); }; }

type EU = { getGlobalHandler?: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler?: (h: (e: unknown, fatal?: boolean) => void) => void };
const eu = (globalThis as unknown as { ErrorUtils?: EU }).ErrorUtils;
if (eu?.setGlobalHandler) {
  eu.setGlobalHandler((e, fatal) => {
    const err = e as { message?: string; stack?: string } | undefined;
    const text = `${fatal ? 'Fatal' : 'Error'}: ${err?.message ?? String(e)}\n${(err?.stack ?? '').split('\n').slice(0, 8).join('\n')}`.slice(0, 1500);
    current = text;
    try { localStorage.setItem(KEY, text); } catch { /* ignore */ }
    listeners.forEach((l) => l(text));
    // Swallow the error instead of closing the app, so the message below can be read.
  });
}
