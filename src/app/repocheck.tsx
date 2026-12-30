// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Repo visibility checker: type a GitHub repo, see whether the world can see it.
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { checkRepo, type RepoVisibility } from '@/lib/repoCheck';

export default function RepoCheck() {
  const { theme } = useTheme();
  const [repo, setRepo] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RepoVisibility | null>(null);
  const [error, setError] = useState('');

  const run = async () => {
    setBusy(true); setError(''); setResult(null);
    try { setResult(await checkRepo(repo)); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 }}>
        <Text style={{ color: theme.text, ...display(28) }}>Repo visibility</Text>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.text, fontSize: 16 }}>✕</Text>
        </Pressable>
      </View>
      <View style={{ padding: 18, gap: 12, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <Text style={{ color: theme.muted, fontSize: 14 }}>Paste a GitHub link or type owner/repo to see if anyone can see it.</Text>
        <TextInput value={repo} onChangeText={setRepo} onSubmitEditing={run} placeholder="owner/repo" placeholderTextColor={theme.muted}
          autoCapitalize="none" autoCorrect={false} returnKeyType="go"
          style={{ color: theme.text, fontSize: 16, backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 14, paddingVertical: 12 }} />
        <Pressable onPress={run} disabled={busy || !repo.trim()} accessibilityRole="button"
          style={{ alignItems: 'center', padding: 12, borderRadius: 12, backgroundColor: theme.accent, opacity: busy || !repo.trim() ? 0.5 : 1 }}>
          {busy ? <ActivityIndicator color={theme.onAccent} /> : <Text style={{ color: theme.onAccent, fontWeight: '600' }}>Check</Text>}
        </Pressable>
        {error ? <Text style={{ color: '#F0A3A3', fontSize: 14 }}>{error}</Text> : null}
        {result?.kind === 'public' ? (
          <Text style={{ color: theme.text, fontSize: 16 }}>{result.fullName} is PUBLIC. Anyone can see it{result.archived ? ' (archived)' : ''}.{result.description ? `\n\n${result.description}` : ''}</Text>
        ) : null}
        {result?.kind === 'hidden' ? (
          <Text style={{ color: theme.text, fontSize: 16 }}>{`${result.fullName} isn't visible to the public. It's either private or doesn't exist. GitHub gives the same answer for both.`}</Text>
        ) : null}
        {result?.kind === 'limited' ? <Text style={{ color: theme.text, fontSize: 16 }}>GitHub is asking to slow down. Try again in a minute.</Text> : null}
      </View>
    </SafeAreaView>
  );
}
