// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Build list: every change you've asked for in Authentic, with its real status.
import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { BUILD_STATUS, listBuilds, type BuildRow } from '@/lib/buildList';
import { AddBuildSheet } from '@/components/AddBuildSheet';

const GROUPS: { title: string; match: (s: string) => boolean }[] = [
  { title: 'Building and waiting', match: (s) => ['new', 'building', 'ready', 'approved'].includes(s) },
  { title: 'Live', match: (s) => s === 'shipped' || s === 'done' },
  { title: 'Needs another try', match: (s) => s === 'failed' },
  { title: 'Not building', match: (s) => s === 'declined' },
];

export default function BuildList() {
  const { theme } = useTheme();
  const [rows, setRows] = useState<BuildRow[] | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { setRows(await listBuilds()); setError(''); } catch (e) { setError((e as Error).message); setRows((r) => r ?? []); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 }}>
        <Text style={{ color: theme.text, ...display(28) }}>Build list</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable onPress={() => setAdding(true)} accessibilityRole="button" style={{ paddingHorizontal: 14, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.accent }}>
            <Text style={{ color: theme.onAccent, fontWeight: '600' }}>Add</Text>
          </Pressable>
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
            style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
            <Text style={{ color: theme.text, fontSize: 16 }}>✕</Text>
          </Pressable>
        </View>
      </View>
      <AddBuildSheet visible={adding} onClose={() => { setAdding(false); load(); }} />
      {rows === null ? <ActivityIndicator color={theme.accent} style={{ marginTop: 30 }} /> : (
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60, maxWidth: 760, width: '100%', alignSelf: 'center', gap: 18 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={theme.accent} />}>
          <Text style={{ color: theme.muted, fontSize: 14, lineHeight: 20 }}>
            Changes to Authentic are built in order. There is no timer: a request moves from Waiting to Building to Live when it really does.
          </Text>
          {error ? <Text style={{ color: '#F0A3A3', fontSize: 14 }}>{error}</Text> : null}
          {rows.length === 0 && !error ? <Text style={{ color: theme.muted, fontSize: 15 }}>Nothing here yet. Type /addbuild and what you want in chat, or tap Add.</Text> : null}
          {GROUPS.map((g) => {
            const list = rows.filter((r) => g.match(r.status));
            if (!list.length) return null;
            return (
              <View key={g.title} style={{ gap: 8 }}>
                <Text style={{ color: theme.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' }}>{g.title} · {list.length}</Text>
                {list.map((r) => {
                  const st = BUILD_STATUS[r.status] ?? { label: r.status, hint: '' };
                  const link = r.preview_url || r.pr_url;
                  return (
                    <View key={r.id} style={{ backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 14, gap: 6 }}>
                      <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '700' }}>{st.label}</Text>
                      <Text numberOfLines={5} style={{ color: theme.text, fontSize: 15, lineHeight: 21 }}>{r.request}</Text>
                      {r.summary ? <Text style={{ color: theme.muted, fontSize: 13, lineHeight: 19 }}>{r.summary}</Text> : null}
                      {link ? <Pressable onPress={() => Linking.openURL(link)} accessibilityRole="link"><Text style={{ color: theme.accent, fontSize: 13 }}>{r.preview_url ? 'Open preview' : 'Open pull request'}</Text></Pressable> : null}
                    </View>
                  );
                })}
              </View>
            );
          })}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
