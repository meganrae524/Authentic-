// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Email + password sign-in / sign-up. One screen, no friction.
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import { Wordmark } from '@/components/Wordmark';
import { Breathing } from '@/components/Feel';
import { PRIVACY_URL, TERMS_URL } from '@/lib/site';
import { sendPasswordReset } from '@/lib/recovery';
import { useRecoveryNotice } from '@/lib/recoveryNotice';

export default function SignIn() {
  const { theme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const notice = useRecoveryNotice();
  const forgot = async () => {
    setBusy(true);
    setMsg(null);
    const err = await sendPasswordReset(email);
    setBusy(false);
    setMsg(err ?? 'Check your email for a link to reset your password.');
  };

  const go = async () => {
    if (!email.trim() || password.length < 6) {
      setMsg('I need your email and a password of at least 6 characters to get you in.');
      return;
    }
    setBusy(true);
    setMsg(null);
    let { error } =
      mode === 'in'
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({ email: email.trim(), password });
    // No friction: after creating an account, go straight in. The project doesn't require email
    // confirmation, so signing in works right away. Only if it refuses do we mention the email.
    let needsConfirm = false;
    if (mode === 'up' && !error) {
      const again = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (again.error) needsConfirm = /confirm/i.test(again.error.message);
      else error = null;
      if (again.error && !needsConfirm) error = again.error;
    }
    setBusy(false);
    if (error) setMsg(error.message);
    else if (needsConfirm) setMsg('Check your email to confirm, then sign in.');
  };

  const field = {
    backgroundColor: theme.surface, color: theme.text, borderRadius: 18, borderWidth: 1,
    borderColor: theme.border, paddingHorizontal: 18, paddingVertical: 16, fontSize: 16,
  } as const;

  const serif = Platform.select({
    web: 'PlayfairDisplay_700Bold, "Playfair Display", Didot, "Bodoni 72", Georgia, serif',
    default: 'PlayfairDisplay_700Bold',
  });
  const signingIn = mode === 'in';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 28 }} keyboardShouldPersistTaps="handled">
          <View style={{ maxWidth: 400, width: '100%', alignSelf: 'center' }}>
            {/* A slow, warm halo that breathes: the first thing it does is feel calm, not corporate. */}
            <Breathing active style={{ alignItems: 'center', justifyContent: 'center', height: 150 }}>
              <View style={{ position: 'absolute', width: 150, height: 150, borderRadius: 75, backgroundColor: theme.accent, opacity: 0.07 }} />
              <View style={{ position: 'absolute', width: 106, height: 106, borderRadius: 53, backgroundColor: theme.accent, opacity: 0.12 }} />
              <View style={{ position: 'absolute', width: 66, height: 66, borderRadius: 33, backgroundColor: theme.accent, opacity: 0.2 }} />
              <Wordmark size={34} center />
            </Breathing>

            <Text style={{ color: theme.text, fontFamily: serif, fontSize: 32, lineHeight: 40, textAlign: 'center', marginTop: 18 }}>
              {signingIn ? 'Welcome back.' : 'Let\u2019s get to know each other.'}
            </Text>
            <Text style={{ color: theme.soft, fontSize: 16, lineHeight: 25, textAlign: 'center', marginTop: 12, opacity: 0.9 }}>
              {signingIn
                ? 'I\u2019ve been keeping everything right where you left it. Take your time.'
                : 'No forms about your feelings. Just an email and a password, and we\u2019ll go from there at your pace.'}
            </Text>

            <View style={{ marginTop: 30 }} />

            <View style={{ gap: 12 }}>
              <TextInput style={field} placeholder="Email" placeholderTextColor={theme.muted} autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} />
              <TextInput style={field} placeholder="Password" placeholderTextColor={theme.muted} secureTextEntry value={password} onChangeText={setPassword} returnKeyType="go" onSubmitEditing={go} />
              {(msg || notice) && <Text style={{ color: theme.accent, fontSize: 14, lineHeight: 20 }}>{msg || notice}</Text>}
              <Pressable
                onPress={go}
                accessibilityRole="button"
                style={{ backgroundColor: theme.accent, borderRadius: 999, paddingVertical: 16, alignItems: 'center', marginTop: 4, borderWidth: 1, borderColor: theme.accentRing }}
              >
                {busy ? <ActivityIndicator color={theme.onAccent} /> : (
                  <Text style={{ color: theme.onAccent, fontSize: 16, fontWeight: '700' }}>{mode === 'in' ? 'Come on in' : 'Create my Authentic'}</Text>
                )}
              </Pressable>
              {mode === 'in' && (
                <Pressable onPress={forgot} accessibilityRole="button" style={{ alignItems: 'center', paddingVertical: 4 }}>
                  <Text style={{ color: theme.accent, fontSize: 14, fontWeight: '600' }}>Forgot password?</Text>
                </Pressable>
              )}
              <Pressable onPress={() => setMode(mode === 'in' ? 'up' : 'in')} style={{ alignItems: 'center', paddingVertical: 8 }}>
                <Text style={{ color: theme.muted, fontSize: 14 }}>
                  {mode === 'in' ? 'First time here? ' : 'Already have one? '}
                  <Text style={{ color: theme.accent, fontWeight: '600' }}>{mode === 'in' ? 'Create an account' : 'Sign in'}</Text>
                </Text>
              </Pressable>
              <Text style={{ color: theme.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 10 }}>
                Private to you. Never ads, never sold.
              </Text>
              <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 17, textAlign: 'center' }}>
                By continuing you agree to the{' '}
                <Text accessibilityRole="link" onPress={() => Linking.openURL(TERMS_URL)} style={{ color: theme.accent }}>Terms of Use</Text>
                {' '}and{' '}
                <Text accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_URL)} style={{ color: theme.accent }}>Privacy Policy</Text>.
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
