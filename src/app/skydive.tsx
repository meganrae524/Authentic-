// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Skydive: log your jumps and keep a bucket list of jumps you want to do.
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { addJump, listJumps, removeJump, setDone, stats, type Jump, type Kind } from '@/lib/skydive';

export default function Skydive() {
  const { theme } = useTheme();
  const [items, setItems] = useState<Jump[]>([]);
  const [kind, setKind] = useState<Kind>('jump');
  const [place, setPlace] = useState('');
  const [alt, setAlt] = useState('');
  const [day, setDay] = useState('');
  const [notes, setNotes] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(() => { listJumps().then(setItems).catch(() => setMsg("Couldn't load your log.")); }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!place.trim() && !notes.trim()) { setMsg(kind === 'jump' ? 'Add a place or a note.' : 'Add what you want to do.'); return; }
    if (day.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(day.trim())) { setMsg('Date looks like 2026-12-17.'); return; }
    const a = alt.trim() ? Math.round(Number(alt.replace(/,/g, ''))) : null;
    if (a != null && (!isFinite(a) || a < 0 || a > 99999)) { setMsg('Altitude is a number of feet.'); return; }
    try {
      await addJump({ kind, place: place.trim(), notes: notes.trim(), altitude_ft: kind === 'jump' ? a : null, day: kind === 'jump' ? day.trim() : undefined });
      setPlace(''); setAlt(''); setDay(''); setNotes(''); setMsg(''); load();
    } catch { setMsg("Couldn't save that."); }
  };
  const s = stats(items);
  const jumps = items.filter((i) => i.kind === 'jump');
  const goals = items.filter((i) => i.kind === 'goal');
  const input = { color: theme.text, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, fontSize: 16 } as const;
  const chip = (on: boolean) => ({ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: on ? theme.accentRing : theme.border, backgroundColor: on ? theme.accentSoft : 'transparent' }) as const;
  const stat = (label: string, value: string) => (
    <View style={{ minWidth: 100, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface }}>
      <Text style={{ color: theme.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>{label}</Text>
      <Text style={{ color: theme.text, ...display(22) }}>{value}</Text>
    </View>
  );
  const del = (id: string) => removeJump(id).then(load).catch(() => setMsg("Couldn't delete."));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 }}>
        <Text style={{ color: theme.text, ...display(28) }}>Skydive</Text>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.text, fontSize: 16 }}>✕</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {stat('Jumps', String(s.count))}
          {stat('Highest', s.highest == null ? '—' : `${s.highest.toLocaleString()} ft`)}
          {stat('Last jump', s.last ?? '—')}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable onPress={() => setKind('jump')} style={chip(kind === 'jump')} accessibilityRole="button"><Text style={{ color: kind === 'jump' ? theme.text : theme.muted, fontSize: 14 }}>Log a jump</Text></Pressable>
          <Pressable onPress={() => setKind('goal')} style={chip(kind === 'goal')} accessibilityRole="button"><Text style={{ color: kind === 'goal' ? theme.text : theme.muted, fontSize: 14 }}>Bucket list</Text></Pressable>
        </View>
        <TextInput value={place} onChangeText={setPlace} placeholder={kind === 'jump' ? 'Dropzone or place' : 'Where or what, e.g. Dubai Palm jump'} placeholderTextColor={theme.muted} style={input} />
        {kind === 'jump' && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput value={day} onChangeText={setDay} placeholder="Date (today if blank)" placeholderTextColor={theme.muted} style={[input, { flex: 1 }]} autoCapitalize="none" />
            <TextInput value={alt} onChangeText={setAlt} keyboardType="number-pad" placeholder="Altitude (ft)" placeholderTextColor={theme.muted} style={[input, { flex: 1 }]} />
          </View>
        )}
        <TextInput value={notes} onChangeText={setNotes} placeholder="Notes" placeholderTextColor={theme.muted} style={[input, { minHeight: 70, textAlignVertical: 'top' }]} multiline />
        <Pressable onPress={save} accessibilityRole="button" style={{ backgroundColor: theme.accent, borderRadius: 12, paddingVertical: 12, alignItems: 'center' }}>
          <Text style={{ color: theme.onAccent, fontWeight: '600' }}>{kind === 'jump' ? 'Log jump' : 'Add to bucket list'}</Text>
        </Pressable>
        {!!msg && <Text style={{ color: theme.muted, fontSize: 14 }}>{msg}</Text>}
        <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 17 }}>Private to you. Free, no AI credits.</Text>
        {goals.length > 0 && <Text style={{ color: theme.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>Bucket list</Text>}
        {goals.map((g) => (
          <View key={g.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: theme.border }}>
            <Pressable onPress={() => setDone(g.id, !g.done).then(load).catch(() => setMsg("Couldn't update."))} accessibilityRole="button" style={{ flex: 1 }}>
              <Text style={{ color: g.done ? theme.muted : theme.text, textDecorationLine: g.done ? 'line-through' : 'none' }}>{g.done ? '☑' : '☐'} {g.place || g.notes}</Text>
              {!!g.place && !!g.notes && <Text style={{ color: theme.muted, fontSize: 13 }}>{g.notes}</Text>}
            </Pressable>
            <Pressable onPress={() => del(g.id)} accessibilityRole="button" accessibilityLabel="Delete"><Text style={{ color: theme.muted }}>✕</Text></Pressable>
          </View>
        ))}
        {jumps.length > 0 && <Text style={{ color: theme.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>Jumps</Text>}
        {jumps.map((j, i) => (
          <View key={j.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderTopColor: theme.border }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text }}>#{jumps.length - i} · {j.place || 'Jump'}{j.altitude_ft != null ? ` · ${j.altitude_ft.toLocaleString()} ft` : ''}</Text>
              {!!j.notes && <Text style={{ color: theme.muted, fontSize: 13 }}>{j.notes}</Text>}
            </View>
            <View style={{ flexDirection: 'row', gap: 14 }}>
              <Text style={{ color: theme.muted }}>{j.day}</Text>
              <Pressable onPress={() => del(j.id)} accessibilityRole="button" accessibilityLabel="Delete"><Text style={{ color: theme.muted }}>✕</Text></Pressable>
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
