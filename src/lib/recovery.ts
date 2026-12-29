// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Forgot password: send the reset email, and turn the link in that email back into a temporary sign-in
// so the person can choose a new password.
import { Linking, Platform } from 'react-native';
import { supabase } from './supabase';

/** Where the email link should come back to: the web app's own address, or the app's authentic:// link on a phone. */
function redirectUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
    return window.location.origin + window.location.pathname;
  }
  return 'authentic://reset-password';
}

/** Email a reset link. Returns null on success or a readable reason. */
export async function sendPasswordReset(email: string): Promise<string | null> {
  const e = email.trim();
  if (!e) return 'Type your email first.';
  const { error } = await supabase.auth.resetPasswordForEmail(e, { redirectTo: redirectUrl() });
  return error ? error.message : null;
}

export type RecoveryResult = { ok: true } | { ok: false; reason: string } | null;

/** If this address is a reset link, sign in with it and return the result; otherwise null. */
export async function handleRecoveryUrl(url: string | null | undefined): Promise<RecoveryResult> {
  if (!url) return null;
  const i = url.indexOf('#');
  const q = url.indexOf('?');
  const parts = [i >= 0 ? url.slice(i + 1) : '', q >= 0 ? url.slice(q + 1, i >= 0 && i > q ? i : undefined) : ''];
  const p = new URLSearchParams(parts.filter(Boolean).join('&'));
  if (p.get('error_code') || (p.get('error') && p.get('type') !== 'recovery')) {
    if (!p.get('error_code') && !p.get('error_description')) return null;
    return { ok: false, reason: 'That reset link has expired or was already used. Ask for a new one.' };
  }
  if (p.get('type') !== 'recovery') return null;
  const access_token = p.get('access_token');
  const refresh_token = p.get('refresh_token');
  if (!access_token || !refresh_token) return null;
  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  if (error) return { ok: false, reason: 'That reset link did not work. Ask for a new one.' };
  return { ok: true };
}

/** Run once at start-up on the web (clean the address bar) and listen for links on a phone. */
export function listenForRecovery(onResult: (r: Exclude<RecoveryResult, null>) => void): () => void {
  const deliver = async (url: string | null | undefined) => {
    const r = await handleRecoveryUrl(url);
    if (r) onResult(r);
  };
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location) {
      const href = window.location.href;
      deliver(href).then(() => {
        try {
          if (/type=recovery|error_code=/.test(href)) window.history.replaceState(null, '', window.location.origin + window.location.pathname);
        } catch { /* ignore */ }
      });
    }
    return () => {};
  }
  Linking.getInitialURL().then(deliver).catch(() => {});
  const sub = Linking.addEventListener('url', (e) => { deliver(e.url); });
  return () => sub.remove();
}
