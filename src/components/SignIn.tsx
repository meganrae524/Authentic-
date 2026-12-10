// Email + password sign-in / sign-up. One screen, no friction.
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { Wordmark } from '@/components/Wordmark';
import { AccentFill, Backdrop } from '@/components/Backdrop';

export default function SignIn() {
  const { theme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [focus, setFocus] = useState<'email' | 'pw' | null>(null);

  const go = async () => {
    if (!email.trim() || password.length < 6) {
      setMsg('Enter your email and a password of at least 6 characters.');
      return;
    }
    setBusy(true);
    setMsg(null);
    const { error } =
      mode === 'in'
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({ email: email.trim(), password });
    setBusy(false);
    if (error) setMsg(error.message);
    else if (mode === 'up') setMsg('Check your email to confirm, then sign in.');
  };

  const field = (on: boolean) => ({
    backgroundColor: on ? theme.raised : theme.surface, color: theme.text, borderRadius: 16, borderWidth: 1,
    borderColor: on ? theme.accent : theme.edge, paddingHorizontal: 18, paddingVertical: 16, fontSize: 16,
  }) as const;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <Backdrop />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 28 }} keyboardShouldPersistTaps="handled">
          <View style={{ maxWidth: 420, width: '100%', alignSelf: 'center' }}>
            <View style={{ alignItems: 'center', marginBottom: 34 }}>
              <Wordmark size={54} center />
            </View>
            <Text style={{ color: theme.text, ...display(28), textAlign: 'center', marginBottom: 10 }}>AI built around how you think.</Text>
            <Text style={{ color: theme.muted, fontSize: 15, lineHeight: 22, textAlign: 'center', marginBottom: 30 }}>
              Ask anything, write, code, research the web, talk out loud, share photos and files. Authentic learns how your brain works and answers the way you need to hear it.
            </Text>

            <View style={{
              backgroundColor: 'rgba(0,0,0,0.18)', borderRadius: 24, padding: 18, gap: 12,
              borderWidth: 1, borderColor: theme.edge,
              shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: 12 },
            }}>
              <TextInput style={field(focus === 'email')} placeholder="you@email.com" placeholderTextColor={theme.muted}
                autoCapitalize="none" autoComplete="email" textContentType="emailAddress" keyboardType="email-address"
                value={email} onChangeText={setEmail} onFocus={() => setFocus('email')} onBlur={() => setFocus(null)} />
              <TextInput style={field(focus === 'pw')} placeholder="Password" placeholderTextColor={theme.muted} secureTextEntry
                textContentType={mode === 'in' ? 'password' : 'newPassword'}
                value={password} onChangeText={setPassword} returnKeyType="go" onSubmitEditing={go}
                onFocus={() => setFocus('pw')} onBlur={() => setFocus(null)} />
              {msg && <Text style={{ color: theme.soft, fontSize: 14, lineHeight: 20 }}>{msg}</Text>}
              <Pressable
                onPress={go}
                accessibilityRole="button"
                style={({ pressed }) => ({
                  borderRadius: 16, paddingVertical: 17, alignItems: 'center', marginTop: 4,
                  backgroundColor: theme.accent, borderWidth: 1, borderColor: theme.accentRing,
                  shadowColor: theme.accent, shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 6 },
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                })}
              >
                <AccentFill radius={16} />
                {busy ? <ActivityIndicator color={theme.onAccent} /> : (
                  <Text style={{ color: theme.onAccent, fontSize: 17, fontWeight: '700', letterSpacing: 0.3 }}>{mode === 'in' ? 'Sign in' : 'Create account'}</Text>
                )}
              </Pressable>
            </View>

            <Pressable onPress={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null); }} accessibilityRole="button" style={{ alignItems: 'center', paddingVertical: 18 }}>
              <Text style={{ color: theme.muted, fontSize: 15 }}>
                {mode === 'in' ? 'New here? ' : 'Have an account? '}
                <Text style={{ color: theme.accent, fontWeight: '600' }}>{mode === 'in' ? 'Create an account' : 'Sign in'}</Text>
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
