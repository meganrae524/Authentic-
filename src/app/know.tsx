// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Know yourself: free quick tests that run on the phone (no AI). Results become memories in the You tab.
// Look: quiet and editorial (serif type, hairlines, lots of air), no boxes.
import { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { addMemory } from '@/lib/memories';
import { score, TESTS, type Test } from '@/lib/knowTests';

const serif = Platform.select({ ios: 'Georgia', default: 'serif' });
const label = { fontSize: 11, letterSpacing: 2, textTransform: 'uppercase' as const };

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

  const rule = { borderTopWidth: 1, borderTopColor: theme.border } as const;
  const q = test && !done ? test.questions[picks.length] : null;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 12, paddingBottom: 8 }}>
        <Text style={{ color: theme.muted, ...label }}>Know yourself</Text>
        <Pressable onPress={() => (test ? reset() : router.back())} hitSlop={12} accessibilityRole="button" accessibilityLabel={test ? 'Back' : 'Close'}>
          <Text style={{ color: theme.text, ...label }}>{test ? 'Back' : 'Close'}</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingVertical: 24, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        {!test ? (
          <View>
            <Text style={{ color: theme.text, fontFamily: serif, fontSize: 34, lineHeight: 40 }}>A few questions about you.</Text>
            <Text style={{ color: theme.muted, fontFamily: serif, fontSize: 16, lineHeight: 24, marginTop: 14, marginBottom: 36 }}>
              Private, free, about a minute each. Every answer is saved to your profile so Authentic speaks the way you need to hear it. For fun, not clinical.
            </Text>
            {TESTS.map((t, i) => (
              <Pressable key={t.id} onPress={() => setTest(t)} accessibilityRole="button"
                style={({ pressed }) => ({ ...rule, paddingVertical: 22, opacity: pressed ? 0.6 : 1, flexDirection: 'row', alignItems: 'baseline', gap: 16 })}>
                <Text style={{ color: theme.muted, ...label }}>{String(i + 1).padStart(2, '0')}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontFamily: serif, fontSize: 22 }}>{t.title}</Text>
                  <Text style={{ color: theme.muted, ...label, marginTop: 6 }}>{t.blurb}</Text>
                </View>
              </Pressable>
            ))}
            <View style={rule} />
          </View>
        ) : done ? (
          <View>
            <Text style={{ color: theme.muted, ...label }}>{test.title}</Text>
            <Text style={{ color: theme.text, fontFamily: serif, fontSize: 36, lineHeight: 42, marginTop: 16 }}>{done.headline}</Text>
            <Text style={{ color: theme.muted, fontFamily: serif, fontSize: 15, marginTop: 20 }}>{done.saved ? 'Saved to your profile (You tab, About you).' : err}</Text>
            <Pressable onPress={reset} accessibilityRole="button" style={{ ...rule, marginTop: 40, paddingVertical: 20 }}>
              <Text style={{ color: theme.text, ...label }}>Another test →</Text>
            </Pressable>
          </View>
        ) : q ? (
          <View>
            <Text style={{ color: theme.muted, ...label }}>{test.title} · {picks.length + 1} / {test.questions.length}</Text>
            <View style={{ height: 1, backgroundColor: theme.border, marginTop: 14 }}>
              <View style={{ height: 1, width: `${(picks.length / test.questions.length) * 100}%`, backgroundColor: theme.text }} />
            </View>
            <Text style={{ color: theme.text, fontFamily: serif, fontSize: 28, lineHeight: 34, marginTop: 36, marginBottom: 28 }}>{q.q}</Text>
            {q.options.map((o) => (
              <Pressable key={o.text} onPress={() => pick(o.key)} accessibilityRole="button"
                style={({ pressed }) => ({ ...rule, paddingVertical: 20, opacity: pressed ? 0.6 : 1 })}>
                <Text style={{ color: theme.text, fontFamily: serif, fontSize: 18, lineHeight: 24 }}>{o.text}</Text>
              </Pressable>
            ))}
            <View style={rule} />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
