// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Lead agents: Finder → Writer → you send → track. Owner plan only (Settings → Lead agents).
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTheme, type Theme } from '@/lib/theme';
import {
  deleteLead, draftEmails, findLeads, listLeads, loadOffer, openEmail, saveOffer, setStatus, STATUS_LABEL,
  type Lead, type LeadStatus, type Offer,
} from '@/lib/leads';

const serif = Platform.select({ ios: 'Georgia', default: 'serif' });
const FILTERS: (LeadStatus | 'all')[] = ['all', 'found', 'drafted', 'sent', 'replied', 'booked', 'not_interested'];
const COUNTS = [10, 20, 30];

export default function Leads() {
  const { theme } = useTheme();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [offer, setOffer] = useState<Offer>(loadOffer);
  const [count, setCount] = useState(10);
  const [filter, setFilter] = useState<LeadStatus | 'all'>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [editOffer, setEditOffer] = useState(false);

  const load = useCallback(async () => {
    try { setLeads(await listLeads()); } catch (e) { setMsg(String((e as Error).message)); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const update = (patch: Partial<Offer>) => setOffer((o) => { const n = { ...o, ...patch }; saveOffer(n); return n; });

  const stats = useMemo(() => {
    const c = (s: LeadStatus) => leads.filter((l) => l.status === s).length;
    return [
      { label: 'Found', n: leads.length },
      { label: 'Emails', n: leads.filter((l) => l.email).length },
      { label: 'Sent', n: c('sent') + c('replied') + c('booked') + c('not_interested') },
      { label: 'Replied', n: c('replied') + c('booked') },
      { label: 'Booked', n: c('booked') },
    ];
  }, [leads]);

  const shown = filter === 'all' ? leads : leads.filter((l) => l.status === filter);
  const toDraft = leads.filter((l) => l.status === 'found' && l.email).map((l) => l.id);

  const run = async (label: string, fn: () => Promise<string>) => {
    setBusy(label); setMsg(null);
    try {
      setMsg(await fn());
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      await load();
    } catch (e) {
      setMsg((e as Error).message);
    } finally { setBusy(null); }
  };

  const find = () => run('find', async () => {
    const r = await findLeads(offer.who, offer.where, count);
    return `Found ${r.found} · ${r.added} new · ${r.withEmail} with an email · cost $${r.cost}`;
  });

  const draft = () => {
    if (!offer.address.trim()) { setEditOffer(true); setMsg('Add your mailing address first (a PO box works). Business emails must include one.'); return; }
    run('draft', async () => {
      const r = await draftEmails(toDraft.slice(0, 25), offer);
      return `Wrote ${r.drafted} emails · cost $${r.cost}. Open a lead to read and send it.`;
    });
  };

  const send = async (l: Lead) => {
    if (await openEmail(l)) { await setStatus(l.id, 'sent'); load(); }
  };

  const mark = async (l: Lead, s: LeadStatus) => { await setStatus(l.id, s); Haptics.selectionAsync().catch(() => {}); load(); };

  const remove = (l: Lead) => {
    const go = async () => { await deleteLead(l.id); load(); };
    if (Platform.OS === 'web') { if (globalThis.confirm?.(`Remove ${l.business}?`)) go(); return; }
    Alert.alert(`Remove ${l.business}?`, undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: go }]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={{ padding: 18, paddingBottom: 80, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={theme.accent} />}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: theme.text, fontSize: 34, fontFamily: serif }}>Lead agents</Text>
          <Pressable onPress={() => router.back()} hitSlop={10}><Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>Done</Text></Pressable>
        </View>

        {/* Scoreboard */}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {stats.map((s) => (
            <View key={s.label} style={{ flex: 1, backgroundColor: theme.surface, borderRadius: 14, paddingVertical: 10, alignItems: 'center', borderWidth: 1, borderColor: theme.border }}>
              <Text style={{ color: theme.text, fontSize: 20, fontWeight: '700' }}>{s.n}</Text>
              <Text style={{ color: theme.muted, fontSize: 11 }}>{s.label}</Text>
            </View>
          ))}
        </View>

        {/* Finder agent */}
        <Card theme={theme}>
          <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>1 · Finder</Text>
          <Field theme={theme} label="Who" value={offer.who} onChange={(who) => update({ who })} />
          <Field theme={theme} label="Where" value={offer.where} onChange={(where) => update({ where })} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {COUNTS.map((c) => (
              <Chip key={c} theme={theme} on={count === c} label={`${c}`} onPress={() => setCount(c)} />
            ))}
          </View>
          <Button theme={theme} label={busy === 'find' ? 'Searching the web…' : `Find ${count} leads`} onPress={find} disabled={!!busy} />
        </Card>

        {/* Writer agent */}
        <Card theme={theme}>
          <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>2 · Writer</Text>
          <Text style={{ color: theme.soft, fontSize: 14 }}>
            {`Writes each lead a short, personal email in your voice. ${toDraft.length} lead${toDraft.length === 1 ? '' : 's'} with an email ready to write.`}
          </Text>
          <Pressable onPress={() => setEditOffer((v) => !v)}><Text style={{ color: theme.accent, fontSize: 14 }}>{editOffer ? 'Hide your offer' : 'Edit your offer, name and address'}</Text></Pressable>
          {editOffer && (
            <View style={{ gap: 8 }}>
              <Field theme={theme} label="What you're offering" value={offer.offer} onChange={(o) => update({ offer: o })} multiline />
              <Field theme={theme} label="Your name" value={offer.senderName} onChange={(senderName) => update({ senderName })} />
              <Field theme={theme} label="Mailing address (required by law; PO box OK)" value={offer.address} onChange={(address) => update({ address })} />
              <Field theme={theme} label="Phone to sign with (optional)" value={offer.phone} onChange={(phone) => update({ phone })} />
            </View>
          )}
          <Button theme={theme} label={busy === 'draft' ? 'Writing…' : `Write ${Math.min(toDraft.length, 25)} emails`} onPress={draft} disabled={!!busy || !toDraft.length} />
        </Card>

        {msg ? <Text style={{ color: theme.soft, fontSize: 14 }}>{msg}</Text> : null}
        {busy ? <ActivityIndicator color={theme.accent} /> : null}

        {/* Leads */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTERS.map((f) => (
            <Chip key={f} theme={theme} on={filter === f} label={f === 'all' ? 'All' : STATUS_LABEL[f]} onPress={() => setFilter(f)} />
          ))}
        </ScrollView>

        {loading ? <ActivityIndicator color={theme.accent} /> : null}
        {!loading && !shown.length ? <Text style={{ color: theme.muted }}>No leads here yet. Run the Finder above.</Text> : null}

        {shown.map((l) => (
          <Card key={l.id} theme={theme}>
            <Pressable onPress={() => setOpen(open === l.id ? null : l.id)}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600', flex: 1 }}>{l.business}</Text>
                <Text style={{ color: theme.accent, fontSize: 12 }}>{STATUS_LABEL[l.status]}</Text>
              </View>
              <Text style={{ color: theme.muted, fontSize: 13 }}>{[l.city, l.email ?? 'no email found', l.phone].filter(Boolean).join(' · ')}</Text>
              {l.hook ? <Text style={{ color: theme.soft, fontSize: 13, marginTop: 4 }}>{l.hook}</Text> : null}
            </Pressable>

            {open === l.id && (
              <View style={{ gap: 10, marginTop: 6 }}>
                {l.draft ? (
                  <View style={{ backgroundColor: theme.raised, borderRadius: 12, padding: 12, gap: 6 }}>
                    <Text style={{ color: theme.text, fontWeight: '600' }}>{l.subject}</Text>
                    <Text style={{ color: theme.soft, fontSize: 14 }} selectable>{l.draft}</Text>
                  </View>
                ) : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {l.draft && l.email ? <Chip theme={theme} on label="Send email" onPress={() => send(l)} /> : null}
                  {l.phone ? <Chip theme={theme} label="Call" onPress={() => Linking.openURL(`tel:${l.phone!.replace(/[^\d+]/g, '')}`)} /> : null}
                  {l.website ? <Chip theme={theme} label="Website" onPress={() => Linking.openURL(l.website!.startsWith('http') ? l.website! : `https://${l.website}`)} /> : null}
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {(['replied', 'booked', 'not_interested'] as LeadStatus[]).map((s) => (
                    <Chip key={s} theme={theme} on={l.status === s} label={STATUS_LABEL[s]} onPress={() => mark(l, s)} />
                  ))}
                  <Chip theme={theme} label="Remove" onPress={() => remove(l)} />
                </View>
              </View>
            )}
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function Card({ children, theme }: { children: React.ReactNode; theme: Theme }) {
  return <View style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.border, gap: 10 }}>{children}</View>;
}

function Field({ theme, label, value, onChange, multiline }: { theme: Theme; label: string; value: string; onChange: (v: string) => void; multiline?: boolean }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: theme.muted, fontSize: 12 }}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} multiline={multiline} placeholderTextColor={theme.muted}
        style={{ color: theme.text, backgroundColor: theme.raised, borderRadius: 10, padding: 10, fontSize: 15, minHeight: multiline ? 110 : undefined, textAlignVertical: 'top' }} />
    </View>
  );
}

function Chip({ theme, label, on, onPress }: { theme: Theme; label: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: on ? theme.accent : theme.raised }}>
      <Text style={{ color: on ? theme.bg : theme.text, fontSize: 13, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

function Button({ theme, label, onPress, disabled }: { theme: Theme; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={({ pressed }) => ({ padding: 14, borderRadius: 14, alignItems: 'center', backgroundColor: theme.accent, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 })}>
      <Text style={{ color: theme.bg, fontSize: 16, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}
