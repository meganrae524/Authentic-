// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Know yourself: free quick tests that run on the phone (no AI). Results become memories in the You tab.
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { addMemory } from '@/lib/memories';
import { score, TESTS, type Test } from '@/lib/knowTests';

export default function Know() {
  const { theme } = useTheme();
  const [test, setTest] = useState<Test | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [done, setDone] = useState<{ headline: string; saved: boolean } | null>(null);
  const [err, setErr] = useState('');

  const reset = () => { setTest(null); setPicks([]); setDone(null); setErr(''); };
  const pick = async (key: string) => {
    if (!test) return;
    const next = [...picks, key];
    if (next.length < test.questions.length) { setPicks(next); return; }
    const r = score(test, next);
    let saved = false;
    try { await addMemory(r.memory, 'personality'); saved = true; } catch { setErr("Couldn't save to your profile. Check your connection."); }
    setDone({ headline: r.headline, saved });
  };

  const card = { backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 14 } as const;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 }}>
        <Text style={{ color: theme.text, ...display(28) }}>Know yourself</Text>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.text, fontSize: 16 }}>✕</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 12, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        {!test ? (
          <>
            <Text style={{ color: theme.muted, fontSize: 14 }}>Free and private. Each result is saved to your profile so Authentic answers the way you need to hear it. These are short, for-fun forms, not clinical tests. Takes about a minute.</Text>
            {TESTS.map((t) => (
              <Pressable key={t.id} onPress={() => setTest(t)} accessibilityRole="button" style={card}>
                <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>{t.title}</Text>
                <Text style={{ color: theme.muted, fontSize: 14, marginTop: 2 }}>{t.blurb}</Text>
              </Pressable>
            ))}
          </>
        ) : done ? (
          <View style={{ gap: 12 }}>
            <Text style={{ color: theme.muted, fontSize: 14 }}>{test.title}</Text>
            <Text style={{ color: theme.text, ...display(26) }}>{done.headline}</Text>
            <Text style={{ color: theme.soft, fontSize: 15 }}>{done.saved ? 'Saved to your profile (You tab → About you).' : err}</Text>
            <Pressable onPress={reset} accessibilityRole="button" style={{ alignItems: 'center', padding: 12, borderRadius: 12, backgroundColor: theme.accent }}>
              <Text style={{ color: theme.onAccent, fontWeight: '600' }}>Another test</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            <Text style={{ color: theme.muted, fontSize: 14 }}>{test.title} · {picks.length + 1} of {test.questions.length}</Text>
            <Text style={{ color: theme.text, fontSize: 19, fontWeight: '600' }}>{test.questions[picks.length].q}</Text>
            {test.questions[picks.length].options.map((o) => (
              <Pressable key={o.text} onPress={() => pick(o.key)} accessibilityRole="button" style={card}>
                <Text style={{ color: theme.text, fontSize: 16 }}>{o.text}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
