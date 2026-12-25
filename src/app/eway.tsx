// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// E-Way: shows which free AI engines Authentic is running on right now (Groq open models, Gemini free tier,
// Cerebras, OpenRouter free) and lets you run a live test answer. Nothing here is paid and no keys are shown.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { askAuthentic } from '@/lib/ask';
import { supabase } from '@/lib/supabase';

const ENGINES: { key: string; name: string; what: string }[] = [
  { key: 'groq', name: 'Groq', what: 'Open models (gpt-oss, Qwen). Writes most answers, reads photos.' },
  { key: 'gemini', name: 'Google Gemini (free tier)', what: 'Live web search and backup answers.' },
  { key: 'cerebras', name: 'Cerebras', what: 'Open-model backup.' },
  { key: 'openrouter', name: 'OpenRouter (free models)', what: 'Open-model backup.' },
  { key: 'mac', name: 'Your Mac (Ollama)', what: 'Last backup, no daily limit. On while your Mac is awake.' },
];

export default function EWay() {
  const { theme } = useTheme();
  const [live, setLive] = useState<Record<string, boolean> | null>(null);
  const [err, setErr] = useState('');
  const [test, setTest] = useState('');
  const [testing, setTesting] = useState(false);

  const load = useCallback(async () => {
    setErr('');
    const { data, error } = await supabase.functions.invoke('ask', { body: { eway: true } });
    if (error || !data?.eway) { setErr("Couldn't check the engines. Pull to retry."); return; }
    setLive(data.eway.engines);
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const run = async () => {
    setTesting(true); setTest('');
    try {
      const r = await askAuthentic('Say hi in one short sentence and tell me you are running on a free engine.', [], { model: 'quick', effort: 'high' });
      setTest(`${r.answer}\n\nEngine: ${r.model}`);
    } catch (e) { setTest((e as Error).message || 'The test failed.'); } finally { setTesting(false); }
  };

  const card = { backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 14 } as const;
  const anyOn = !!live && Object.values(live).some(Boolean);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 }}>
        <Text style={{ color: theme.text, ...display(28) }}>E-Way</Text>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.text, fontSize: 16 }}>✕</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 12, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <Text style={{ color: theme.soft, fontSize: 15, lineHeight: 22 }}>
          The free engines Authentic answers with. No paid AI account is used anywhere, so there are no credits to run out.
        </Text>
        {!live && !err ? <ActivityIndicator color={theme.accent} /> : null}
        {err ? <Text style={{ color: theme.muted }}>{err}</Text> : null}
        {live ? (
          <Text style={{ color: anyOn ? theme.accent : theme.muted, fontSize: 14, fontWeight: '600' }}>
            {anyOn ? 'Live: answers are running.' : 'No engine is switched on yet. Add a free key in the Supabase vault.'}
          </Text>
        ) : null}
        {live ? ENGINES.map((e) => (
          <View key={e.key} style={{ ...card, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ fontSize: 18, color: live[e.key] ? theme.accent : theme.muted }}>{live[e.key] ? '●' : '○'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>{e.name}</Text>
              <Text style={{ color: theme.muted, fontSize: 13, marginTop: 1 }}>{e.what}</Text>
            </View>
            <Text style={{ color: theme.muted, fontSize: 12 }}>{live[e.key] ? 'on' : 'off'}</Text>
          </View>
        )) : null}
        <Pressable onPress={run} disabled={testing} accessibilityRole="button"
          style={{ backgroundColor: theme.accent, borderRadius: 14, paddingVertical: 14, alignItems: 'center', opacity: testing ? 0.6 : 1 }}>
          <Text style={{ color: theme.bg, fontSize: 16, fontWeight: '600' }}>{testing ? 'Testing…' : 'Run a live test'}</Text>
        </Pressable>
        {test ? <View style={card}><Text style={{ color: theme.text, fontSize: 15, lineHeight: 22 }}>{test}</Text></View> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
