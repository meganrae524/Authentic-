// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Decides when the setup guide (with the color picker) opens.
// It opens once for every account, the first time that account signs in on any device,
// even if someone else already finished setup on this phone. Finishing or skipping it is
// saved to the account, so it doesn't come back on a new device either.
import { supabase } from './supabase';
import { prefs } from './localPrefs';

// Accounts made before per-account setup existed already went through it on their device.
const PER_ACCOUNT_SINCE = Date.parse('2026-12-10T00:00:00Z');

export async function needsSetup(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return !prefs.setupDone();
  if (user.user_metadata?.setup_done) return false;
  if (prefs.setupDoneFor(user.id)) return false;
  const created = Date.parse(user.created_at ?? '');
  if (prefs.setupDone() && created && created < PER_ACCOUNT_SINCE) return false;
  return true;
}

export function markSetupDone() {
  prefs.setSetupDone(true);
  supabase.auth.getSession().then(({ data }) => {
    const id = data.session?.user?.id;
    if (!id) return;
    prefs.setSetupDoneFor(id);
    supabase.auth.updateUser({ data: { setup_done: true } }).catch(() => {});
  }).catch(() => {});
}
