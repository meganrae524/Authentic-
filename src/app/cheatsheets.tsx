// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Cheat sheets: a starter page (Mac Terminal, Python, Maigret, Git) plus a searchable library of shell one-liners
// and command-line tools. Tap a command to copy it. Chat uses the same library to answer "how do I do X in Terminal".
// Library adapted from "The Book of Secret Knowledge" by trimstray (MIT License).
import { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { copyText } from '@/lib/copy';
import { STARTER } from '@/lib/cheatsheet';
import { makeCheats } from '../../supabase/functions/ask/cheats';
import { ONELINERS, TOOLS } from '../../supabase/functions/ask/cheatsheetData';

const { allOneLiners, allTools, searchOneLiners, searchTools } = makeCheats({ ONELINERS, TOOLS });

type Tab = 'start' | 'lines' | 'tools';

export default function CheatSheets() {
  const { theme } = useTheme();
  const [tab, setTab] = useState<Tab>('start');
  const [q, setQ] = useState('');
  const [copied, setCopied] = useState('');

  const lines = useMemo(() => (q.trim() ? searchOneLiners(q, 40) : allOneLiners().slice(0, 40)), [q]);
  const tools = useMemo(() => (q.trim() ? searchTools(q, 50) : allTools().slice(0, 50)), [q]);
  const copy = async (text: string) => {
    if (await copyText(text)) { setCopied(text); setTimeout(() => setCopied((c) => (c === text ? '' : c)), 1400); }
  };
  const chip = (on: boolean) => ({ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: on ? theme.accentRing : theme.border, backgroundColor: on ? theme.accentSoft : 'transparent' }) as const;
  const code = (c: string) => (
    <Pressable onPress={() => copy(c)} accessibilityRole="button" accessibilityLabel="Copy command"
      style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 10, marginTop: 6 }}>
      <Text selectable style={{ color: theme.text, fontFamily: 'Menlo', fontSize: 13 }}>{c}</Text>
      <Text style={{ color: theme.muted, fontSize: 11, marginTop: 4 }}>{copied === c ? 'Copied' : 'Tap to copy'}</Text>
    </Pressable>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 }}>
        <Text style={{ color: theme.text, ...display(28) }}>Cheat sheets</Text>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.text, fontSize: 16 }}>✕</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 12, maxWidth: 760, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {([['start', 'Start here'], ['lines', 'One-liners'], ['tools', 'Tools']] as const).map(([k, label]) => (
            <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="button" accessibilityState={{ selected: tab === k }} style={chip(tab === k)}>
              <Text style={{ color: theme.text, fontSize: 14 }}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {tab !== 'start' ? (
          <TextInput value={q} onChangeText={setQ} placeholder={tab === 'lines' ? 'Search: find files, kill a process, disk space…' : 'Search tools: dns, scan, editor…'}
            placeholderTextColor={theme.muted} autoCapitalize="none" autoCorrect={false}
            style={{ color: theme.text, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, fontSize: 16 }} />
        ) : null}

        {tab === 'start' ? STARTER.map((g) => (
          <View key={g.heading} style={{ gap: 10, marginTop: 6 }}>
            <Text style={{ color: theme.text, ...display(20) }}>{g.heading}</Text>
            {g.items.map((it) => (
              <View key={it.title}>
                <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>{it.title}</Text>
                {it.note ? <Text style={{ color: theme.muted, fontSize: 14, marginTop: 2 }}>{it.note}</Text> : null}
                {it.code ? code(it.code) : null}
              </View>
            ))}
          </View>
        )) : null}

        {tab === 'lines' ? lines.map((o, i) => (
          <View key={`${o.tool}-${o.title}-${i}`}>
            <Text style={{ color: theme.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>{o.tool}</Text>
            <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>{o.title}</Text>
            {code(o.code)}
          </View>
        )) : null}

        {tab === 'tools' ? tools.map((t, i) => (
          <Pressable key={`${t.name}-${i}`} onPress={() => Linking.openURL(t.url)} accessibilityRole="link" accessibilityLabel={`Open ${t.name}`}>
            <Text style={{ color: theme.muted, fontSize: 12 }}>{t.category}</Text>
            <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>{t.name}</Text>
            <Text style={{ color: theme.muted, fontSize: 14 }}>{t.desc}</Text>
          </Pressable>
        )) : null}
        {tab !== 'start' && !q.trim() ? <Text style={{ color: theme.muted, fontSize: 13 }}>Showing a few. Search to find the rest.</Text> : null}
        <Text style={{ color: theme.muted, fontSize: 12, marginTop: 10 }}>Library adapted from The Book of Secret Knowledge by trimstray (MIT License).</Text>
      </ScrollView>
    </SafeAreaView>
  );
}
