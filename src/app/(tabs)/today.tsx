import { DEMO } from '@/lib/supabase';
// Today board: your iCloud calendar + reminders for today, and your tasks, stays, clients and cars.
import { useCallback, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WEB_TAB_INSET } from '@/lib/layout';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { addItem, listToday, setDone, type Item } from '@/lib/items';
import { autoSync, todayFromDevice } from '@/lib/icloudSync';
import { ITEM_KINDS, SPACES, spaceName } from '@/lib/spaces';
import { useSpace } from '@/lib/spaceContext';
import { useTheme } from '@/lib/theme';

type DeviceEntry = Awaited<ReturnType<typeof todayFromDevice>>[number];
const KINDS = Object.keys(ITEM_KINDS) as Item['kind'][];

const demoDevice = (): DeviceEntry[] => {
  const at = (h: number, m = 0) => { const d = new Date(); d.setHours(h, m, 0, 0); return d; };
  return [
    { id: 'x1', kind: 'event', title: 'Coffee with Carrie', at: at(8, 30), calendar: 'iCloud' },
    { id: 'x2', kind: 'event', title: 'Dealership ops call', at: at(14), calendar: 'Work' },
    { id: 'x3', kind: 'reminder', title: 'Order keratin bonds', at: at(17), calendar: 'Reminders' },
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
  const [draft, setDraft] = useState('');
  const [kind, setKind] = useState<Item['kind']>('task');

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

  useFocusEffect(
    useCallback(() => {
      load();
      autoSync();
    }, [load]),
  );

  const toggle = async (it: Item) => {
    Haptics.selectionAsync().catch(() => {});
    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, status: x.status === 'done' ? 'open' : 'done' } : x)));
    try { await setDone(it.id, it.status !== 'done'); } catch { load(); }
  };

  const add = async () => {
    const title = draft.trim();
    if (!title) return;
    setDraft('');
    await addItem({ space: space === 'all' ? 'personal' : space, kind, title, detail: null, starts_at: null }).catch((e) => setError(String(e)));
    load();
  };

  const date = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  const open = items.filter((i) => i.status === 'open').length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg, paddingTop: WEB_TAB_INSET }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: 18, paddingBottom: 140, maxWidth: 760, width: '100%', alignSelf: 'center', gap: 18 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={theme.accent} />}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View>
            <Text style={{ color: theme.muted, fontSize: 14 }}>{date}</Text>
            <Text style={{ color: theme.text, fontSize: 32, fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }) }}>Today</Text>
          </View>
          <Pressable onPress={() => router.push('/settings')} hitSlop={10} accessibilityLabel="Settings" style={{ paddingTop: 8 }}>
            <Text style={{ color: theme.accent, fontSize: 22 }}>☰</Text>
          </Pressable>
        </View>

        {/* Space filter */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {SPACES.map((s) => {
            const on = s.key === space;
            return (
              <Pressable key={s.key} onPress={() => setSpace(s.key)}
                style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: on ? theme.accent : theme.surface, borderWidth: 1, borderColor: on ? theme.accentRing : theme.border }}>
                <Text style={{ color: on ? theme.onAccent : theme.soft, fontSize: 14, fontWeight: on ? '600' : '400' }}>{s.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {loading ? <ActivityIndicator color={theme.accent} /> : null}
        {error ? <Text style={{ color: '#F0A3A3' }}>{error}</Text> : null}

        {/* Calendar + reminders from iCloud */}
        <Section title="Calendar and reminders" theme={theme}>
          {device.length === 0 ? (
            <Pressable onPress={() => router.push('/settings')}>
              <Text style={{ color: theme.muted, fontSize: 14 }}>{"Nothing today, or iCloud isn't connected yet. Tap to connect."}</Text>
            </Pressable>
          ) : device.map((d) => (
            <Row key={d.id} theme={theme} left={timeOf(d.at) || '—'} title={d.title} sub={d.calendar} icon={d.kind === 'event' ? '◷' : '○'} />
          ))}
        </Section>

        {/* Items */}
        <Section title={`To do · ${open} open`} theme={theme}>
          {items.length === 0 && !loading ? <Text style={{ color: theme.muted, fontSize: 14 }}>All clear.</Text> : null}
          {items.map((it) => {
            const done = it.status === 'done';
            return (
              <Pressable key={it.id} onPress={() => toggle(it)} accessibilityRole="checkbox" accessibilityState={{ checked: done }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
                <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: done ? theme.accent : theme.muted, backgroundColor: done ? theme.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  {done ? <Text style={{ color: theme.onAccent, fontSize: 13, fontWeight: '700' }}>✓</Text> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: done ? theme.muted : theme.text, fontSize: 16, textDecorationLine: done ? 'line-through' : 'none' }}>{it.title}</Text>
                  <Text style={{ color: theme.muted, fontSize: 12, marginTop: 2 }}>
                    {[ITEM_KINDS[it.kind]?.label, space === 'all' ? spaceName(it.space) : null, timeOf(it.starts_at), it.detail].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </Pressable>
            );
          })}

          {/* Quick add */}
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
            {KINDS.map((k) => (
              <Pressable key={k} onPress={() => setKind(k)}
                style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: k === kind ? theme.accentSoft : 'transparent', borderWidth: 1, borderColor: k === kind ? theme.accent : theme.border }}>
                <Text style={{ color: k === kind ? theme.text : theme.muted, fontSize: 13 }}>{ITEM_KINDS[k].label}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={add} placeholder={`Add a ${ITEM_KINDS[kind].label.toLowerCase()}`} placeholderTextColor={theme.muted}
              style={{ flex: 1, color: theme.text, backgroundColor: theme.bg, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15, borderWidth: 1, borderColor: theme.border }} selectionColor={theme.accent} returnKeyType="done" />
            <Pressable onPress={add} accessibilityLabel="Add" style={{ width: 44, borderRadius: 12, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.accentRing }}>
              <Text style={{ color: theme.onAccent, fontSize: 22, fontWeight: '600' }}>+</Text>
            </Pressable>
          </View>
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children, theme }: { title: string; children: React.ReactNode; theme: ReturnType<typeof useTheme>['theme'] }) {
  return (
    <View style={{ backgroundColor: theme.surface, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: theme.border }}>
      <Text style={{ color: theme.muted, fontSize: 13, marginBottom: 6 }}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ left, title, sub, icon, theme }: { left: string; title: string; sub?: string; icon: string; theme: ReturnType<typeof useTheme>['theme'] }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 }}>
      <Text style={{ color: theme.accent, fontSize: 15, width: 18, textAlign: 'center' }}>{icon}</Text>
      <Text style={{ color: theme.soft, fontSize: 14, width: 70 }}>{left}</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.text, fontSize: 16 }}>{title}</Text>
        {sub ? <Text style={{ color: theme.muted, fontSize: 12, marginTop: 1 }}>{sub}</Text> : null}
      </View>
    </View>
  );
}
