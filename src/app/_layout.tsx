import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { ThemeProvider, useTheme } from '@/lib/theme';
import SignIn from '@/components/SignIn';
import { LockGate } from '@/components/LockGate';
import { SpaceProvider } from '@/lib/spaceContext';

// Demo mode (EXPO_PUBLIC_DEMO=1): skips sign-in and uses sample answers. For screenshots only.
const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';

export default function RootLayout() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider user={session?.user ?? null}>
        <Shell ready={ready || DEMO} signedIn={!!session || DEMO} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function Shell({ ready, signedIn }: { ready: boolean; signedIn: boolean }) {
  const { theme } = useTheme();
  if (!ready)
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  return (
    <>
      <StatusBar style="light" />
      {signedIn ? (
        <LockGate>
          <SpaceProvider>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
            </Stack>
          </SpaceProvider>
        </LockGate>
      ) : (
        <SignIn />
      )}
    </>
  );
}
