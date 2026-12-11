// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { sessionStorage } from './secureSession';

// Your Authentic Supabase project. These are the public, safe-to-share values
// (row-level security protects the data). Override with EXPO_PUBLIC_* in .env if needed.
export const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://fnjxtrlnvdahcpeqvxcg.supabase.co';
export const supabasePublishableKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_J9fPW8_9ot_mNXJWVnr7Vw_8RWW4XHO';

// Preview mode (sample data, no sign-in): only when asked for, e.g. for screenshots.
export const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    storage: sessionStorage, // Keychain on iPhone, see secureSession.ts
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Keep the sign-in fresh only while the app is open.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
