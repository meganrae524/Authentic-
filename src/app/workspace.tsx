// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Workspace: your own Slack/Teams-style space inside Authentic. Channels, live messages, thread replies, invite code.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import { useTheme, type Theme } from '@/lib/theme';
import { display } from '@/lib/type';
import { WORK_ENABLED } from '@/lib/flags';
import {
  addChannel, createWorkspace, groupChannels, deleteMessage, joinWorkspace, listChannels, listMessages, listWorkspaces, memberCount,
  myDisplayName, myUserId, sendMessage, timeLabel, watchChannel, type Channel, type Workspace, type WsMessage,
} from '@/lib/workspace';

export default function WorkspaceScreen() {
  const { theme } = useTheme();
  const [spaces, setSpaces] = useState<Workspace[] | null>(null);
  const [ws, setWs] = useState<Workspace | null>(null);
  const [err, setErr] = useState('');
  const [name, setName] = useState('');
  const [you, setYou] = useState('');
  const [code, setCode] = useState('');

  const load = useCallback(async () => {
    try { setSpaces(await listWorkspaces()); setErr(''); } catch (e) { setErr((e as Error).message); setSpaces([]); }
  }, []);
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load]);

  const act = async (fn: () => Promise<string>) => {
    try {
      const id = await fn();
      const list = await listWorkspaces();
      setSpaces(list); setErr(''); setName(''); setCode('');
      setWs(list.find((w) => w.id === id) ?? null);
    } catch (e) { setErr((e as Error).message); }
  };

  const bar = (title: string, onBack: () => void, back = 'Close') => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 6 }}>
      <Text style={{ color: theme.text, ...display(26) }} numberOfLines={1}>{title}</Text>
      <Pressable onPress={onBack} hitSlop={10} accessibilityRole="button"><Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>{back}</Text></Pressable>
    </View>
  );

  if (ws) return <Space theme={theme} ws={ws} bar={bar} onBack={() => setWs(null)} />;

  const input = { color: theme.text, backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16 } as const;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom']}>
      {bar('Workspace', () => (router.canGoBack() ? router.back() : router.replace('/')))}
      <View style={{ padding: 18, gap: 12, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <Text style={{ color: theme.soft, fontSize: 14 }}>Your own team space inside Authentic. Channels, live messages and threads, with the people you invite.</Text>
        <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', marginTop: 6 }}>Connected apps</Text>
        {WORK_ENABLED ? (
          <Pressable onPress={() => router.push('/work')} accessibilityRole="button"
            style={{ backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 14 }}>
            <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>Slack and Microsoft Teams</Text>
            <Text style={{ color: theme.muted, fontSize: 14, marginTop: 2 }}>Connect your accounts and triage both in one list.</Text>
          </Pressable>
        ) : <Text style={{ color: theme.muted, fontSize: 14 }}>Slack and Teams connections are coming to the iPhone app soon.</Text>}
        <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', marginTop: 6 }}>Authentic workspaces</Text>
        {spaces === null ? <ActivityIndicator color={theme.accent} /> : spaces.map((w) => (
          <Pressable key={w.id} onPress={() => setWs(w)} accessibilityRole="button"
            style={{ backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 14 }}>
            <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>{w.name}</Text>
          </Pressable>
        ))}
        {err ? <Text style={{ color: '#F0A3A3', fontSize: 14 }}>{err}</Text> : null}
        <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', marginTop: 6 }}>Your name in the workspace</Text>
        <TextInput value={you} onChangeText={setYou} placeholder="Your name" placeholderTextColor={theme.muted} style={input} />
        <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', marginTop: 6 }}>Start a workspace</Text>
        <TextInput value={name} onChangeText={setName} placeholder="Workspace name" placeholderTextColor={theme.muted} style={input} />
        <Btn theme={theme} label="Create workspace" onPress={() => act(() => createWorkspace(name, you))} />
        <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', marginTop: 6 }}>Join with an invite code</Text>
        <TextInput value={code} onChangeText={setCode} autoCapitalize="none" placeholder="Invite code" placeholderTextColor={theme.muted} style={input} />
        <Btn theme={theme} label="Join" onPress={() => act(() => joinWorkspace(code, you))} />
      </View>
    </SafeAreaView>
  );
}

function Space({ theme, ws, bar, onBack }: { theme: Theme; ws: Workspace; bar: (t: string, b: () => void, l?: string) => React.ReactNode; onBack: () => void }) {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [ch, setCh] = useState<Channel | null>(null);
  const [msgs, setMsgs] = useState<WsMessage[]>([]);
  const [thread, setThread] = useState<WsMessage | null>(null);
  const [text, setText] = useState('');
  const [newCh, setNewCh] = useState('');
  const [newCat, setNewCat] = useState('');
  const [adding, setAdding] = useState(false);
  const [me, setMe] = useState({ id: '', name: 'Me' });
  const [people, setPeople] = useState(1);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const list = useRef<FlatList<WsMessage>>(null);

  useEffect(() => {
    (async () => {
      try {
        const [c, id, name, n] = await Promise.all([listChannels(ws.id), myUserId(), myDisplayName(ws.id), memberCount(ws.id)]);
        setChannels(c); setMe({ id, name }); setPeople(n); setCh((cur) => cur ?? c[0] ?? null);
      } catch (e) { setErr((e as Error).message); }
    })();
  }, [ws.id]);

  useEffect(() => {
    if (!ch) return;
    listMessages(ch.id).then(setMsgs).catch((e) => setErr(e.message));
    return watchChannel(ch.id,
      (m) => setMsgs((all) => (all.some((x) => x.id === m.id) ? all : [...all, m])),
      (id) => setMsgs((all) => all.filter((x) => x.id !== id)));
  }, [ch]);

  const top = msgs.filter((m) => !m.parent_id);
  const replies = (id: string) => msgs.filter((m) => m.parent_id === id);
  const shown = thread ? replies(thread.id) : top;

  const send = async () => {
    if (!ch || !text.trim()) return;
    const t = text; setText('');
    try { await sendMessage(ws, ch.id, t, me.name, thread?.id); Haptics.selectionAsync().catch(() => {}); setErr(''); }
    catch (e) { setText(t); setErr((e as Error).message); }
  };
  const makeChannel = async () => {
    try { const c = await addChannel(ws.id, newCh, newCat); setChannels((a) => [...a, c].sort((x, y) => x.name.localeCompare(y.name))); setCh(c); setAdding(false); setNewCh(''); setNewCat(''); setErr(''); }
    catch (e) { setErr((e as Error).message); }
  };
  const copy = async () => { await Clipboard.setStringAsync(ws.invite_code); setCopied(true); setTimeout(() => setCopied(false), 1500); };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom']}>
      {bar(ws.name, onBack, 'Back')}
      <View style={{ paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ color: theme.muted, fontSize: 13, flex: 1 }}>{`${people} ${people === 1 ? 'person' : 'people'} · invite code ${ws.invite_code}`}</Text>
        <Btn theme={theme} small label={copied ? 'Copied' : 'Copy code'} onPress={copy} />
      </View>
      <View style={{ paddingHorizontal: 18, paddingVertical: 10, gap: 10 }}>
        {groupChannels(channels).map((g) => (
          <View key={g.category} style={{ gap: 6 }}>
            <Text style={{ color: theme.muted, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>{g.category}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {g.channels.map((c) => (
                <Pressable key={c.id} onPress={() => { setThread(null); setMsgs([]); setCh(c); }} accessibilityRole="button"
                  style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: ch?.id === c.id ? theme.accent : theme.surface, borderWidth: 1, borderColor: theme.border }}>
                  <Text style={{ color: ch?.id === c.id ? theme.onAccent : theme.text, fontWeight: '600' }}>{`# ${c.name}`}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
        <Pressable onPress={() => setAdding((v) => !v)} accessibilityRole="button" style={{ paddingVertical: 4 }}>
          <Text style={{ color: theme.accent, fontWeight: '600' }}>+ Channel</Text>
        </Pressable>
      </View>
      {adding ? (
        <View style={{ gap: 8, paddingHorizontal: 18, paddingBottom: 8 }}>
          <TextInput value={newCat} onChangeText={setNewCat} placeholder="Category (optional, e.g. Projects)" placeholderTextColor={theme.muted}
            style={{ color: theme.text, backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 14, paddingVertical: 8, fontSize: 16 }} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput value={newCh} onChangeText={setNewCh} autoFocus onSubmitEditing={makeChannel} placeholder="channel-name" placeholderTextColor={theme.muted} autoCapitalize="none"
              style={{ flex: 1, color: theme.text, backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.accent, paddingHorizontal: 14, paddingVertical: 8, fontSize: 16 }} />
            <Btn theme={theme} small label="Add" onPress={makeChannel} />
          </View>
        </View>
      ) : null}
      {thread ? (
        <Pressable onPress={() => setThread(null)} style={{ paddingHorizontal: 18, paddingBottom: 6 }} accessibilityRole="button">
          <Text style={{ color: theme.accent, fontSize: 14 }}>{`‹ Back to #${ch?.name}  ·  Thread on "${thread.body.slice(0, 40)}"`}</Text>
        </Pressable>
      ) : null}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList ref={list} data={shown} keyExtractor={(m) => m.id}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          contentContainerStyle={{ padding: 18, gap: 12, maxWidth: 760, width: '100%', alignSelf: 'center' }}
          ListEmptyComponent={<Text style={{ color: theme.muted, fontSize: 14 }}>{thread ? 'No replies yet.' : `Nothing in #${ch?.name ?? 'here'} yet. Say hello.`}</Text>}
          renderItem={({ item: m }) => {
            const mine = m.user_id === me.id;
            const n = replies(m.id).length;
            return (
              <View style={{ gap: 3 }}>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'baseline' }}>
                  <Text style={{ color: mine ? theme.accent : theme.text, fontWeight: '700', fontSize: 15 }}>{m.author_name}</Text>
                  <Text style={{ color: theme.muted, fontSize: 12 }}>{timeLabel(m.created_at)}</Text>
                </View>
                <Text selectable style={{ color: theme.soft, fontSize: 16 }}>{m.body}</Text>
                <View style={{ flexDirection: 'row', gap: 14 }}>
                  {!thread ? (
                    <Pressable onPress={() => setThread(m)} accessibilityRole="button" hitSlop={6}>
                      <Text style={{ color: theme.muted, fontSize: 13 }}>{n ? `${n} ${n === 1 ? 'reply' : 'replies'}` : 'Reply in thread'}</Text>
                    </Pressable>
                  ) : null}
                  {mine ? <Pressable onPress={() => deleteMessage(m.id).catch((e) => setErr(e.message))} accessibilityRole="button" hitSlop={6}><Text style={{ color: theme.muted, fontSize: 13 }}>Delete</Text></Pressable> : null}
                </View>
              </View>
            );
          }} />
        {err ? <Text style={{ color: '#F0A3A3', fontSize: 14, paddingHorizontal: 18 }}>{err}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: theme.border, alignItems: 'flex-end' }}>
          <TextInput value={text} onChangeText={setText} multiline placeholder={thread ? 'Reply in thread' : `Message #${ch?.name ?? ''}`} placeholderTextColor={theme.muted}
            onKeyPress={(e) => { const k = e.nativeEvent as unknown as { key: string; shiftKey?: boolean }; if (Platform.OS === 'web' && k.key === 'Enter' && !k.shiftKey) { e.preventDefault?.(); send(); } }}
            style={{ flex: 1, maxHeight: 120, color: theme.text, backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16 }} />
          <Btn theme={theme} label="Send" onPress={send} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Btn({ theme, label, onPress, small }: { theme: Theme; label: string; onPress: () => void; small?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={{ backgroundColor: theme.accent, borderRadius: 12, paddingHorizontal: small ? 12 : 16, paddingVertical: small ? 6 : 10, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: theme.onAccent, fontWeight: '600', fontSize: small ? 13 : 16 }}>{label}</Text>
    </Pressable>
  );
}
