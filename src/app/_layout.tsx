// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
import { clearLastError, isStaleBundle, lastError, onCrash, reloadForNewVersion } from '@/lib/crashGuard';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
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
import { UpdateBar } from '@/components/UpdateBar';
import { FounderNotes } from '@/components/FounderNotes';
import { captureInviteFromUrl, redeemPendingInvite } from '@/lib/invite';
import { clearUserFlagsCache } from '@/lib/userFlags';
import ResetPassword from '@/components/ResetPassword';
import { listenForRecovery } from '@/lib/recovery';
import { setRecoveryNotice } from '@/lib/recoveryNotice';

captureInviteFromUrl();


// A screen that throws while drawing used to be reported to iOS as a fatal error, which closed the whole app at launch with
// no message. Expo Router shows this instead (and lets you try again), so the app stays open and the error is readable.
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  return <ProblemScreen error={error} retry={retry} />;
}

// Same thing for errors in the providers and gates around the screens (the Expo Router one above only covers screens).
class RootBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (this.state.error) return <ProblemScreen error={this.state.error} retry={async () => this.setState({ error: null })} />;
    return this.props.children;
  }
}

function ProblemScreen({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  const text = `${error?.message ?? String(error)}\n${String(error?.stack ?? '').split('\n').slice(0, 10).join('\n')}`.slice(0, 1500);
  const stale = isStaleBundle(text);
  // A page left open during an update asks for files that are gone: load the page again instead of showing an error.
  useEffect(() => { if (stale) reloadForNewVersion(); }, [stale]);
  try { localStorage.setItem('authentic.lastError', text); } catch { /* ignore */ }
  return (
    <View style={{ flex: 1, backgroundColor: '#1d2216', padding: 24, paddingTop: 70 }}>
      <Text style={{ color: '#f2e6df', fontSize: 20, fontWeight: '600' }}>Authentic hit a problem</Text>
      <Text style={{ color: '#c9c3b8', fontSize: 14, marginTop: 8 }}>Take a screenshot of this and send it to us. Then tap Try again.</Text>
      <ScrollView style={{ marginTop: 16 }}><Text selectable style={{ color: '#f2e6df', fontSize: 12 }}>{text}</Text></ScrollView>
      <Pressable onPress={() => { clearLastError(); if (stale && reloadForNewVersion(true)) return; retry(); }} style={{ backgroundColor: '#e8b4b8', padding: 14, borderRadius: 12, alignItems: 'center', marginBottom: 30 }}>
        <Text style={{ color: '#1d2216', fontWeight: '600' }}>Try again</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  // The serif used in the Authentic logo (same look as the app icon).
  // Lora: the reading serif for Authentic's answers.
  const [fontsLoaded, fontError] = useFonts({ PlayfairDisplay_700Bold, Lora_400Regular });
  // Fonts that never finish loading must not hold the app on a blank screen either.
  const [fontWait, setFontWait] = useState(false);
  useEffect(() => { const t = setTimeout(() => setFontWait(true), 5000); return () => clearTimeout(t); }, []);

  // Opened from a "reset your password" email: ask for a new password before going into the app.
  const [recovering, setRecovering] = useState(false);
  useEffect(() => listenForRecovery((r) => {
    if (r.ok) { setRecoveryNotice(null); setRecovering(true); } else setRecoveryNotice(r.reason);
  }), []);

  const uid = session?.user?.id;
  useEffect(() => {
    if (!uid) return;
    redeemPendingInvite().then((ok) => { if (ok) clearUserFlagsCache(); }).catch(() => {});
  }, [uid]);

  useEffect(() => {
    // Never leave the app stuck on the start-up screen: if reading the saved sign-in fails or takes
    // too long, carry on to the sign-in screen.
    const giveUp = setTimeout(() => setReady(true), 5000);
    supabase.auth.getSession()
      .then(({ data }) => setSession(data.session))
      .catch(() => {})
      .finally(() => { clearTimeout(giveUp); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const [crash, setCrash] = useState<string | null>(() => lastError());
  useEffect(() => onCrash(setCrash), []);
  const crashStale = isStaleBundle(crash);
  useEffect(() => { if (crashStale) reloadForNewVersion(); }, [crashStale]);
  if (crash)
    return (
      <View style={{ flex: 1, backgroundColor: '#1d2216', padding: 24, paddingTop: 70 }}>
        <Text style={{ color: '#f2e6df', fontSize: 20, fontWeight: '600' }}>Authentic hit a problem</Text>
        <Text style={{ color: '#c9c3b8', fontSize: 14, marginTop: 8 }}>Take a screenshot of this and send it to us. Then tap Try again.</Text>
        <ScrollView style={{ marginTop: 16 }}><Text selectable style={{ color: '#f2e6df', fontSize: 12 }}>{crash}</Text></ScrollView>
        <Pressable onPress={() => { if (crashStale && reloadForNewVersion(true)) return; clearLastError(); }} style={{ backgroundColor: '#e8b4b8', padding: 14, borderRadius: 12, alignItems: 'center', marginBottom: 30 }}>
          <Text style={{ color: '#1d2216', fontWeight: '600' }}>Try again</Text>
        </Pressable>
      </View>
    );

  return (
    <RootBoundary>
      <SafeAreaProvider>
        <ThemeProvider user={session?.user ?? null}>
          {recovering ? <ResetPassword onDone={() => setRecovering(false)} /> : <Shell ready={(ready || DEMO) && (fontsLoaded || !!fontError || fontWait)} signedIn={!!session || (DEMO && !previewSignIn())} />}
        </ThemeProvider>
      </SafeAreaProvider>
    </RootBoundary>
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
              <Stack.Screen name="cheatsheets" />
              <Stack.Screen name="livemap" />
              <Stack.Screen name="work" />
              <Stack.Screen name="crm" />
              <Stack.Screen name="workspace" />
              <Stack.Screen name="import" />
              <Stack.Screen name="command" />
              <Stack.Screen name="buildlist" />
              <Stack.Screen name="repocheck" />
              <Stack.Screen name="know" />
              <Stack.Screen name="hub" />
              <Stack.Screen name="day" />
              <Stack.Screen name="mail" />
              <Stack.Screen name="health" />
              <Stack.Screen name="skydive" />
              <Stack.Screen name="podcast" />
              <Stack.Screen name="docs" />
              <Stack.Screen name="friends" />
              <Stack.Screen name="vault" />
              <Stack.Screen name="eway" />
              <Stack.Screen name="setup" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
            </Stack>
            <FounderNotes />
            <UpdateBar />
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
