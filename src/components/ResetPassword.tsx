// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Shown after tapping the link in a "reset your password" email: choose a new password.
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import { Wordmark } from '@/components/Wordmark';

export default function ResetPassword({ onDone }: { onDone: () => void }) {
  const { theme } = useTheme();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const save = async () => {
    if (pw.length < 6) return setMsg('Use at least 6 characters.');
    if (pw !== pw2) return setMsg('Those two passwords do not match.');
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) setMsg(error.message);
    else onDone();
  };

  const field = {
    backgroundColor: theme.surface, color: theme.text, borderRadius: 14, borderWidth: 1,
    borderColor: theme.border, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16,
  } as const;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
        <View style={{ maxWidth: 420, width: '100%', alignSelf: 'center', gap: 12 }}>
          <Wordmark size={40} center />
          <Text style={{ color: theme.text, fontSize: 22, fontWeight: '700', textAlign: 'center', marginTop: 20 }}>Choose a new password</Text>
          <TextInput style={field} placeholder="New password" placeholderTextColor={theme.muted} secureTextEntry value={pw} onChangeText={setPw} />
          <TextInput style={field} placeholder="Type it again" placeholderTextColor={theme.muted} secureTextEntry value={pw2} onChangeText={setPw2} returnKeyType="go" onSubmitEditing={save} />
          {msg && <Text style={{ color: theme.accent, fontSize: 14, lineHeight: 20 }}>{msg}</Text>}
          <Pressable onPress={save} accessibilityRole="button" style={{ backgroundColor: theme.accent, borderRadius: 14, paddingVertical: 15, alignItems: 'center', borderWidth: 1, borderColor: theme.accentRing }}>
            {busy ? <ActivityIndicator color={theme.onAccent} /> : <Text style={{ color: theme.onAccent, fontSize: 16, fontWeight: '700' }}>Save new password</Text>}
          </Pressable>
          <Pressable onPress={() => { supabase.auth.signOut(); onDone(); }} style={{ alignItems: 'center', paddingVertical: 8 }}>
            <Text style={{ color: theme.muted, fontSize: 14 }}>Cancel</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
