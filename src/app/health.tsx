// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Health: log sleep, steps, water, weight and energy and see your 7-day averages.
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { addEntry, listEntries, METRICS, recentAverage, removeEntry, type Entry, type Metric } from '@/lib/health';

export default function Health() {
  const { theme } = useTheme();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [metric, setMetric] = useState<Metric>('sleep');
  const [val, setVal] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(() => { listEntries().then(setEntries).catch(() => setMsg("Couldn't load your log.")); }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const m = METRICS.find((x) => x.key === metric)!;
  const save = async () => {
    const n = Number(val.replace(',', '.'));
    if (!val.trim() || !isFinite(n) || n < 0) { setMsg('Enter a number.'); return; }
    if (metric === 'energy' && (n < 1 || n > 10)) { setMsg('Energy is 1 to 10.'); return; }
    try { await addEntry(metric, n); setVal(''); setMsg(''); load(); } catch { setMsg("Couldn't save that."); }
  };
  const input = { color: theme.text, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, fontSize: 16 } as const;
  const chip = (on: boolean) => ({ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: on ? theme.accentRing : theme.border, backgroundColor: on ? theme.accentSoft : 'transparent' }) as const;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 }}>
        <Text style={{ color: theme.text, ...display(28) }}>Health</Text>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.text, fontSize: 16 }}>✕</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {METRICS.map((x) => {
            const a = recentAverage(entries, x.key);
            return (
              <View key={x.key} style={{ minWidth: 100, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface }}>
                <Text style={{ color: theme.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>{x.label}</Text>
                <Text style={{ color: theme.text, ...display(22) }}>{a == null ? '—' : Math.round(a * 10) / 10}</Text>
                <Text style={{ color: theme.muted, fontSize: 11 }}>7-day avg · {x.unit}</Text>
              </View>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {METRICS.map((x) => (
            <Pressable key={x.key} onPress={() => setMetric(x.key)} style={chip(metric === x.key)} accessibilityRole="button">
              <Text style={{ color: metric === x.key ? theme.text : theme.muted, fontSize: 14 }}>{x.label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput value={val} onChangeText={setVal} keyboardType="decimal-pad" placeholder={`${m.label} (${m.unit}), e.g. ${m.hint}`} placeholderTextColor={theme.muted} style={[input, { flex: 1 }]} onSubmitEditing={save} />
          <Pressable onPress={save} accessibilityRole="button" style={{ backgroundColor: theme.accent, borderRadius: 12, paddingHorizontal: 18, justifyContent: 'center' }}>
            <Text style={{ color: theme.onAccent, fontWeight: '600' }}>Log</Text>
          </Pressable>
        </View>
        {!!msg && <Text style={{ color: theme.muted, fontSize: 14 }}>{msg}</Text>}
        <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 17 }}>Private to you. Apple Health sync needs an iPhone app update and is coming separately; until then, log by hand.</Text>
        {entries.slice(0, 40).map((e) => (
          <View key={e.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderTopColor: theme.border }}>
            <Text style={{ color: theme.text }}>{METRICS.find((x) => x.key === e.metric)?.label} · {e.value} {METRICS.find((x) => x.key === e.metric)?.unit}</Text>
            <View style={{ flexDirection: 'row', gap: 14 }}>
              <Text style={{ color: theme.muted }}>{e.day}</Text>
              <Pressable onPress={() => removeEntry(e.id).then(load).catch(() => setMsg("Couldn't delete."))} accessibilityRole="button" accessibilityLabel="Delete"><Text style={{ color: theme.muted }}>✕</Text></Pressable>
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
