// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Build list: everything you've asked Authentic to build, and where each one stands.
import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { listBuilds, type BuildItem } from '@/lib/buildList';

const LABEL: Record<string, string> = {
  new: 'Waiting', building: 'Building', ready: 'Ready to review', approved: 'Approved', shipped: 'Shipped', declined: "Can't build", failed: 'Failed',
};

export default function BuildList() {
  const { theme } = useTheme();
  const [items, setItems] = useState<BuildItem[] | null>(null);
  const [error, setError] = useState('');
  useFocusEffect(useCallback(() => {
    listBuilds().then((r) => { setItems(r); setError(''); }).catch((e) => setError((e as Error).message));
  }, []));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 }}>
        <Text style={{ color: theme.text, ...display(28) }}>Build list</Text>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.text, fontSize: 16 }}>✕</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 10, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        {error ? <Text style={{ color: '#F0A3A3', fontSize: 14 }}>{error}</Text> : null}
        {items === null && !error ? <ActivityIndicator color={theme.accent} style={{ marginTop: 30 }} /> : null}
        {items?.length === 0 ? <Text style={{ color: theme.muted, fontSize: 15, textAlign: 'center', marginTop: 30 }}>Nothing on your build list yet. Use Add to build list in the menu.</Text> : null}
        {items?.map((b) => (
          <View key={b.id} style={{ backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 14, gap: 6 }}>
            <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '600' }}>{LABEL[b.status] ?? b.status}</Text>
            <Text style={{ color: theme.text, fontSize: 16 }}>{b.request}</Text>
            {b.summary ? <Text style={{ color: theme.muted, fontSize: 14 }}>{b.summary}</Text> : null}
            {b.pr_url ? <Pressable onPress={() => Linking.openURL(b.pr_url!)} accessibilityRole="link"><Text style={{ color: theme.accent, fontSize: 14 }}>View the change</Text></Pressable> : null}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
