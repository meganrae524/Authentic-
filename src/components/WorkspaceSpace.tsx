// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// One workspace: a sidebar of channels (pins, categories, unread), live chat, thread pane, search, quick jump (Cmd/Ctrl+K),
// and AI catch-up / reply drafts. Wide screens get three panes; phones get one pane at a time.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import type { Theme } from '@/lib/theme';
import { display } from '@/lib/type';
import {
  addChannel, deleteMessage, groupChannels, listChannels, listMessages, memberCount, myDisplayName, myUserId, sendMessage, timeLabel, watchChannel,
  type Channel, type Workspace, type WsMessage,
} from '@/lib/workspace';
import {
  catchMeUp, dayLabel, draftReplyTo, filterMessages, mentions, recentWorkspaceMessages, searchWorkspace, toRows, toggleIn, type Row, unreadCounts, watchWorkspace, wsPrefs,
} from '@/lib/workspaceTools';

const WIDE = 900;
const nowIso = () => new Date().toISOString();

export function WorkspaceSpace({ theme, ws, onBack }: { theme: Theme; ws: Workspace; onBack: () => void }) {
  const wide = useWindowDimensions().width >= WIDE;
  const [channels, setChannels] = useState<Channel[]>([]);
  const [ch, setCh] = useState<Channel | null>(null);
  const [msgs, setMsgs] = useState<WsMessage[]>([]);
  const [recent, setRecent] = useState<WsMessage[]>([]);
  const [thread, setThread] = useState<WsMessage | null>(null);
  const [text, setText] = useState('');
  const [me, setMe] = useState({ id: '', name: 'Me' });
  const [people, setPeople] = useState(1);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const [pins, setPins] = useState<string[]>(() => wsPrefs.pins(ws.id));
  const [read, setRead] = useState<Record<string, string>>(() => wsPrefs.lastRead(ws.id));
  const [showSide, setShowSide] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newCh, setNewCh] = useState('');
  const [newCat, setNewCat] = useState('');
  const [filter, setFilter] = useState('');
  const [findOpen, setFindOpen] = useState(false);
  const [findAll, setFindAll] = useState<WsMessage[] | null>(null);
  const [jump, setJump] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const list = useRef<FlatList<Row>>(null);

  const markRead = useCallback((id: string) => {
    const t = nowIso(); wsPrefs.setRead(ws.id, id, t); setRead((r) => ({ ...r, [id]: t }));
  }, [ws.id]);

  useEffect(() => {
    (async () => {
      try {
        const [c, id, name, n, r] = await Promise.all([listChannels(ws.id), myUserId(), myDisplayName(ws.id), memberCount(ws.id), recentWorkspaceMessages(ws.id)]);
        setChannels(c); setMe({ id, name }); setPeople(n); setRecent(r);
        // Channels never opened on this device start as "read" so a new device isn't a wall of badges.
        const seen = wsPrefs.lastRead(ws.id); const t = nowIso(); let changed = false;
        c.forEach((x) => { if (!seen[x.id]) { seen[x.id] = t; wsPrefs.setRead(ws.id, x.id, t); changed = true; } });
        if (changed) setRead({ ...seen });
        setCh((cur) => cur ?? c.find((x) => x.id === wsPrefs.pins(ws.id)[0]) ?? c[0] ?? null);
      } catch (e) { setErr((e as Error).message); }
    })();
  }, [ws.id]);

  // New messages anywhere keep the unread badges live.
  useEffect(() => watchWorkspace(ws.id, (m) => setRecent((all) => (all.some((x) => x.id === m.id) ? all : [m, ...all]))), [ws.id]);

  useEffect(() => {
    if (!ch) return;
    listMessages(ch.id).then(setMsgs).catch((e) => setErr(e.message));
    const t = setTimeout(() => markRead(ch.id), 0);
    const off = watchChannel(ch.id,
      (m) => { setMsgs((all) => (all.some((x) => x.id === m.id) ? all : [...all, m])); markRead(ch.id); },
      (id) => setMsgs((all) => all.filter((x) => x.id !== id)));
    return () => { clearTimeout(t); off(); };
  }, [ch, markRead]);

  const unread = useMemo(() => unreadCounts(recent, read, me.id, me.name), [recent, read, me]);
  const top = useMemo(() => msgs.filter((m) => !m.parent_id), [msgs]);
  const replies = useCallback((id: string) => msgs.filter((m) => m.parent_id === id), [msgs]);
  const rows = useMemo(() => toRows(filter ? filterMessages(top, filter) : top), [top, filter]);
  const threadRows = useMemo(() => (thread ? toRows(replies(thread.id)) : []), [thread, replies]);

  const open = (c: Channel) => { setThread(null); setMsgs([]); setSummary(null); setFilter(''); setFindOpen(false); setFindAll(null); setCh(c); setShowSide(false); setJump(null); };
  const send = async () => {
    if (!ch || !text.trim()) return;
    const t = text; setText('');
    try { await sendMessage(ws, ch.id, t, me.name, thread?.id); Haptics.selectionAsync().catch(() => {}); setErr(''); }
    catch (e) { setText(t); setErr((e as Error).message); }
  };
  const makeChannel = async () => {
    try { const c = await addChannel(ws.id, newCh, newCat); setChannels((a) => [...a, c].sort((x, y) => x.name.localeCompare(y.name))); open(c); setAdding(false); setNewCh(''); setNewCat(''); setErr(''); }
    catch (e) { setErr((e as Error).message); }
  };
  const copyCode = async () => { await Clipboard.setStringAsync(ws.invite_code); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  const togglePin = (id: string) => { const next = toggleIn(pins, id); setPins(next); wsPrefs.setPins(ws.id, next); };

  const runCatchUp = async () => {
    if (!ch) return; setBusy('catch'); setSummary(null);
    try { setSummary(await catchMeUp(ch.name, msgs)); setErr(''); } catch (e) { setErr((e as Error).message); }
    setBusy('');
  };
  const suggest = async (m: WsMessage) => {
    setBusy(m.id); setThread(m);
    try { setText(await draftReplyTo(m, msgs.filter((x) => x.parent_id === m.id || x.id === m.id || !x.parent_id))); setErr(''); } catch (e) { setErr((e as Error).message); }
    setBusy('');
  };
  const runFindAll = async (q: string) => {
    try { setFindAll(await searchWorkspace(ws.id, q)); setErr(''); } catch (e) { setErr((e as Error).message); }
  };
  const goTo = (m: WsMessage) => {
    const c = channels.find((x) => x.id === m.channel_id); if (!c) return;
    open(c); if (m.parent_id) setTimeout(() => setThread(null), 0);
  };

  // Keyboard on the web: Cmd/Ctrl+K quick jump, Esc closes whatever is on top.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setJump((j) => (j === null ? '' : null)); }
      else if (e.key === 'Escape') { setJump((j) => { if (j !== null) return null; setThread((t) => { if (t) return null; setFindOpen(false); return t; }); return j; }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const input = { color: theme.text, backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15 } as const;
  const label = { color: theme.muted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 } as const;

  const chanRow = (c: Channel) => {
    const u = unread[c.id]; const on = ch?.id === c.id;
    return (
      <Pressable key={c.id} onPress={() => open(c)} accessibilityRole="button" onLongPress={() => togglePin(c.id)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 10, backgroundColor: on ? theme.accentSoft : 'transparent' }}>
        <Text style={{ color: on ? theme.accent : u ? theme.text : theme.soft, fontWeight: on || u ? '700' : '500', fontSize: 15, flex: 1 }} numberOfLines={1}>{`# ${c.name}`}</Text>
        {pins.includes(c.id) ? <Text style={{ color: theme.muted, fontSize: 11 }}>pinned</Text> : null}
        {u && !on ? <View style={{ minWidth: 20, paddingHorizontal: 6, height: 20, borderRadius: 10, backgroundColor: u.mention ? '#E0707F' : theme.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: u.mention ? '#fff' : theme.onAccent, fontSize: 12, fontWeight: '700' }}>{u.n > 99 ? '99+' : u.n}</Text></View> : null}
      </Pressable>
    );
  };

  const sidebar = (
    <View style={{ width: wide ? 270 : '100%', flex: wide ? undefined : 1, borderRightWidth: wide ? 1 : 0, borderRightColor: theme.border, backgroundColor: wide ? theme.surface : theme.bg }}>
      <View style={{ padding: 14, gap: 8 }}>
        <Text style={{ color: theme.text, ...display(22) }} numberOfLines={1}>{ws.name}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ color: theme.muted, fontSize: 12, flex: 1 }}>{`${people} ${people === 1 ? 'person' : 'people'} · ${ws.invite_code}`}</Text>
          <Btn theme={theme} small label={copied ? 'Copied' : 'Copy code'} onPress={copyCode} />
        </View>
        <Pressable onPress={() => setJump('')} accessibilityRole="button" style={{ ...input, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: theme.muted, fontSize: 15 }}>Jump to channel…</Text>
          {Platform.OS === 'web' ? <Text style={{ color: theme.muted, fontSize: 12 }}>Ctrl/⌘ K</Text> : null}
        </Pressable>
        <TextInput placeholder="Search all messages" placeholderTextColor={theme.muted} style={input}
          onChangeText={(q) => { setFindOpen(true); setFilter(''); if (q.trim().length >= 2) runFindAll(q); else setFindAll(null); }} />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: 20, gap: 12 }}>
        {pins.length ? (
          <View style={{ gap: 2 }}>
            <Text style={{ ...label, paddingHorizontal: 10 }}>Pinned</Text>
            {channels.filter((c) => pins.includes(c.id)).map(chanRow)}
          </View>
        ) : null}
        {groupChannels(channels).map((g) => (
          <View key={g.category} style={{ gap: 2 }}>
            <Text style={{ ...label, paddingHorizontal: 10 }}>{g.category}</Text>
            {g.channels.map(chanRow)}
          </View>
        ))}
        <Pressable onPress={() => setAdding((v) => !v)} accessibilityRole="button" style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
          <Text style={{ color: theme.accent, fontWeight: '600' }}>+ Channel</Text>
        </Pressable>
        {adding ? (
          <View style={{ gap: 8, paddingHorizontal: 6 }}>
            <TextInput value={newCat} onChangeText={setNewCat} placeholder="Category (optional)" placeholderTextColor={theme.muted} style={input} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput value={newCh} onChangeText={setNewCh} autoFocus onSubmitEditing={makeChannel} placeholder="channel-name" placeholderTextColor={theme.muted} autoCapitalize="none" style={{ ...input, flex: 1, borderColor: theme.accent }} />
              <Btn theme={theme} small label="Add" onPress={makeChannel} />
            </View>
          </View>
        ) : null}
        <Text style={{ color: theme.muted, fontSize: 12, paddingHorizontal: 10 }}>Tip: press and hold a channel to pin it.</Text>
      </ScrollView>
    </View>
  );

  const bubble = (r: Row, inThread: boolean) => {
    const m = r.m; const mine = m.user_id === me.id; const n = replies(m.id).length; const hit = !mine && mentions(m.body, me.name);
    return (
      <View>
        {r.divider ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 10 }}>
            <View style={{ flex: 1, height: 1, backgroundColor: theme.border }} />
            <Text style={{ color: theme.muted, fontSize: 12, fontWeight: '600' }}>{r.divider}</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: theme.border }} />
          </View>
        ) : null}
        <View style={{ gap: 3, paddingVertical: 4, paddingHorizontal: hit ? 10 : 0, borderRadius: 10, backgroundColor: hit ? theme.accentSoft : 'transparent', borderLeftWidth: hit ? 3 : 0, borderLeftColor: theme.accent }}>
          {!r.compact ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'baseline' }}>
              <Text style={{ color: mine ? theme.accent : theme.text, fontWeight: '700', fontSize: 15 }}>{m.author_name}</Text>
              <Text style={{ color: theme.muted, fontSize: 12 }}>{timeLabel(m.created_at)}</Text>
            </View>
          ) : null}
          <Text selectable style={{ color: theme.soft, fontSize: 16 }}>{renderBody(m.body, theme)}</Text>
          <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
            {!inThread ? <Act theme={theme} label={n ? `${n} ${n === 1 ? 'reply' : 'replies'}` : 'Reply in thread'} onPress={() => setThread(m)} /> : null}
            {!mine ? <Act theme={theme} label={busy === m.id ? 'Writing…' : 'Suggest a reply'} onPress={() => suggest(m)} /> : null}
            <Act theme={theme} label="Copy" onPress={() => Clipboard.setStringAsync(m.body)} />
            {mine ? <Act theme={theme} label="Delete" onPress={() => deleteMessage(m.id).catch((e) => setErr(e.message))} /> : null}
          </View>
        </View>
      </View>
    );
  };

  const composer = (
    <View style={{ gap: 6, padding: 12, borderTopWidth: 1, borderTopColor: theme.border }}>
      {err ? <Text style={{ color: '#F0A3A3', fontSize: 14 }}>{err}</Text> : null}
      {thread ? <Text style={{ color: theme.muted, fontSize: 12 }}>{`Replying in thread to ${thread.author_name}`}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        <TextInput value={text} onChangeText={setText} multiline placeholder={thread ? 'Reply in thread' : `Message #${ch?.name ?? ''}  (use @name to mention)`} placeholderTextColor={theme.muted}
          onKeyPress={(e) => { const k = e.nativeEvent as unknown as { key: string; shiftKey?: boolean }; if (Platform.OS === 'web' && k.key === 'Enter' && !k.shiftKey) { e.preventDefault?.(); send(); } }}
          style={{ ...input, flex: 1, maxHeight: 140, borderRadius: 14, paddingVertical: 10, fontSize: 16 }} />
        <Btn theme={theme} label="Send" onPress={send} />
      </View>
    </View>
  );

  const searching = findOpen && findAll !== null;
  const main = (
    <View style={{ flex: 1, minWidth: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        {!wide ? <Pressable onPress={() => setShowSide(true)} accessibilityRole="button" hitSlop={8}><Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>Channels</Text></Pressable> : null}
        <Text style={{ color: theme.text, ...display(22), flex: 1 }} numberOfLines={1}>{`# ${ch?.name ?? ''}`}</Text>
        {ch ? <Act theme={theme} label={pins.includes(ch.id) ? 'Unpin' : 'Pin'} onPress={() => togglePin(ch.id)} /> : null}
        <Btn theme={theme} small label={busy === 'catch' ? 'Reading…' : 'Catch me up'} onPress={runCatchUp} />
        <Pressable onPress={onBack} hitSlop={10} accessibilityRole="button"><Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>Back</Text></Pressable>
      </View>
      <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
        <TextInput value={filter} onChangeText={setFilter} placeholder={`Filter #${ch?.name ?? ''}`} placeholderTextColor={theme.muted} style={input} />
      </View>
      {searching ? (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
          <Text style={label}>{`Search results (${findAll?.length ?? 0})`}</Text>
          {(findAll ?? []).map((m) => (
            <Pressable key={m.id} onPress={() => goTo(m)} accessibilityRole="button" style={{ backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 12, gap: 2 }}>
              <Text style={{ color: theme.muted, fontSize: 12 }}>{`#${channels.find((c) => c.id === m.channel_id)?.name ?? ''} · ${m.author_name} · ${dayLabel(m.created_at)} ${timeLabel(m.created_at)}`}</Text>
              <Text style={{ color: theme.soft, fontSize: 15 }} numberOfLines={3}>{m.body}</Text>
            </Pressable>
          ))}
          {!findAll?.length ? <Text style={{ color: theme.muted }}>No messages match.</Text> : null}
        </ScrollView>
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {summary ? (
            <View style={{ margin: 16, marginBottom: 0, padding: 14, borderRadius: 14, backgroundColor: theme.accentSoft, borderWidth: 1, borderColor: theme.accentRing, gap: 6 }}>
              <Text style={{ color: theme.accent, fontWeight: '700' }}>Caught up</Text>
              <Text selectable style={{ color: theme.text, fontSize: 15 }}>{summary}</Text>
              <Act theme={theme} label="Dismiss" onPress={() => setSummary(null)} />
            </View>
          ) : null}
          {busy === 'catch' ? <ActivityIndicator color={theme.accent} style={{ marginTop: 12 }} /> : null}
          <FlatList ref={list} data={thread && !wide ? threadRows : rows} keyExtractor={(r) => r.m.id}
            onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
            contentContainerStyle={{ padding: 16, maxWidth: 820, width: '100%', alignSelf: wide ? 'flex-start' : 'center' }}
            ListHeaderComponent={thread && !wide ? (
              <Pressable onPress={() => setThread(null)} accessibilityRole="button" style={{ paddingBottom: 8 }}>
                <Text style={{ color: theme.accent, fontSize: 14 }}>{`‹ Back to #${ch?.name}  ·  Thread on "${thread.body.slice(0, 40)}"`}</Text>
              </Pressable>) : undefined}
            ListEmptyComponent={<Text style={{ color: theme.muted, fontSize: 14 }}>{filter ? 'Nothing matches that filter.' : thread ? 'No replies yet.' : `Nothing in #${ch?.name ?? 'here'} yet. Say hello.`}</Text>}
            renderItem={({ item }) => bubble(item, !!thread && !wide)} />
          {!(wide && thread) ? composer : null}
        </KeyboardAvoidingView>
      )}
    </View>
  );

  const threadPane = wide && thread ? (
    <View style={{ width: 360, borderLeftWidth: 1, borderLeftColor: theme.border, backgroundColor: theme.surface }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <Text style={{ color: theme.text, ...display(20) }}>Thread</Text>
        <Pressable onPress={() => setThread(null)} accessibilityRole="button" hitSlop={8}><Text style={{ color: theme.accent, fontWeight: '600' }}>Close</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 14, gap: 6 }}>
        {bubble({ m: thread, divider: null, compact: false }, true)}
        <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 8 }} />
        {threadRows.map((r) => <View key={r.m.id}>{bubble(r, true)}</View>)}
        {!threadRows.length ? <Text style={{ color: theme.muted, fontSize: 14 }}>No replies yet.</Text> : null}
      </ScrollView>
      {composer}
    </View>
  ) : null;

  const jumpList = jump === null ? [] : channels.filter((c) => c.name.includes(jump.toLowerCase().replace(/^#/, '')) || (c.topic ?? '').toLowerCase().includes(jump.toLowerCase())).slice(0, 8);
  const overlay = jump !== null ? (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', paddingTop: 90 }}>
      <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={() => setJump(null)} accessibilityLabel="Close" />
      <View style={{ width: '90%', maxWidth: 480, backgroundColor: theme.bg, borderRadius: 16, borderWidth: 1, borderColor: theme.border, padding: 12, gap: 8 }}>
        <TextInput value={jump} onChangeText={setJump} autoFocus placeholder="Jump to a channel" placeholderTextColor={theme.muted} style={input}
          onSubmitEditing={() => jumpList[0] && open(jumpList[0])} />
        {jumpList.map((c) => chanRow(c))}
        {!jumpList.length ? <Text style={{ color: theme.muted, padding: 8 }}>No channel matches.</Text> : null}
      </View>
    </View>
  ) : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom']}>
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>{sidebar}{main}{threadPane}</View>
      ) : showSide ? (
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', padding: 12 }}>
            <Pressable onPress={() => setShowSide(false)} accessibilityRole="button" hitSlop={8}><Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>Done</Text></Pressable>
          </View>
          {sidebar}
        </View>
      ) : main}
      {overlay}
    </SafeAreaView>
  );
}

/** Highlights @mentions in the accent color. */
function renderBody(body: string, theme: Theme) {
  return body.split(/(@[a-zA-Z0-9_.-]+)/g).map((p, i) => (p.startsWith('@') && p.length > 1
    ? <Text key={i} style={{ color: theme.accent, fontWeight: '700' }}>{p}</Text> : p));
}

function Act({ theme, label, onPress }: { theme: Theme; label: string; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" hitSlop={6}><Text style={{ color: theme.muted, fontSize: 13 }}>{label}</Text></Pressable>;
}

function Btn({ theme, label, onPress, small }: { theme: Theme; label: string; onPress: () => void; small?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={{ backgroundColor: theme.accent, borderRadius: 12, paddingHorizontal: small ? 12 : 16, paddingVertical: small ? 6 : 10, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: theme.onAccent, fontWeight: '600', fontSize: small ? 13 : 16 }}>{label}</Text>
    </Pressable>
  );
}
