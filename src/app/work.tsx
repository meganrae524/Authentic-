// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Work: Slack + Microsoft Teams in one triage list. Urgent first, replies drafted, you tap Send.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTheme, type Theme } from '@/lib/theme';
import {
  ago, connect, disconnect, listThreads, PROVIDER_LABEL, redraft, saveDraft, sendReply, setStatus, syncWork, workStatus,
  type Provider, type WorkStatus, type WorkThread,
} from '@/lib/work';

const serif = Platform.select({ ios: 'Georgia', default: 'serif' });
const PROVIDERS: Provider[] = ['slack', 'teams'];

export default function Work() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ connected?: string; work_error?: string }>();
  const [status, setStatusInfo] = useState<WorkStatus | null>(null);
  const [rows, setRows] = useState<WorkThread[]>([]);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [showRest, setShowRest] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, t] = await Promise.all([workStatus(), listThreads()]);
      setStatusInfo(s); setRows(t);
    } catch (e) { setMsg((e as Error).message); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const run = useCallback(async (key: string, fn: () => Promise<string | void>) => {
    setBusy(key); setMsg(null);
    try { const m = await fn(); if (m) setMsg(m); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); await load(); }
    catch (e) { setMsg((e as Error).message); }
    finally { setBusy(null); }
  }, [load]);

  const sync = useCallback(() => run('sync', async () => {
    const r = await syncWork();
    const head = r.pulled ? `Pulled in ${r.pulled} thread${r.pulled === 1 ? '' : 's'}: ${r.urgent} urgent, ${r.drafted} with a reply ready.` : 'Nothing new since last time.';
    return r.problems.length ? `${head} ${r.problems.join(' ')}` : head;
  }), [run]);

  // Back from signing in: say so and pull threads in right away.
  const justConnected = params.connected === 'slack' || params.connected === 'teams' ? params.connected : null;
  const backNote = params.work_error ? String(params.work_error) : justConnected ? `${PROVIDER_LABEL[justConnected]} connected. Pulling in your threads…` : null;
  useEffect(() => {
    if (!justConnected) return;
    const t = setTimeout(sync, 0);
    return () => clearTimeout(t);
  }, [justConnected, sync]);

  const connected = (p: Provider) => status?.connections.find((c) => c.provider === p);
  const anyConnected = !!status?.connections.length;
  const draftOf = (t: WorkThread) => edits[t.id] ?? t.draft ?? '';

  const live = rows.filter((t) => t.status === 'open');
  const urgent = live.filter((t) => t.urgent);
  const reply = live.filter((t) => !t.urgent && (t.needs_reply || t.draft));
  const rest = live.filter((t) => !t.urgent && !t.needs_reply && !t.draft);
  const sent = rows.filter((t) => t.status === 'sent').slice(0, 10);

  const card = (t: WorkThread) => {
    const isOpen = open[t.id] ?? false;
    const where = t.conv_kind === 'dm' ? 'Direct message' : t.conv_kind === 'group' ? 'Group chat' : t.conv_name ?? 'Channel';
    return (
      <Card key={t.id} theme={theme}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {t.urgent ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.accent }} /> : null}
          <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600', flex: 1 }} numberOfLines={1}>
            {t.conv_kind === 'dm' ? t.conv_name ?? 'Direct message' : t.conv_name ?? where}
          </Text>
          <Text style={{ color: theme.muted, fontSize: 12 }}>{`${t.provider === 'slack' ? 'Slack' : 'Teams'} · ${ago(t.last_at)}`}</Text>
        </View>
        {t.urgent && t.urgent_why ? <Text style={{ color: theme.accent, fontSize: 13, fontWeight: '600' }}>{`Urgent: ${t.urgent_why}`}</Text> : null}
        {t.summary ? <Text style={{ color: theme.soft, fontSize: 14 }}>{t.summary}</Text> : null}

        <Pressable onPress={() => setOpen((o) => ({ ...o, [t.id]: !isOpen }))} accessibilityRole="button" accessibilityLabel={isOpen ? 'Hide the thread' : 'Show the whole thread'}
          style={{ backgroundColor: theme.raised, borderRadius: 12, padding: 10, gap: 6 }}>
          {(isOpen ? t.messages : t.messages.slice(-1)).map((m, i) => (
            <Text key={i} style={{ color: m.me ? theme.muted : theme.soft, fontSize: 14 }} numberOfLines={isOpen ? undefined : 4}>
              <Text style={{ fontWeight: '600', color: m.me ? theme.muted : theme.text }}>{m.me ? 'You' : m.from}</Text>{`: ${m.text}`}
            </Text>
          ))}
          {t.messages.length > 1 ? <Text style={{ color: theme.muted, fontSize: 12 }}>{isOpen ? 'Show less' : `Show all ${t.messages.length} messages`}</Text> : null}
        </Pressable>

        {t.status === 'sent' ? (
          <Text style={{ color: theme.text, fontSize: 15 }}>{`You: ${t.draft ?? ''}`}</Text>
        ) : (
          <>
            {draftOf(t) ? (
              <TextInput value={draftOf(t)} multiline accessibilityLabel="Your reply"
                onChangeText={(v) => setEdits((e) => ({ ...e, [t.id]: v }))}
                onBlur={() => edits[t.id] !== undefined && saveDraft(t.id, edits[t.id])}
                style={{ color: theme.text, borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 10, fontSize: 15, minHeight: 60, textAlignVertical: 'top' }} />
            ) : null}
            <TextInput value={notes[t.id] ?? ''} onChangeText={(v) => setNotes((n) => ({ ...n, [t.id]: v }))}
              placeholder={draftOf(t) ? 'Change it: "say I\'ll have it Friday"…' : 'What do you want to say? (optional)'} placeholderTextColor={theme.muted}
              style={{ color: theme.text, backgroundColor: theme.raised, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 }} />
            {t.error ? <Text style={{ color: theme.accent, fontSize: 13 }}>{`Didn't send: ${t.error}`}</Text> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {draftOf(t) ? (
                <Chip theme={theme} on label={busy === `send:${t.id}` ? 'Sending…' : 'Send'} disabled={!!busy}
                  onPress={() => run(`send:${t.id}`, async () => { await sendReply(t.id, draftOf(t)); setEdits((e) => { const n = { ...e }; delete n[t.id]; return n; }); return `Sent in ${where}.`; })} />
              ) : null}
              <Chip theme={theme} label={busy === `draft:${t.id}` ? 'Writing…' : draftOf(t) ? 'Rewrite' : 'Write a reply'} disabled={!!busy}
                onPress={() => run(`draft:${t.id}`, async () => {
                  const r = await redraft(t.id, notes[t.id]);
                  setEdits((e) => ({ ...e, [t.id]: r.draft })); setNotes((n) => ({ ...n, [t.id]: '' }));
                })} />
              <Chip theme={theme} label="Done" disabled={!!busy} onPress={() => run(`done:${t.id}`, () => setStatus(t.id, 'done'))} />
              {t.permalink ? <Chip theme={theme} label={`Open in ${t.provider === 'slack' ? 'Slack' : 'Teams'}`} onPress={() => Linking.openURL(t.permalink!)} /> : null}
            </View>
          </>
        )}
      </Card>
    );
  };

  const section = (title: string, hint: string, list: WorkThread[]) => list.length ? (
    <View style={{ gap: 10 }}>
      <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6 }}>{`${title} · ${list.length}`}</Text>
      {hint ? <Text style={{ color: theme.muted, fontSize: 13 }}>{hint}</Text> : null}
      {list.map(card)}
    </View>
  ) : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={{ padding: 18, paddingBottom: 80, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={theme.accent} />}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: theme.text, fontSize: 34, fontFamily: serif }}>Work</Text>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={10} accessibilityRole="button">
            <Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>Done</Text>
          </Pressable>
        </View>
        <Text style={{ color: theme.soft, fontSize: 14 }}>
          Your Slack and Teams in one place. Authentic flags what&apos;s urgent and writes your replies. Nothing goes out until you tap Send.
        </Text>

        <Card theme={theme}>
          {PROVIDERS.map((p) => {
            const c = connected(p);
            const on = status?.available[p];
            return (
              <View key={p} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>{PROVIDER_LABEL[p]}</Text>
                  <Text style={{ color: theme.muted, fontSize: 13 }}>
                    {c ? `${c.account_name ?? 'Connected'}${c.team_name ? ` · ${c.team_name}` : ''}${c.synced_at ? ` · checked ${ago(c.synced_at)} ago` : ''}`
                      : status && !on ? 'Coming soon' : p === 'teams' ? 'Work or school account. Chats and group chats.' : 'Channels, threads and DMs you\'re in.'}
                  </Text>
                </View>
                {c ? (
                  <Chip theme={theme} small label="Disconnect" disabled={!!busy} onPress={() => run(`off:${p}`, async () => { await disconnect(p); return `${PROVIDER_LABEL[p]} disconnected. Its threads were removed from Authentic.`; })} />
                ) : (
                  <Chip theme={theme} on label={busy === `on:${p}` ? 'Opening…' : 'Connect'} disabled={!!busy || !on}
                    onPress={() => run(`on:${p}`, () => connect(p))} />
                )}
              </View>
            );
          })}
        </Card>

        {anyConnected ? <Button theme={theme} label={busy === 'sync' ? 'Checking…' : 'Check Slack and Teams now'} onPress={sync} disabled={!!busy} /> : null}
        {msg ?? backNote ? <Text style={{ color: theme.soft, fontSize: 14 }}>{msg ?? backNote}</Text> : null}
        {loading ? <ActivityIndicator color={theme.accent} /> : null}

        {section('Urgent', 'These need you soon.', urgent)}
        {section('Waiting on your reply', 'A reply is written. Edit anything, then send.', reply)}
        {rest.length ? (
          <Pressable onPress={() => setShowRest((v) => !v)} accessibilityRole="button">
            <Text style={{ color: theme.muted, fontSize: 14 }}>{`${showRest ? 'Hide' : 'Show'} ${rest.length} FYI thread${rest.length === 1 ? '' : 's'} (no reply needed)`}</Text>
          </Pressable>
        ) : null}
        {showRest ? rest.map(card) : null}
        {section('Sent', '', sent)}

        {!loading && anyConnected && !live.length && !sent.length ? (
          <Text style={{ color: theme.muted, fontSize: 14 }}>All clear. Tap Check Slack and Teams now to look for anything new.</Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Card({ children, theme }: { children: React.ReactNode; theme: Theme }) {
  return <View style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.border, gap: 10 }}>{children}</View>;
}

function Chip({ theme, label, on, onPress, small, disabled }: { theme: Theme; label: string; on?: boolean; onPress: () => void; small?: boolean; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={{ paddingVertical: small ? 6 : 8, paddingHorizontal: small ? 10 : 12, borderRadius: 999, backgroundColor: on ? theme.accent : theme.raised, opacity: disabled ? 0.5 : 1 }}>
      <Text style={{ color: on ? theme.onAccent : theme.text, fontSize: small ? 12 : 13, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

function Button({ theme, label, onPress, disabled }: { theme: Theme; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={({ pressed }) => ({ padding: 14, borderRadius: 14, alignItems: 'center', backgroundColor: theme.accent, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 })}>
      <Text style={{ color: theme.onAccent, fontSize: 16, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}
