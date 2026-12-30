// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Authentic Workforce, one team space. Looks like the Authentic chat (your messages in accent bubbles, everyone else's as
// open serif text with pill actions) and does what Slack does: channels, DMs, threads, reactions, edit, pins, saved items,
// mentions, typing and online dots, search, quick jump (Cmd/Ctrl+K), plus AI catch-up and reply drafts.
// Wide screens get three panes; phones get one at a time.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import type { Theme } from '@/lib/theme';
import { SANS, display } from '@/lib/type';
import { FEEL } from '@/lib/feel';
import { Markdown } from './Markdown';
import {
  addChannel, deleteMessage, groupChannels, listChannels, listMessages, memberCount, myDisplayName, myUserId, sendMessage, timeLabel, watchChannel,
  type Channel, type Workspace, type WsMessage,
} from '@/lib/workspace';
import {
  catchMeUp, dayLabel, draftReplyTo, filterMessages, mentions, recentWorkspaceMessages, searchWorkspace, toRows, toggleIn, unreadCounts, watchWorkspace, wsPrefs, type Row,
} from '@/lib/workspaceTools';
import {
  BUILD_ASKS, MORE_EMOJI, QUICK_EMOJI, applySlash, buildPrompt, huddleMessage, dmPartner, editMessage, isDm, joinPresence, joinTyping, listMembers, listPins, listReactions, listSaved, openDm, probe,
  savedIds, setMyStatus, setPinned, setSaved, tally, toggleReaction, updateChannel, watchReactions, type Member, type Reaction,
} from '@/lib/workforcePlus';

const WIDE = 900;
const nowIso = () => new Date().toISOString();
type View_ = 'channel' | 'saved' | 'pins' | 'people';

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
  // Slack extras (need the 20261212 migration; hidden until it has run)
  const [feats, setFeats] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [online, setOnline] = useState<string[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [pinnedMsgs, setPinnedMsgs] = useState<string[]>([]);
  const [saved, setSavedIds] = useState<string[]>([]);
  const [savedList, setSavedList] = useState<WsMessage[]>([]);
  const [view, setView] = useState<View_>('channel');
  const [picker, setPicker] = useState<string | null>(null);
  const [editing, setEditing] = useState<WsMessage | null>(null);
  const [typers, setTypers] = useState<string[]>([]);
  const [statusOpen, setStatusOpen] = useState(false);
  const [stEmoji, setStEmoji] = useState('');
  const [stText, setStText] = useState('');
  const [descEdit, setDescEdit] = useState<string | null>(null);
  const [buildOpen, setBuildOpen] = useState(false);
  const list = useRef<FlatList<Row>>(null);
  const typing = useRef<{ ping: () => void; stop: () => void } | null>(null);

  const markRead = useCallback((id: string) => {
    const t = nowIso(); wsPrefs.setRead(ws.id, id, t); setRead((r) => ({ ...r, [id]: t }));
  }, [ws.id]);
  const fail = (e: unknown) => setErr((e as Error).message);

  useEffect(() => {
    (async () => {
      try {
        const [c, id, name, n, r, f, mem] = await Promise.all([listChannels(ws.id), myUserId(), myDisplayName(ws.id), memberCount(ws.id), recentWorkspaceMessages(ws.id), probe(), listMembers(ws.id)]);
        setChannels(c); setMe({ id, name }); setPeople(n); setRecent(r); setFeats(f); setMembers(mem);
        const mine = mem.find((x) => x.user_id === id); setStEmoji(mine?.status_emoji ?? ''); setStText(mine?.status_text ?? '');
        if (f) savedIds().then(setSavedIds).catch(() => {});
        const seen = wsPrefs.lastRead(ws.id); const t = nowIso(); let changed = false;
        c.forEach((x) => { if (!seen[x.id]) { seen[x.id] = t; wsPrefs.setRead(ws.id, x.id, t); changed = true; } });
        if (changed) setRead({ ...seen });
        setCh((cur) => cur ?? c.find((x) => x.id === wsPrefs.pins(ws.id)[0]) ?? c.find((x) => !isDm(x)) ?? null);
      } catch (e) { fail(e); }
    })();
  }, [ws.id]);

  useEffect(() => watchWorkspace(ws.id, (m) => setRecent((all) => (all.some((x) => x.id === m.id) ? all : [m, ...all]))), [ws.id]);
  useEffect(() => (feats && me.id ? joinPresence(ws.id, me, setOnline) : undefined), [ws.id, feats, me]);

  useEffect(() => {
    if (!ch) return;
    listMessages(ch.id).then(setMsgs).catch(fail);
    if (feats) { listReactions(ch.id).then(setReactions).catch(() => {}); listPins(ch.id).then(setPinnedMsgs).catch(() => {}); }
    const t = setTimeout(() => markRead(ch.id), 0);
    const off = watchChannel(ch.id,
      (m) => { setMsgs((all) => (all.some((x) => x.id === m.id) ? all : [...all, m])); markRead(ch.id); },
      (id) => setMsgs((all) => all.filter((x) => x.id !== id)),
      (m) => setMsgs((all) => all.map((x) => (x.id === m.id ? { ...x, ...m } : x))));
    const offR = feats ? watchReactions(ch.id, (k, r) => setReactions((all) => (k === 'add'
      ? (all.some((x) => x.message_id === r.message_id && x.user_id === r.user_id && x.emoji === r.emoji) ? all : [...all, r])
      : all.filter((x) => !(x.message_id === r.message_id && x.user_id === r.user_id && x.emoji === r.emoji))))) : undefined;
    const ty = feats && me.id ? joinTyping(ch.id, me, setTypers) : null;
    typing.current = ty;
    return () => { clearTimeout(t); off(); offR?.(); ty?.stop(); typing.current = null; setTypers([]); };
  }, [ch, markRead, feats, me]);

  const unread = useMemo(() => unreadCounts(recent, read, me.id, me.name), [recent, read, me]);
  const top = useMemo(() => msgs.filter((m) => !m.parent_id), [msgs]);
  const replies = useCallback((id: string) => msgs.filter((m) => m.parent_id === id), [msgs]);
  const shownTop = useMemo(() => (view === 'pins' ? top.filter((m) => pinnedMsgs.includes(m.id)) : filter ? filterMessages(top, filter) : top), [top, filter, view, pinnedMsgs]);
  const rows = useMemo(() => toRows(shownTop), [shownTop]);
  const threadRows = useMemo(() => (thread ? toRows(replies(thread.id)) : []), [thread, replies]);
  const nameOf = useCallback((id: string) => members.find((m) => m.user_id === id)?.display_name ?? 'Someone', [members]);
  const chTitle = (c: Channel) => (isDm(c) ? nameOf(dmPartner(c, me.id)) : `# ${c.name}`);

  const open = (c: Channel) => { setThread(null); setMsgs([]); setSummary(null); setFilter(''); setFindOpen(false); setFindAll(null); setCh(c); setShowSide(false); setJump(null); setView('channel'); setEditing(null); setText(''); setDescEdit(null); };
  const send = async () => {
    if (!ch || !text.trim()) return;
    const t = text; setText('');
    try {
      if (editing) { await editMessage(editing.id, t); setEditing(null); }
      else await sendMessage(ws, ch.id, applySlash(t.trim(), me.name), me.name, thread?.id);
      Haptics.selectionAsync().catch(() => {}); setErr('');
    } catch (e) { setText(t); fail(e); }
  };
  const makeChannel = async () => {
    try { const c = await addChannel(ws.id, newCh, newCat); setChannels((a) => [...a, c].sort((x, y) => x.name.localeCompare(y.name))); open(c); setAdding(false); setNewCh(''); setNewCat(''); setErr(''); }
    catch (e) { fail(e); }
  };
  const startDm = async (u: Member) => {
    try {
      const id = await openDm(ws.id, u.user_id);
      let c = channels.find((x) => x.id === id);
      if (!c) { const all = await listChannels(ws.id); setChannels(all); c = all.find((x) => x.id === id); }
      if (c) open(c);
    } catch (e) { fail(e); }
  };
  const copyCode = async () => { await Clipboard.setStringAsync(ws.invite_code); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  const togglePin = (id: string) => { const next = toggleIn(pins, id); setPins(next); wsPrefs.setPins(ws.id, next); };
  const runCatchUp = async () => {
    if (!ch) return; setBusy('catch'); setSummary(null);
    try { setSummary(await catchMeUp(chTitle(ch).replace('# ', ''), msgs)); setErr(''); } catch (e) { fail(e); }
    setBusy('');
  };
  const suggest = async (m: WsMessage) => {
    setBusy(m.id); setThread(m);
    try { setText(await draftReplyTo(m, msgs.filter((x) => x.parent_id === m.id || x.id === m.id || !x.parent_id))); setErr(''); } catch (e) { fail(e); }
    setBusy('');
  };
  const runFindAll = async (q: string) => { try { setFindAll(await searchWorkspace(ws.id, q)); setErr(''); } catch (e) { fail(e); } };
  const goTo = (m: WsMessage) => { const c = channels.find((x) => x.id === m.channel_id); if (c) open(c); };
  const react = async (m: WsMessage, emoji: string) => {
    setPicker(null);
    const mine = reactions.some((r) => r.message_id === m.id && r.user_id === me.id && r.emoji === emoji);
    setReactions((all) => (mine ? all.filter((r) => !(r.message_id === m.id && r.user_id === me.id && r.emoji === emoji)) : [...all, { message_id: m.id, user_id: me.id, emoji }]));
    try { await toggleReaction(m, emoji, mine); } catch (e) { fail(e); }
  };
  const pinMsg = async (m: WsMessage) => {
    const on = !pinnedMsgs.includes(m.id);
    setPinnedMsgs((p) => (on ? [...p, m.id] : p.filter((x) => x !== m.id)));
    try { await setPinned(m, on); } catch (e) { fail(e); }
  };
  const saveMsg = async (m: WsMessage) => {
    const on = !saved.includes(m.id);
    setSavedIds((p) => (on ? [...p, m.id] : p.filter((x) => x !== m.id)));
    try { await setSaved(m.id, on); } catch (e) { fail(e); }
  };
  const showSaved = async () => { setView('saved'); setThread(null); setShowSide(false); try { setSavedList(await listSaved()); } catch (e) { fail(e); } };
  const saveStatus = async () => { try { await setMyStatus(ws.id, stEmoji, stText); setMembers(await listMembers(ws.id)); setStatusOpen(false); } catch (e) { fail(e); } };
  const saveDesc = async () => {
    if (!ch || descEdit === null) return;
    try { await updateChannel(ch.id, { description: descEdit.trim() || null }); const next = { ...ch, description: descEdit.trim() || null }; setCh(next); setChannels((a) => a.map((x) => (x.id === ch.id ? next : x))); setDescEdit(null); } catch (e) { fail(e); }
  };
  const archive = async () => {
    if (!ch) return;
    try { await updateChannel(ch.id, { archived: !ch.archived }); const next = { ...ch, archived: !ch.archived }; setCh(next); setChannels((a) => a.map((x) => (x.id === ch.id ? next : x))); } catch (e) { fail(e); }
  };
  const startHuddle = async () => {
    if (!ch) return;
    try { await sendMessage(ws, ch.id, huddleMessage(me.name, ch.id), me.name); setErr(''); } catch (e) { fail(e); }
  };
  const buildWith = (ask: string) => {
    if (!ch) return;
    setBuildOpen(false);
    router.push({ pathname: '/', params: { q: buildPrompt(ask, ch.name, msgs) } });
  };
  const markAllRead = () => { const t = nowIso(); channels.forEach((c) => wsPrefs.setRead(ws.id, c.id, t)); setRead(Object.fromEntries(channels.map((c) => [c.id, t]))); };
  const startEdit = (m: WsMessage) => { setEditing(m); setText(m.body); };

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setJump((j) => (j === null ? '' : null)); }
      else if (e.key === 'Escape') { setJump((j) => { if (j !== null) return null; setEditing(null); setPicker(null); setThread((t) => { if (t) return null; setFindOpen(false); return t; }); return j; }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const input = { color: theme.text, backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 14, paddingVertical: 9, fontSize: 15, fontFamily: SANS } as const;
  const label = { color: theme.muted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1.2, fontFamily: SANS } as const;
  const dot = (id: string) => (<View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: online.includes(id) ? '#8FB58A' : 'transparent', borderWidth: 1.5, borderColor: online.includes(id) ? '#8FB58A' : theme.muted }} />);

  const chanRow = (c: Channel) => {
    const u = unread[c.id]; const on = ch?.id === c.id && view === 'channel';
    return (
      <Pressable key={c.id} onPress={() => open(c)} accessibilityRole="button" onLongPress={() => togglePin(c.id)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 12, backgroundColor: on ? theme.accentSoft : 'transparent' }}>
        <Text style={{ color: on ? theme.accent : u ? theme.text : theme.soft, fontWeight: on || u ? '700' : '500', fontSize: 15, flex: 1, fontFamily: SANS }} numberOfLines={1}>{`${chTitle(c)}${c.archived ? ' (archived)' : ''}`}</Text>
        {pins.includes(c.id) ? <Text style={{ color: theme.muted, fontSize: 11 }}>pinned</Text> : null}
        {u && !on ? <View style={{ minWidth: 20, paddingHorizontal: 6, height: 20, borderRadius: 10, backgroundColor: u.mention ? '#E0707F' : theme.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: u.mention ? '#fff' : theme.onAccent, fontSize: 12, fontWeight: '700' }}>{u.n > 99 ? '99+' : u.n}</Text></View> : null}
      </Pressable>
    );
  };
  const normal = channels.filter((c) => !isDm(c) && !c.archived);
  const dms = channels.filter(isDm);

  const sidebar = (
    <View style={{ width: wide ? 280 : '100%', flex: wide ? undefined : 1, borderRightWidth: wide ? 1 : 0, borderRightColor: theme.border, backgroundColor: wide ? theme.surface : theme.bg }}>
      <View style={{ padding: 14, gap: 8 }}>
        <Text style={{ color: theme.text, ...display(22) }} numberOfLines={1}>{ws.name}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ color: theme.muted, fontSize: 12, flex: 1, fontFamily: SANS }}>{`${people} ${people === 1 ? 'person' : 'people'} · code ${ws.invite_code}`}</Text>
          <Chip theme={theme} label={copied ? 'Copied' : 'Copy code'} onPress={copyCode} />
        </View>
        {feats ? (
          <Pressable onPress={() => setStatusOpen((v) => !v)} accessibilityRole="button" style={{ ...input, flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Text style={{ fontSize: 16 }}>{stEmoji || '🙂'}</Text>
            <Text style={{ color: stText ? theme.soft : theme.muted, flex: 1, fontSize: 14, fontFamily: SANS }} numberOfLines={1}>{stText || 'Set your status'}</Text>
          </Pressable>
        ) : null}
        {statusOpen ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {['🙂', '🎧', '🍽️', '🌴', '🤒', '📵', '🚗'].map((e) => <Pressable key={e} onPress={() => setStEmoji(e)}><Text style={{ fontSize: 20, opacity: stEmoji === e ? 1 : 0.5 }}>{e}</Text></Pressable>)}
            </View>
            <TextInput value={stText} onChangeText={setStText} placeholder="What's up?" placeholderTextColor={theme.muted} style={input} />
            <View style={{ flexDirection: 'row', gap: 8 }}><Chip theme={theme} solid label="Save status" onPress={saveStatus} /><Chip theme={theme} label="Clear" onPress={() => { setStEmoji(''); setStText(''); }} /></View>
          </View>
        ) : null}
        <Pressable onPress={() => setJump('')} accessibilityRole="button" style={{ ...input, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: theme.muted, fontSize: 15, fontFamily: SANS }}>Jump to…</Text>
          {Platform.OS === 'web' ? <Text style={{ color: theme.muted, fontSize: 12 }}>Ctrl/⌘ K</Text> : null}
        </Pressable>
        <TextInput placeholder="Search all messages" placeholderTextColor={theme.muted} style={input}
          onChangeText={(q) => { setFindOpen(true); setFilter(''); if (q.trim().length >= 2) runFindAll(q); else setFindAll(null); }} />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: 20, gap: 12 }}>
        {feats ? (
          <Pressable onPress={showSaved} accessibilityRole="button" style={{ paddingVertical: 7, paddingHorizontal: 10, borderRadius: 12, backgroundColor: view === 'saved' ? theme.accentSoft : 'transparent' }}>
            <Text style={{ color: view === 'saved' ? theme.accent : theme.soft, fontSize: 15, fontWeight: '600', fontFamily: SANS }}>{`Saved items${saved.length ? ` (${saved.length})` : ''}`}</Text>
          </Pressable>
        ) : null}
        {feats ? (
          <Pressable onPress={() => { setView('people'); setThread(null); setShowSide(false); }} accessibilityRole="button" style={{ paddingVertical: 7, paddingHorizontal: 10, borderRadius: 12, backgroundColor: view === 'people' ? theme.accentSoft : 'transparent' }}>
            <Text style={{ color: view === 'people' ? theme.accent : theme.soft, fontSize: 15, fontWeight: '600', fontFamily: SANS }}>{`People (${members.length})`}</Text>
          </Pressable>
        ) : null}
        {Object.keys(unread).length ? <Pressable onPress={markAllRead} accessibilityRole="button" style={{ paddingHorizontal: 10 }}><Text style={{ color: theme.accent, fontSize: 13, fontWeight: '600' }}>Mark everything read</Text></Pressable> : null}
        {pins.length ? (
          <View style={{ gap: 2 }}><Text style={{ ...label, paddingHorizontal: 10 }}>Pinned</Text>{channels.filter((c) => pins.includes(c.id)).map(chanRow)}</View>
        ) : null}
        {groupChannels(normal).map((g) => (
          <View key={g.category} style={{ gap: 2 }}><Text style={{ ...label, paddingHorizontal: 10 }}>{g.category}</Text>{g.channels.map(chanRow)}</View>
        ))}
        <Pressable onPress={() => setAdding((v) => !v)} accessibilityRole="button" style={{ paddingHorizontal: 10, paddingVertical: 2 }}>
          <Text style={{ color: theme.accent, fontWeight: '600', fontFamily: SANS }}>+ Channel</Text>
        </Pressable>
        {adding ? (
          <View style={{ gap: 8, paddingHorizontal: 6 }}>
            <TextInput value={newCat} onChangeText={setNewCat} placeholder="Category (optional)" placeholderTextColor={theme.muted} style={input} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput value={newCh} onChangeText={setNewCh} autoFocus onSubmitEditing={makeChannel} placeholder="channel-name" placeholderTextColor={theme.muted} autoCapitalize="none" style={{ ...input, flex: 1, borderColor: theme.accent }} />
              <Chip theme={theme} solid label="Add" onPress={makeChannel} />
            </View>
          </View>
        ) : null}
        {feats ? (
          <View style={{ gap: 2 }}>
            <Text style={{ ...label, paddingHorizontal: 10 }}>Direct messages</Text>
            {dms.map(chanRow)}
            {members.filter((u) => u.user_id !== me.id && !dms.some((d) => dmPartner(d, me.id) === u.user_id)).map((u) => (
              <Pressable key={u.user_id} onPress={() => startDm(u)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, paddingHorizontal: 10 }}>
                {dot(u.user_id)}<Text style={{ color: theme.soft, fontSize: 15, flex: 1, fontFamily: SANS }} numberOfLines={1}>{`${u.status_emoji ?? ''} ${u.display_name}`.trim()}</Text>
              </Pressable>
            ))}
            {members.length <= 1 ? <Text style={{ color: theme.muted, fontSize: 13, paddingHorizontal: 10 }}>Share your invite code and your people show up here.</Text> : null}
          </View>
        ) : null}
        <Text style={{ color: theme.muted, fontSize: 12, paddingHorizontal: 10 }}>Press and hold a channel to pin it.</Text>
      </ScrollView>
    </View>
  );

  const bubble = (r: Row, inThread: boolean) => {
    const m = r.m; const mine = m.user_id === me.id; const n = replies(m.id).length; const hit = !mine && mentions(m.body, me.name);
    const rx = feats ? tally(reactions, m.id, me.id) : [];
    const isPinned = pinnedMsgs.includes(m.id); const isSaved = saved.includes(m.id);
    return (
      <View>
        {r.divider ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 12 }}>
            <View style={{ flex: 1, height: 1, backgroundColor: theme.border }} />
            <Text style={{ color: theme.muted, fontSize: 12, fontWeight: '600', fontFamily: SANS }}>{r.divider}</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: theme.border }} />
          </View>
        ) : null}
        <View style={{ marginVertical: 6, alignItems: mine ? 'flex-end' : 'flex-start', gap: 6 }}>
          {!mine && !r.compact ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: theme.accentSoft, borderWidth: 1, borderColor: theme.accentRing, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 13 }}>{m.author_name.slice(0, 1).toUpperCase()}</Text>
              </View>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 14, fontFamily: SANS }}>{m.author_name}</Text>
              <Text style={{ color: theme.muted, fontSize: 12 }}>{timeLabel(m.created_at)}</Text>
            </View>
          ) : null}
          {mine ? (
            <View style={{ backgroundColor: theme.accent, borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 10, maxWidth: '85%', borderWidth: 1, borderColor: theme.accentRing }}>
              <Text selectable style={{ color: theme.onAccent, fontSize: 16, lineHeight: 22, fontFamily: SANS }}>{linkify(m.body)}</Text>
            </View>
          ) : (
            <View style={{ maxWidth: '92%', paddingLeft: r.compact ? 34 : 34, borderLeftWidth: hit ? 3 : 0, borderLeftColor: theme.accent, marginLeft: hit ? 28 : 0 }}>
              <Markdown text={m.body} serif={FEEL} />
            </View>
          )}
          {rx.length ? (
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', paddingLeft: mine ? 0 : 34 }}>
              {rx.map(([e, c, mineR]) => (
                <Pressable key={e} onPress={() => react(m, e)} accessibilityRole="button" accessibilityLabel={`${e} ${c}`}
                  style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: mineR ? theme.accentSoft : theme.surface, borderWidth: 1, borderColor: mineR ? theme.accent : theme.border }}>
                  <Text style={{ fontSize: 14 }}>{e}</Text><Text style={{ color: mineR ? theme.accent : theme.soft, fontSize: 13, fontWeight: '600' }}>{c}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: mine ? 'flex-end' : 'flex-start', paddingLeft: mine ? 0 : 34 }}>
            {feats ? <Chip theme={theme} label="React" onPress={() => setPicker(picker === m.id ? null : m.id)} /> : null}
            {!inThread ? <Chip theme={theme} label={n ? `${n} ${n === 1 ? 'reply' : 'replies'}` : 'Reply'} onPress={() => setThread(m)} /> : null}
            {!mine ? <Chip theme={theme} label={busy === m.id ? 'Writing…' : 'Suggest a reply'} onPress={() => suggest(m)} /> : null}
            {feats ? <Chip theme={theme} active={isSaved} label={isSaved ? 'Saved' : 'Save'} onPress={() => saveMsg(m)} /> : null}
            {feats ? <Chip theme={theme} active={isPinned} label={isPinned ? 'Unpin' : 'Pin'} onPress={() => pinMsg(m)} /> : null}
            <Chip theme={theme} label="Copy" onPress={() => Clipboard.setStringAsync(m.body)} />
            {mine && feats ? <Chip theme={theme} label="Edit" onPress={() => startEdit(m)} /> : null}
            {mine ? <Chip theme={theme} label="Delete" onPress={() => deleteMessage(m.id).catch(fail)} /> : null}
            {mine ? <Text style={{ color: theme.muted, fontSize: 12, alignSelf: 'center' }}>{`${timeLabel(m.created_at)}${m.edited_at ? ' · edited' : ''}`}</Text> : m.edited_at ? <Text style={{ color: theme.muted, fontSize: 12, alignSelf: 'center' }}>edited</Text> : null}
            {isPinned ? <Text style={{ color: theme.accent, fontSize: 12, alignSelf: 'center' }}>pinned</Text> : null}
          </View>
          {picker === m.id ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 10, borderRadius: 16, backgroundColor: theme.raised, borderWidth: 1, borderColor: theme.border, maxWidth: 340 }}>
              {[...QUICK_EMOJI, ...MORE_EMOJI].map((e) => <Pressable key={e} onPress={() => react(m, e)} accessibilityLabel={`React ${e}`}><Text style={{ fontSize: 22 }}>{e}</Text></Pressable>)}
            </View>
          ) : null}
        </View>
      </View>
    );
  };

  const atMatch = text.match(/(?:^|\s)@([a-zA-Z0-9_.-]*)$/);
  const mentionOptions = atMatch ? [{ user_id: 'here', display_name: 'here' } as Member, ...members.filter((u) => u.user_id !== me.id)]
    .filter((u) => u.display_name.split(' ')[0].toLowerCase().startsWith(atMatch[1].toLowerCase())).slice(0, 5) : [];
  const composer = (
    <View style={{ gap: 6, padding: 12, borderTopWidth: 1, borderTopColor: theme.border }}>
      {err ? <Text style={{ color: '#F0A3A3', fontSize: 14 }}>{err}</Text> : null}
      {mentionOptions.length ? (
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {mentionOptions.map((u) => <Chip key={u.user_id} theme={theme} label={`@${u.display_name.split(' ')[0]}`} onPress={() => setText(text.replace(/@[a-zA-Z0-9_.-]*$/, `@${u.display_name.split(' ')[0]} `))} />)}
        </View>
      ) : null}
      {editing ? <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Text style={{ color: theme.accent, fontSize: 13, fontWeight: '600' }}>Editing your message</Text><Chip theme={theme} label="Cancel" onPress={() => { setEditing(null); setText(''); }} /></View> : null}
      {thread && !editing ? <Text style={{ color: theme.muted, fontSize: 12 }}>{`Replying in thread to ${thread.author_name}`}</Text> : null}
      <Text style={{ color: theme.muted, fontSize: 12, minHeight: 15 }}>{typers.length ? `${typers.slice(0, 2).join(' and ')} ${typers.length > 1 ? 'are' : 'is'} typing…` : ''}</Text>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        <TextInput value={text} onChangeText={(t) => { setText(t); typing.current?.ping(); }} multiline editable={!ch?.archived}
          placeholder={ch?.archived ? 'This channel is archived' : thread ? 'Reply in thread' : `Message ${ch ? chTitle(ch) : ''}  (@ to mention, /poll, /shrug)`} placeholderTextColor={theme.muted}
          onKeyPress={(e) => { const k = e.nativeEvent as unknown as { key: string; shiftKey?: boolean }; if (Platform.OS === 'web' && k.key === 'Enter' && !k.shiftKey) { e.preventDefault?.(); send(); } }}
          style={{ ...input, flex: 1, maxHeight: 140, borderRadius: 22, paddingVertical: 11, fontSize: 16 }} />
        <Chip theme={theme} solid big label={editing ? 'Save' : 'Send'} onPress={send} />
      </View>
    </View>
  );

  const searching = findOpen && findAll !== null;
  const head = view === 'people' ? 'People' : view === 'saved' ? 'Saved items' : view === 'pins' ? 'Pinned messages' : ch ? chTitle(ch) : '';
  const msgCard = (m: WsMessage) => (
    <Pressable key={m.id} onPress={() => goTo(m)} accessibilityRole="button" style={{ backgroundColor: theme.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.border, padding: 12, gap: 2 }}>
      <Text style={{ color: theme.muted, fontSize: 12 }}>{`${channels.find((c) => c.id === m.channel_id)?.name ?? ''} · ${m.author_name} · ${dayLabel(m.created_at)} ${timeLabel(m.created_at)}`}</Text>
      <Text style={{ color: theme.soft, fontSize: 15, fontFamily: SANS }} numberOfLines={4}>{m.body}</Text>
    </Pressable>
  );
  const main = (
    <View style={{ flex: 1, minWidth: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.border, flexWrap: 'wrap' }}>
        {!wide ? <Pressable onPress={() => setShowSide(true)} accessibilityRole="button" hitSlop={8}><Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>Channels</Text></Pressable> : null}
        <Text style={{ color: theme.text, ...display(22), flex: 1 }} numberOfLines={1}>{head}</Text>
        {ch && view !== 'saved' && !isDm(ch) ? <Chip theme={theme} label={pins.includes(ch.id) ? 'Unpin channel' : 'Pin channel'} onPress={() => togglePin(ch.id)} /> : null}
        {feats && ch && view !== 'saved' ? <Chip theme={theme} active={view === 'pins'} label={`Pins${pinnedMsgs.length ? ` (${pinnedMsgs.length})` : ''}`} onPress={() => setView(view === 'pins' ? 'channel' : 'pins')} /> : null}
        {ch && view === 'channel' ? <Chip theme={theme} label="Huddle" onPress={startHuddle} /> : null}
        {ch && view === 'channel' ? <Chip theme={theme} active={buildOpen} label="Build with Authentic" onPress={() => setBuildOpen((v) => !v)} /> : null}
        <Chip theme={theme} solid label={busy === 'catch' ? 'Reading…' : 'Catch me up'} onPress={runCatchUp} />
        <Pressable onPress={onBack} hitSlop={10} accessibilityRole="button"><Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>Back</Text></Pressable>
      </View>
      {ch && !isDm(ch) && view === 'channel' ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 6 }}>
          {descEdit !== null ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput value={descEdit} onChangeText={setDescEdit} autoFocus onSubmitEditing={saveDesc} placeholder="What is this channel for?" placeholderTextColor={theme.muted} style={{ ...input, flex: 1 }} />
              <Chip theme={theme} solid label="Save" onPress={saveDesc} />
            </View>
          ) : feats ? (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Text style={{ color: ch.description ? theme.soft : theme.muted, fontSize: 14, flex: 1, fontFamily: SANS }} numberOfLines={2}>{ch.description || 'No description yet'}</Text>
              <Chip theme={theme} label="Edit description" onPress={() => setDescEdit(ch.description ?? '')} />
              <Chip theme={theme} label={ch.archived ? 'Unarchive' : 'Archive'} onPress={archive} />
            </View>
          ) : null}
          <TextInput value={filter} onChangeText={setFilter} placeholder={`Filter ${chTitle(ch)}`} placeholderTextColor={theme.muted} style={input} />
        </View>
      ) : null}
      {buildOpen ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingTop: 8 }}>
          {BUILD_ASKS.map((b) => <Chip key={b.label} theme={theme} label={b.label} onPress={() => buildWith(b.ask)} />)}
        </View>
      ) : null}
      {view === 'people' ? (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
          {members.map((u) => (
            <View key={u.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.border, padding: 12 }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: theme.accentSoft, borderWidth: 1, borderColor: theme.accentRing, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: theme.accent, fontWeight: '700' }}>{u.display_name.slice(0, 1).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16, fontFamily: SANS }}>{`${u.display_name}${u.user_id === me.id ? ' (you)' : ''}`}</Text>
                <Text style={{ color: theme.muted, fontSize: 13 }}>{`${online.includes(u.user_id) ? 'Online' : 'Offline'}${u.status_text ? ` · ${u.status_emoji ?? ''} ${u.status_text}` : ''}`}</Text>
              </View>
              {u.user_id !== me.id ? <Chip theme={theme} label="Message" onPress={() => startDm(u)} /> : null}
            </View>
          ))}
          <Text style={{ color: theme.muted, fontSize: 13 }}>{`Invite code: ${ws.invite_code}`}</Text>
        </ScrollView>
      ) : view === 'saved' ? (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
          {savedList.map(msgCard)}
          {!savedList.length ? <Text style={{ color: theme.muted }}>Nothing saved yet. Tap Save on any message to keep it here.</Text> : null}
        </ScrollView>
      ) : searching ? (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
          <Text style={label}>{`Search results (${findAll?.length ?? 0})`}</Text>
          {(findAll ?? []).map(msgCard)}
          {!findAll?.length ? <Text style={{ color: theme.muted }}>No messages match.</Text> : null}
        </ScrollView>
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {summary ? (
            <View style={{ margin: 16, marginBottom: 0, padding: 14, borderRadius: 18, backgroundColor: theme.accentSoft, borderWidth: 1, borderColor: theme.accentRing, gap: 6 }}>
              <Text style={{ color: theme.accent, fontWeight: '700', fontFamily: SANS }}>Caught up</Text>
              <Markdown text={summary} serif={FEEL} />
              <View style={{ flexDirection: 'row' }}><Chip theme={theme} label="Dismiss" onPress={() => setSummary(null)} /></View>
            </View>
          ) : null}
          {busy === 'catch' ? <ActivityIndicator color={theme.accent} style={{ marginTop: 12 }} /> : null}
          <FlatList ref={list} data={thread && !wide ? threadRows : rows} keyExtractor={(r) => r.m.id}
            onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
            contentContainerStyle={{ padding: 16, maxWidth: 820, width: '100%', alignSelf: wide ? 'flex-start' : 'center' }}
            ListHeaderComponent={thread && !wide ? (
              <Pressable onPress={() => setThread(null)} accessibilityRole="button" style={{ paddingBottom: 8 }}>
                <Text style={{ color: theme.accent, fontSize: 14 }}>{`‹ Back  ·  Thread on "${thread.body.slice(0, 40)}"`}</Text>
              </Pressable>) : undefined}
            ListEmptyComponent={<Text style={{ color: theme.muted, fontSize: 14 }}>{view === 'pins' ? 'No pinned messages yet.' : filter ? 'Nothing matches that filter.' : thread ? 'No replies yet.' : 'Nothing here yet. Say hello.'}</Text>}
            renderItem={({ item }) => bubble(item, !!thread && !wide)} />
          {!(wide && thread) ? composer : null}
        </KeyboardAvoidingView>
      )}
    </View>
  );

  const threadPane = wide && thread && view !== 'saved' ? (
    <View style={{ width: 380, borderLeftWidth: 1, borderLeftColor: theme.border, backgroundColor: theme.surface }}>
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

  const q = (jump ?? '').toLowerCase().replace(/^#/, '');
  const jumpList = jump === null ? [] : channels.filter((c) => !c.archived && (chTitle(c).toLowerCase().includes(q) || c.name.includes(q))).slice(0, 8);
  const overlay = jump !== null ? (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', paddingTop: 90 }}>
      <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={() => setJump(null)} accessibilityLabel="Close" />
      <View style={{ width: '90%', maxWidth: 480, backgroundColor: theme.bg, borderRadius: 20, borderWidth: 1, borderColor: theme.border, padding: 12, gap: 8 }}>
        <TextInput value={jump} onChangeText={setJump} autoFocus placeholder="Jump to a channel or person" placeholderTextColor={theme.muted} style={input}
          onSubmitEditing={() => jumpList[0] && open(jumpList[0])} />
        {jumpList.map((c) => chanRow(c))}
        {!jumpList.length ? <Text style={{ color: theme.muted, padding: 8 }}>No match.</Text> : null}
      </View>
    </View>
  ) : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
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

/** Makes links in your own bubble tappable (others' messages already are, through Markdown). */
function linkify(body: string) {
  return body.replace(/\*\*/g, '').split(/(https?:\/\/[^\s)]+)/g).map((p, i) => (/^https?:\/\//.test(p)
    ? <Text key={i} onPress={() => Linking.openURL(p)} style={{ textDecorationLine: 'underline', fontWeight: '700' }}>{p}</Text> : p));
}

/** Authentic's pill chip, the same one the chat uses under answers. */
function Chip({ theme, label, onPress, solid, active, big }: { theme: Theme; label: string; onPress: () => void; solid?: boolean; active?: boolean; big?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => ({
        paddingVertical: big ? 11 : 6, paddingHorizontal: big ? 18 : 11, borderRadius: 999, alignItems: 'center', justifyContent: 'center',
        backgroundColor: solid ? theme.accent : pressed ? theme.raised : theme.surface, borderWidth: 1, borderColor: solid ? theme.accentRing : active ? theme.accent : theme.border,
      })}>
      <Text style={{ color: solid ? theme.onAccent : active ? theme.accent : theme.soft, fontSize: big ? 16 : 13, fontWeight: '600', fontFamily: SANS }}>{label}</Text>
    </Pressable>
  );
}
