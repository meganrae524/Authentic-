// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { useFonts, PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display';
import { Lora_400Regular } from '@expo-google-fonts/lora';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';
import { supabase, DEMO } from '@/lib/supabase';
import { ThemeProvider, useTheme } from '@/lib/theme';
import SignIn from '@/components/SignIn';
import { LockGate } from '@/components/LockGate';
import { AiConsentGate } from '@/components/AiConsentGate';
import { SpaceProvider } from '@/lib/spaceContext';


export default function RootLayout() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  // The serif used in the Authentic logo (same look as the app icon).
  // Lora: the reading serif for Authentic's answers.
  const [fontsLoaded, fontError] = useFonts({ PlayfairDisplay_700Bold, Lora_400Regular });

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
        <Shell ready={(ready || DEMO) && (fontsLoaded || !!fontError)} signedIn={!!session || (DEMO && !previewSignIn())} />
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
          <AiConsentGate>
          <SpaceProvider>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
              <Stack.Screen name="menu" options={{ presentation: 'modal' }} />
              <Stack.Screen name="stock/[symbol]" />
              <Stack.Screen name="leads" />
              <Stack.Screen name="replies" />
              <Stack.Screen name="osint" />
              <Stack.Screen name="work" />
              <Stack.Screen name="workspace" />
              <Stack.Screen name="import" />
              <Stack.Screen name="command" />
              <Stack.Screen name="buildlist" />
              <Stack.Screen name="repocheck" />
              <Stack.Screen name="know" />
              <Stack.Screen name="day" />
              <Stack.Screen name="setup" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
            </Stack>
          </SpaceProvider>
          </AiConsentGate>
        </LockGate>
      ) : (
        <SignIn />
      )}
    </>
  );
}

// Preview builds only: ?signin=1 shows the sign-in screen for screenshots.
function previewSignIn() {
  return typeof window !== 'undefined' && !!window.location && new URLSearchParams(window.location.search).has('signin');
}
