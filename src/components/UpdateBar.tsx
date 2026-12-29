// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Phone updates: when the app opens or comes back to the front, look for a newer version, download it quietly,
// and show a small "Update ready" bar. One tap loads it. (Without this the new version only took effect on the
// second launch.) Does nothing on the web, in dev, or in a build without updates.
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/theme';

export function UpdateBar() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    let Updates: typeof import('expo-updates') | null = null;
    try { Updates = require('expo-updates'); } catch { return; }
    if (!Updates || !Updates.isEnabled) return;
    const U = Updates;
    const check = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        const r = await U.checkForUpdateAsync();
        if (r.isAvailable) { await U.fetchUpdateAsync(); setReady(true); }
      } catch { /* offline or no update: stay quiet */ }
      busy.current = false;
    };
    check();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check(); });
    return () => sub.remove();
  }, []);

  if (!ready) return null;
  const reload = async () => {
    try { // eslint-disable-next-line @typescript-eslint/no-require-imports
      await require('expo-updates').reloadAsync(); } catch { /* ignore */ }
  };
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 6, left: 0, right: 0, alignItems: 'center', zIndex: 50 }}>
      <Pressable onPress={reload} accessibilityRole="button" accessibilityLabel="Update ready, tap to refresh"
        style={{ backgroundColor: theme.accent, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999 }}>
        <Text style={{ color: theme.onAccent, fontSize: 14, fontWeight: '600' }}>Update ready · tap to refresh</Text>
      </Pressable>
    </View>
  );
}
