// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Your day: a Co-Star-style daily read from your saved profile (chart, tests, mood) and today's plans. Uses the
// free engine; cached once per day on the device. Plus a short Getting started list.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { askAuthentic } from '@/lib/ask';

const PROMPT = "Give me my daily read for today. 4 short parts with plain headings: Energy (how today likely feels for me, using my saved chart, personality results and recent mood if you know them), Watch for, Lean into, and One small thing to do. Use what you actually know about me and my plans today. If you don't know my birth chart yet, say so in one line and base it on my personality results instead. Never invent facts about me. No medical or financial advice.";
const key = () => `authentic.dayread.${new Date().toISOString().slice(0, 10)}`;

const STEPS: { t: string; d: string; go?: string }[] = [
  { t: 'Tell it how you think', d: 'Take a quick test so answers fit you.', go: '/know' },
  { t: 'Bring your history', d: 'Import chats and memories from ChatGPT, Claude or Gemini.', go: '/import' },
  { t: 'Connect your messages', d: 'Replies in your voice from your iMessages (Mac helper).', go: '/replies' },
  { t: 'Connect Slack', d: 'Triage your work messages.', go: '/work' },
  { t: 'Pick your look', d: 'Colors and icon.', go: '/settings' },
  { t: 'Send a TestFlight', d: 'Hey Thomas, here’s a build for you.', go: '/buildlist' },
];

export default function Day() {
  const { theme } = useTheme();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async (fresh: boolean) => {
    setErr('');
    const cached = !fresh ? (typeof localStorage !== 'undefined' ? localStorage.getItem(key()) : null) : null;
    if (cached) { setText(cached); return; }
    setBusy(true);
    try {
      const r = await askAuthentic(PROMPT, [], { model: 'quick', effort: 'high' });
      setText(r.answer);
      if (typeof localStorage !== 'undefined') localStorage.setItem(key(), r.answer);
    } catch (e) { setErr((e as Error).message || "Couldn't get your read."); } finally { setBusy(false); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(false); }, [load]);

  const card = { backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 14 } as const;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 }}>
        <Text style={{ color: theme.text, ...display(28) }}>Your day</Text>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.text, fontSize: 16 }}>✕</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 12, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <View style={card}>
          {busy ? <ActivityIndicator color={theme.accent} /> : <Text style={{ color: theme.text, fontSize: 16, lineHeight: 24 }}>{text || err}</Text>}
          <Pressable onPress={() => load(true)} disabled={busy} accessibilityRole="button" style={{ marginTop: 12 }}>
            <Text style={{ color: theme.accent, fontWeight: '600' }}>Refresh my read</Text>
          </Pressable>
        </View>
        <Text style={{ color: theme.text, ...display(22), marginTop: 8 }}>Getting started</Text>
        {STEPS.map((s) => (
          <Pressable key={s.t} onPress={() => s.go && router.push(s.go as never)} accessibilityRole="button" style={card}>
            <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>{s.t}</Text>
            <Text style={{ color: theme.muted, fontSize: 14, marginTop: 2 }}>{s.d}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
