// Email + password sign-in / sign-up. One screen, no friction.
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';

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
    const { error } =
      mode === 'in'
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({ email: email.trim(), password });
    setBusy(false);
    if (error) setMsg(error.message);
    else if (mode === 'up') setMsg('Check your email to confirm, then sign in.');
  };

  const field = {
    backgroundColor: theme.surface, color: theme.text, borderRadius: 14, borderWidth: 1,
    borderColor: theme.border, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16,
  } as const;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
        <View style={{ maxWidth: 420, width: '100%', alignSelf: 'center', gap: 12 }}>
          <Text style={{ color: theme.text, fontSize: 34, fontWeight: '600', fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }) }}>
            Authentic
          </Text>
          <Text style={{ color: theme.muted, fontSize: 16, marginBottom: 16 }}>Your life, understood.</Text>
          <TextInput style={field} placeholder="you@email.com" placeholderTextColor={theme.muted} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
          <TextInput style={field} placeholder="Password" placeholderTextColor={theme.muted} secureTextEntry value={password} onChangeText={setPassword} />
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
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
