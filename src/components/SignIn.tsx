// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Email + password sign-in / sign-up. One screen, no friction.
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import { Wordmark } from '@/components/Wordmark';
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
      setMsg('Enter your email and a password of at least 6 characters.');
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
    backgroundColor: theme.surface, color: theme.text, borderRadius: 14, borderWidth: 1,
    borderColor: theme.border, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16,
  } as const;

  const serif = Platform.select({
    web: 'PlayfairDisplay_700Bold, "Playfair Display", Didot, "Bodoni 72", Georgia, serif',
    default: 'PlayfairDisplay_700Bold',
  });
  const promises = [
    ['Knows you', 'Your people, your history, how you like to hear things.'],
    ['Sounds like you', 'Drafts replies in your voice, not a robot\u2019s.'],
    ['Stays yours', 'Private to you. No ads, no selling your data.'],
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }} keyboardShouldPersistTaps="handled">
          <View style={{ maxWidth: 420, width: '100%', alignSelf: 'center' }}>
            <Wordmark size={46} center />
            <Text style={{ color: theme.text, fontFamily: serif, fontSize: 30, lineHeight: 37, textAlign: 'center', marginTop: 34 }}>
              The AI that actually knows you.
            </Text>
            <Text style={{ color: theme.soft, fontSize: 16, lineHeight: 24, textAlign: 'center', marginTop: 12 }}>
              Not a blank chatbot. Authentic learns your life and talks to you like someone who&apos;s been there the whole time.
            </Text>

            <View style={{ marginTop: 26, gap: 14 }}>
              {promises.map(([t, d]) => (
                <View key={t} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.accent, marginTop: 8 }} />
                  <Text style={{ flex: 1, color: theme.muted, fontSize: 15, lineHeight: 22 }}>
                    <Text style={{ color: theme.text, fontWeight: '600' }}>{t}. </Text>{d}
                  </Text>
                </View>
              ))}
            </View>

            <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 28 }} />

            <View style={{ gap: 12 }}>
              <TextInput style={field} placeholder="Email" placeholderTextColor={theme.muted} autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} />
              <TextInput style={field} placeholder="Password" placeholderTextColor={theme.muted} secureTextEntry value={password} onChangeText={setPassword} returnKeyType="go" onSubmitEditing={go} />
              {(msg || notice) && <Text style={{ color: theme.accent, fontSize: 14, lineHeight: 20 }}>{msg || notice}</Text>}
              <Pressable
                onPress={go}
                accessibilityRole="button"
                style={{ backgroundColor: theme.accent, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 4, borderWidth: 1, borderColor: theme.accentRing }}
              >
                {busy ? <ActivityIndicator color={theme.onAccent} /> : (
                  <Text style={{ color: theme.onAccent, fontSize: 16, fontWeight: '700' }}>{mode === 'in' ? 'Sign in' : 'Create my Authentic'}</Text>
                )}
              </Pressable>
              {mode === 'in' && (
                <Pressable onPress={forgot} accessibilityRole="button" style={{ alignItems: 'center', paddingVertical: 4 }}>
                  <Text style={{ color: theme.accent, fontSize: 14, fontWeight: '600' }}>Forgot password?</Text>
                </Pressable>
              )}
              <Pressable onPress={() => setMode(mode === 'in' ? 'up' : 'in')} style={{ alignItems: 'center', paddingVertical: 8 }}>
                <Text style={{ color: theme.muted, fontSize: 14 }}>
                  {mode === 'in' ? 'New here? ' : 'Already have one? '}
                  <Text style={{ color: theme.accent, fontWeight: '600' }}>{mode === 'in' ? 'Create an account' : 'Sign in'}</Text>
                </Text>
              </Pressable>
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
