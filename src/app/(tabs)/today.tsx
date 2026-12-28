// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
import { DEMO } from '@/lib/supabase';
// Today: your calendar, reminders, tasks, goals and notes in one calm list.
// One small Space button (not a row of chips) narrows it to a part of your life.
import { useCallback, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WEB_TAB_INSET } from '@/lib/layout';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { addItem, listToday, setDone, type Item } from '@/lib/items';
import { autoSync, todayFromDevice } from '@/lib/icloudSync';
import { ITEM_KINDS, SPACES } from '@/lib/spaces';
import { useSpace } from '@/lib/spaceContext';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { AddLine, Label } from '@/components/Calm';
import { EngagementBar } from '@/components/Engagement';
import { engage } from '@/lib/engagement';

type DeviceEntry = Awaited<ReturnType<typeof todayFromDevice>>[number];
const KINDS = Object.keys(ITEM_KINDS) as Item['kind'][];

const demoDevice = (): DeviceEntry[] => {
  const at = (h: number, m = 0) => { const d = new Date(); d.setHours(h, m, 0, 0); return d; };
  return [
    { id: 'x1', kind: 'event', title: 'Coffee with a friend', at: at(8, 30), calendar: 'iCloud' },
    { id: 'x2', kind: 'event', title: 'Team check-in', at: at(14), calendar: 'Work' },
    { id: 'x3', kind: 'reminder', title: 'Pick up groceries', at: at(17), calendar: 'Reminders' },
  ];
};

const timeOf = (d: Date | string | null) =>
  d ? new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';

export default function Today() {
  const { theme } = useTheme();
  const { space, setSpace } = useSpace();
  const [items, setItems] = useState<Item[]>([]);
  const [device, setDevice] = useState<DeviceEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [kind, setKind] = useState<Item['kind']>('task');
  const [picking, setPicking] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [its, dev] = await Promise.all([listToday(space), DEMO ? demoDevice() : todayFromDevice()]);
      setItems(its);
      setDevice(dev);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [space]);

  useFocusEffect(useCallback(() => { load(); autoSync(); }, [load]));

  const toggle = async (it: Item) => {
    Haptics.selectionAsync().catch(() => {});
    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, status: x.status === 'done' ? 'open' : 'done' } : x)));
    try { await setDone(it.id, it.status !== 'done'); if (it.status !== 'done') engage('item'); } catch { load(); }
  };

  const add = async () => {
    const title = draft.trim();
    if (!title) { setAdding(false); return; }
    setDraft('');
    await addItem({ space: space === 'all' ? 'personal' : space, kind, title, detail: null, starts_at: null }).catch((e) => setError(String(e)));
    load();
  };

  const date = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  const sorted = [...items].sort((a, b) => (a.status === 'done' ? 1 : 0) - (b.status === 'done' ? 1 : 0));
  const open = items.filter((i) => i.status === 'open').length;
  const current = SPACES.find((s) => s.key === space) ?? SPACES[0];
  const summary = [device.length ? `${device.length} on your calendar` : null, `${open} to do`].filter(Boolean).join(' · ');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg, paddingTop: WEB_TAB_INSET }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 18, paddingBottom: 140, maxWidth: 760, width: '100%', alignSelf: 'center', gap: 30 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={theme.accent} />}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: theme.muted, fontSize: 14 }}>{date}</Text>
            <Pressable onPress={() => router.push('/settings')} hitSlop={10} accessibilityLabel="Settings">
              <Text style={{ color: theme.accent, fontSize: 22 }}>☰</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}>
            <Text style={{ color: theme.text, ...display(34) }}>Today</Text>
            <Pressable onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel={`Showing ${current.name}. Change`}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: theme.border, opacity: pressed ? 0.7 : 1 })}>
              <Text style={{ color: theme.accent, fontSize: 13 }}>{current.icon}</Text>
              <Text style={{ color: theme.text, fontSize: 14, fontWeight: '600' }}>{current.name}</Text>
              <Text style={{ color: theme.muted, fontSize: 11 }}>▾</Text>
            </Pressable>
          </View>
          <Text style={{ color: theme.soft, fontSize: 15, marginTop: 6 }}>{summary}</Text>
          <EngagementBar />
        </View>

        {loading ? <ActivityIndicator color={theme.accent} /> : null}
        {error ? <Text style={{ color: '#F0A3A3' }}>{error}</Text> : null}

        {/* Schedule */}
        <View>
          <Label>Schedule</Label>
          {device.length === 0 ? (
            <Pressable onPress={() => router.push('/settings')} style={{ paddingVertical: 10 }}>
              <Text style={{ color: theme.muted, fontSize: 15 }}>Nothing on your calendar today. <Text style={{ color: theme.accent }}>Connect iCloud</Text></Text>
            </Pressable>
          ) : device.map((d) => (
            <View key={d.id} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 10 }}>
              <Text style={{ color: theme.muted, fontSize: 14, width: 66, paddingTop: 2 }}>{timeOf(d.at) || 'All day'}</Text>
              <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 8, backgroundColor: d.kind === 'event' ? theme.accent : 'transparent', borderWidth: 1.5, borderColor: theme.accent }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontSize: 16 }}>{d.title}</Text>
                {d.calendar ? <Text style={{ color: theme.muted, fontSize: 13, marginTop: 1 }}>{d.calendar}</Text> : null}
              </View>
            </View>
          ))}
        </View>

        {/* To do */}
        <View>
          <Label right={open ? `${open} open` : undefined}>To do</Label>
          {items.length === 0 && !loading ? <Text style={{ color: theme.muted, fontSize: 15, paddingVertical: 10 }}>All clear.</Text> : null}
          {sorted.map((it) => {
            const done = it.status === 'done';
            const meta = [it.kind !== 'task' ? ITEM_KINDS[it.kind]?.label : null, timeOf(it.starts_at), it.detail].filter(Boolean).join(' · ');
            return (
              <Pressable key={it.id} onPress={() => toggle(it)} accessibilityRole="checkbox" accessibilityState={{ checked: done }}
                style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 10, opacity: done ? 0.55 : 1 }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, marginTop: 1, borderWidth: 1.5, borderColor: done ? theme.accent : theme.muted, backgroundColor: done ? theme.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  {done ? <Text style={{ color: theme.onAccent, fontSize: 12, fontWeight: '800' }}>✓</Text> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontSize: 16, textDecorationLine: done ? 'line-through' : 'none' }}>{it.title}</Text>
                  {meta ? <Text style={{ color: theme.muted, fontSize: 13, marginTop: 2 }}>{meta}</Text> : null}
                </View>
              </Pressable>
            );
          })}

          {adding ? (
            <View style={{ marginTop: 6, gap: 10 }}>
              <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={add} autoFocus placeholder={`New ${ITEM_KINDS[kind].label.toLowerCase()}`}
                placeholderTextColor={theme.muted} selectionColor={theme.accent} returnKeyType="done" submitBehavior="blurAndSubmit" onBlur={() => { if (!draft.trim()) setAdding(false); }}
                style={{ color: theme.text, fontSize: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.accent }} />
              <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center' }}>
                {KINDS.map((k) => (
                  <Pressable key={k} onPress={() => setKind(k)} hitSlop={8} accessibilityRole="radio" accessibilityState={{ checked: k === kind }}>
                    <Text style={{ color: k === kind ? theme.accent : theme.muted, fontSize: 14, fontWeight: k === kind ? '700' : '400' }}>{ITEM_KINDS[k].label}</Text>
                  </Pressable>
                ))}
                <View style={{ flex: 1 }} />
                <Pressable onPress={add} hitSlop={8}><Text style={{ color: theme.accent, fontSize: 15, fontWeight: '700' }}>Add</Text></Pressable>
              </View>
            </View>
          ) : (
            <AddLine label="Add a task, goal or note" onPress={() => setAdding(true)} />
          )}
        </View>
      </ScrollView>

      {/* Space picker */}
      <Modal visible={picking} transparent animationType="fade" onRequestClose={() => setPicking(false)}>
        <Pressable onPress={() => setPicking(false)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}>
          <Pressable onPress={() => {}} style={{ backgroundColor: theme.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 34, borderWidth: 1, borderColor: theme.border, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
            <View style={{ alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: theme.border, marginBottom: 14 }} />
            <Label>Show me</Label>
            {SPACES.map((s) => {
              const on = s.key === space;
              return (
                <Pressable key={s.key} onPress={() => { Haptics.selectionAsync().catch(() => {}); setSpace(s.key); setPicking(false); }}
                  accessibilityRole="radio" accessibilityState={{ checked: on }}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 11, opacity: pressed ? 0.6 : 1 })}>
                  <Text style={{ color: theme.accent, fontSize: 16, width: 20, textAlign: 'center' }}>{s.icon}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.text, fontSize: 16, fontWeight: on ? '700' : '400' }}>{s.name}</Text>
                    <Text style={{ color: theme.muted, fontSize: 13 }}>{s.blurb}</Text>
                  </View>
                  {on ? <Text style={{ color: theme.accent, fontSize: 16 }}>✓</Text> : null}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
