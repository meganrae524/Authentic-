// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Per-person switches (tester, neon). Set in the database for one email; the app only reads its own via my_flags().
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export type UserFlags = { tester?: boolean; neon?: boolean };

let cache: { uid: string; flags: UserFlags } | null = null;

export function clearUserFlagsCache() { cache = null; }

export function useUserFlags(): UserFlags {
  const [flags, setFlags] = useState<UserFlags>(cache?.flags ?? {});
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { data: u } = await supabase.auth.getUser();
        const uid = u.user?.id;
        if (!uid) { if (live) setFlags({}); return; }
        if (cache?.uid === uid) { if (live) setFlags(cache.flags); return; }
        const { data, error } = await supabase.rpc('my_flags');
        const f = !error && data && typeof data === 'object' ? (data as UserFlags) : {};
        cache = { uid, flags: f };
        if (live) setFlags(f);
      } catch { if (live) setFlags({}); }
    })();
    return () => { live = false; };
  }, []);
  return flags;
}
