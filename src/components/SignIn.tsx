// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Email + password sign-in / sign-up. One screen, no friction.
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import { Wordmark } from '@/components/Wordmark';
import { PRIVACY_URL, TERMS_URL } from '@/lib/site';

export default function SignIn() {
  const { theme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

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

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
        <View style={{ maxWidth: 420, width: '100%', alignSelf: 'center', gap: 12 }}>
          <Wordmark size={52} />
          <Text style={{ color: theme.text, fontSize: 19, fontWeight: '600' }}>AI built around how you think.</Text>
          <Text style={{ color: theme.muted, fontSize: 15, lineHeight: 21, marginBottom: 16 }}>
            Ask anything, write, code, research the web, talk out loud, share photos and files. Authentic learns how your brain works and answers the way you need to hear it.
          </Text>
          <TextInput style={field} placeholder="you@email.com" placeholderTextColor={theme.muted} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
          <TextInput style={field} placeholder="Password" placeholderTextColor={theme.muted} secureTextEntry value={password} onChangeText={setPassword} returnKeyType="go" onSubmitEditing={go} />
          {msg && <Text style={{ color: theme.soft, fontSize: 14 }}>{msg}</Text>}
          <Pressable
            onPress={go}
            style={{ backgroundColor: theme.accent, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 6, borderWidth: 1, borderColor: theme.accentRing }}
          >
            {busy ? <ActivityIndicator color={theme.onAccent} /> : (
              <Text style={{ color: theme.onAccent, fontSize: 16, fontWeight: '600' }}>{mode === 'in' ? 'Sign in' : 'Create account'}</Text>
            )}
          </Pressable>
          <Pressable onPress={() => setMode(mode === 'in' ? 'up' : 'in')} style={{ alignItems: 'center', paddingVertical: 8 }}>
            <Text style={{ color: theme.muted, fontSize: 14 }}>
              {mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}
            </Text>
          </Pressable>
          <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 17, textAlign: 'center' }}>
            By continuing you agree to the{' '}
            <Text accessibilityRole="link" onPress={() => Linking.openURL(TERMS_URL)} style={{ color: theme.accent }}>Terms of Use</Text>
            {' '}and{' '}
            <Text accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_URL)} style={{ color: theme.accent }}>Privacy Policy</Text>.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
