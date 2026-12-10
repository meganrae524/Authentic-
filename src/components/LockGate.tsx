// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Face ID lock: asks for Face ID when the app opens and when you come back after a minute away.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, Pressable, Text, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { prefs } from '@/lib/localPrefs';
import { useTheme } from '@/lib/theme';
import { Wordmark } from '@/components/Wordmark';

const RELOCK_AFTER_MS = 60_000;

export function LockGate({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  const [locked, setLocked] = useState(Platform.OS !== 'web' && prefs.faceIdLock());
  const leftAt = useRef<number | null>(null);

  const unlock = useCallback(async () => {
    const hasHw = await LocalAuthentication.hasHardwareAsync();
    const enrolled = hasHw && (await LocalAuthentication.isEnrolledAsync());
    if (!enrolled) {
      setLocked(false); // no Face ID / passcode set up on this device: don't trap the user
      return;
    }
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock Authentic' });
    if (r.success) setLocked(false);
  }, []);

  // Show the lock screen first, then bring up Face ID a moment later.
  useEffect(() => {
    if (!locked) return;
    const t = setTimeout(unlock, 250);
    return () => clearTimeout(t);
  }, [locked, unlock]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') leftAt.current = Date.now();
      if (s === 'active' && leftAt.current && prefs.faceIdLock() && Platform.OS !== 'web') {
        if (Date.now() - leftAt.current > RELOCK_AFTER_MS) setLocked(true);
        leftAt.current = null;
      }
    });
    return () => sub.remove();
  }, []);

  if (!locked) return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
      <Wordmark size={44} center />
      <Text style={{ color: theme.muted, fontSize: 15 }}>Locked</Text>
      <Pressable
        onPress={unlock}
        style={{ backgroundColor: theme.accent, borderRadius: 14, paddingHorizontal: 28, paddingVertical: 13, borderWidth: 1, borderColor: theme.accentRing }}
      >
        <Text style={{ color: theme.onAccent, fontSize: 16, fontWeight: '600' }}>Unlock with Face ID</Text>
      </Pressable>
    </View>
  );
}
