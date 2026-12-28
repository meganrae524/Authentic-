// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Catches the app's own start-up errors so a bad build shows what went wrong (and keeps it for next time)
// instead of closing at once with no explanation. Must be the FIRST import in the root layout.

// Install the handler FIRST, before anything else loads, so an error while the app is starting is caught too.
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
    // Only take over the screen for a fatal one:
    // a small hiccup (a failed request, a bad tap) shouldn't throw you out of the app.
    if (!fatal) { console.warn(text); return; }
    try { localStorage.setItem(KEY, text); } catch { /* ignore */ }
    current = text;
    listeners.forEach((l) => l(text));
    // Swallow the fatal error instead of closing the app, so the message can be read.
  });
}
// Storage for the saved message (after the handler, so a problem loading it can't stop the handler existing).
try { require('expo-sqlite/localStorage/install'); } catch { /* ignore: the message just isn't saved */ }

// ---- Web only: a page left open across an update ----
// Every update gives the app's files new names and removes the old ones. A page that was open during one asks for a file
// that's gone ("Loading module ... failed"). That isn't a bug: loading the page again fixes it, so do that on its own.
const RELOAD_KEY = 'authentic.staleReloadAt';
export function isStaleBundle(text: string | null | undefined): boolean {
  return !!text && /Loading module .* failed|Loading chunk .* failed|ChunkLoadError|Importing a module script failed|Failed to fetch dynamically imported module|error loading dynamically imported module/i.test(text);
}
/** Reload the page to pick up the newest version. Once per minute at most, so it can never loop. Returns true if it reloaded. */
export function reloadForNewVersion(force = false): boolean {
  try {
    if (typeof window === 'undefined' || !window.location?.reload) return false;
    const last = Number(localStorage.getItem(RELOAD_KEY) || 0);
    if (!force && Date.now() - last < 60_000) return false;
    localStorage.setItem(RELOAD_KEY, String(Date.now()));
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    window.location.reload();
    return true;
  } catch { return false; }
}
try {
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('unhandledrejection', (ev: PromiseRejectionEvent) => {
      const r = ev.reason as { message?: string } | string | undefined;
      if (isStaleBundle(typeof r === 'string' ? r : r?.message)) reloadForNewVersion();
    });
  }
} catch { /* ignore */ }
