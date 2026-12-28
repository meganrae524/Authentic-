// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// One-time invite links: https://…/?invite=CODE. The code is remembered through sign-up, then redeemed on the server.
import { supabase } from './supabase';

const KEY = 'authentic.invite';

/** Call once at start-up: keep a code from the link's address (web) and clean it out of the address bar. */
export function captureInviteFromUrl() {
  try {
    if (typeof window === 'undefined' || !window.location) return;
    const u = new URL(window.location.href);
    const code = u.searchParams.get('invite');
    if (!code) return;
    localStorage.setItem(KEY, code.trim());
    u.searchParams.delete('invite');
    window.history.replaceState(null, '', u.toString());
  } catch { /* ignore */ }
}

export function pendingInvite(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

/** Redeem a code (typed in, or remembered from the link). Returns null on success or the reason it failed. */
export async function redeemInvite(code: string): Promise<string | null> {
  const { error } = await supabase.rpc('redeem_invite', { code: code.trim() });
  if (error) return error.message || 'That invite code did not work.';
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  return null;
}

/** After sign-in: use a remembered code once. A bad or used code is dropped so it can't retry forever. */
export async function redeemPendingInvite(): Promise<boolean> {
  const code = pendingInvite();
  if (!code) return false;
  const err = await redeemInvite(code);
  if (err) { try { localStorage.removeItem(KEY); } catch { /* ignore */ } return false; }
  return true;
}
