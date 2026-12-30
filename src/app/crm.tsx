// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Salesforce: open tasks, deals, leads and contacts in one list. Urgent first, a next step for each.
// Read-only: Authentic never changes anything in Salesforce.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTheme, type Theme } from '@/lib/theme';
import { connectCrm, crmStatus, disconnectCrm, KIND_LABEL, listRecords, markDone, money, syncCrm, type CrmKind, type CrmRecord, type CrmStatus } from '@/lib/crm';
import { ago } from '@/lib/work';

const serif = Platform.select({ ios: 'Georgia', default: 'serif' });
const ORDER: CrmKind[] = ['task', 'opportunity', 'lead', 'contact'];

export default function Crm() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ connected?: string; crm_error?: string }>();
  const [status, setStatus] = useState<CrmStatus | null>(null);
  const [rows, setRows] = useState<CrmRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { const [s, r] = await Promise.all([crmStatus(), listRecords()]); setStatus(s); setRows(r); }
    catch (e) { setMsg((e as Error).message); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const run = useCallback(async (key: string, fn: () => Promise<string | void>) => {
    setBusy(key); setMsg(null);
    try { const m = await fn(); if (m) setMsg(m); await load(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(null); }
  }, [load]);

  const sync = useCallback(() => run('sync', async () => {
    const r = await syncCrm();
    const head = r.pulled ? `Pulled in ${r.pulled} record${r.pulled === 1 ? '' : 's'}, ${r.urgent} urgent.` : 'Nothing open right now.';
    return r.problems.length ? `${head} ${r.problems.join(' ')}` : head;
  }), [run]);

  const justConnected = params.connected === 'salesforce';
  useEffect(() => { if (!justConnected) return; const t = setTimeout(sync, 0); return () => clearTimeout(t); }, [justConnected, sync]);
  const note = params.crm_error ? String(params.crm_error) : justConnected ? 'Salesforce connected. Pulling in your records…' : null;

  const conn = status?.connections[0];
  const urgent = rows.filter((r) => r.urgent);
  const rest = rows.filter((r) => !r.urgent);

  const card = (r: CrmRecord) => (
    <View key={r.id} style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.border, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {r.urgent ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.accent }} /> : null}
        <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600', flex: 1 }} numberOfLines={2}>{r.title}</Text>
        <Text style={{ color: theme.muted, fontSize: 12 }}>{`${KIND_LABEL[r.kind].replace(/s$/, '')}${r.due_at ? ` · due ${r.due_at.slice(5, 10)}` : ''}`}</Text>
      </View>
      {r.subtitle || r.stage || r.amount != null ? <Text style={{ color: theme.muted, fontSize: 13 }}>{[r.subtitle, r.stage, money(r.amount)].filter(Boolean).join(' · ')}</Text> : null}
      {r.urgent && r.urgent_why ? <Text style={{ color: theme.accent, fontSize: 13, fontWeight: '600' }}>{`Urgent: ${r.urgent_why}`}</Text> : null}
      {r.summary ? <Text style={{ color: theme.soft, fontSize: 14 }}>{r.summary}</Text> : null}
      {r.next_step ? <Text style={{ color: theme.text, fontSize: 14 }}>{`Next: ${r.next_step}`}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
        <Chip theme={theme} label="Done" disabled={!!busy} onPress={() => run(`done:${r.id}`, () => markDone(r.id).then(() => undefined))} />
        {r.url ? <Chip theme={theme} label="Open in Salesforce" onPress={() => Linking.openURL(r.url!)} /> : null}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 80, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={theme.accent} />}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: theme.text, fontSize: 34, fontFamily: serif }}>Salesforce</Text>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={10} accessibilityRole="button">
            <Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>Done</Text>
          </Pressable>
        </View>
        <Text style={{ color: theme.soft, fontSize: 14 }}>Your open tasks, deals, leads and contacts, with what to do next. Read-only: Authentic never changes anything in Salesforce.</Text>

        <View style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>Salesforce</Text>
            <Text style={{ color: theme.muted, fontSize: 13 }}>
              {conn ? `${conn.account_name ?? 'Connected'}${conn.org_name ? ` · ${conn.org_name}` : ''}${conn.synced_at ? ` · checked ${ago(conn.synced_at)} ago` : ''}` : status && !status.available ? 'Coming soon' : 'Your own org, signed in with Salesforce.'}
            </Text>
          </View>
          {conn ? <Chip theme={theme} small label="Disconnect" disabled={!!busy} onPress={() => run('off', async () => { await disconnectCrm(); return 'Salesforce disconnected. Its records were removed from Authentic.'; })} />
            : <Chip theme={theme} on label={busy === 'on' ? 'Opening…' : 'Connect'} disabled={!!busy || !status?.available} onPress={() => run('on', () => connectCrm())} />}
        </View>

        {conn ? (
          <Pressable onPress={sync} disabled={!!busy} accessibilityRole="button" style={{ padding: 14, borderRadius: 14, alignItems: 'center', backgroundColor: theme.accent, opacity: busy ? 0.5 : 1 }}>
            <Text style={{ color: theme.onAccent, fontSize: 16, fontWeight: '700' }}>{busy === 'sync' ? 'Checking…' : 'Check Salesforce now'}</Text>
          </Pressable>
        ) : null}
        {msg ?? note ? <Text style={{ color: theme.soft, fontSize: 14 }}>{msg ?? note}</Text> : null}
        {loading ? <ActivityIndicator color={theme.accent} /> : null}

        {urgent.length ? <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase' }}>{`Urgent · ${urgent.length}`}</Text> : null}
        {urgent.map(card)}
        {ORDER.map((k) => {
          const list = rest.filter((r) => r.kind === k);
          return list.length ? (
            <View key={k} style={{ gap: 10 }}>
              <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase' }}>{`${KIND_LABEL[k]} · ${list.length}`}</Text>
              {list.map(card)}
            </View>
          ) : null;
        })}
        {!loading && conn && !rows.length ? <Text style={{ color: theme.muted, fontSize: 14 }}>All clear. Tap Check Salesforce now to look for anything new.</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Chip({ theme, label, on, onPress, small, disabled }: { theme: Theme; label: string; on?: boolean; onPress: () => void; small?: boolean; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={{ paddingVertical: small ? 6 : 8, paddingHorizontal: small ? 10 : 12, borderRadius: 999, backgroundColor: on ? theme.accent : theme.raised, opacity: disabled ? 0.5 : 1 }}>
      <Text style={{ color: on ? theme.onAccent : theme.text, fontSize: small ? 12 : 13, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}
