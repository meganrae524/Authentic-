// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Menu (☰ on Chat): new chat, search, every saved conversation filtered by Space, and links to You, Replies and Settings.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { deleteConversation, listConversations, renameConversation, setConversationSpace, when, type Conversation } from '@/lib/chats';
import { SPACES, spaceName, type SpaceKey } from '@/lib/spaces';
import { useSpace } from '@/lib/spaceContext';
import { useTheme, type Theme } from '@/lib/theme';
import { display } from '@/lib/type';
import { isOwner } from '@/lib/plan';
import { runCopy, runExport } from '@/lib/exportData';
import { CRM_ENABLED, DOCS_ENABLED, EXPORT_ENABLED, IMPORT_ENABLED, DAY_ENABLED, KNOW_ENABLED, OSINT_ENABLED, PODCAST_ENABLED, WORK_ENABLED } from '@/lib/flags';
import { AddBuildSheet } from '@/components/AddBuildSheet';

function Row({ theme, icon, label, onPress }: { theme: Theme; icon: string; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: pressed ? theme.raised : 'transparent' })}>
      <Text style={{ fontSize: 18, width: 24, textAlign: 'center', color: theme.text }}>{icon}</Text>
      <Text style={{ color: theme.text, fontSize: 16 }}>{label}</Text>
    </Pressable>
  );
}

export default function Menu() {
  const { theme } = useTheme();
  const [chats, setChats] = useState<Conversation[] | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  // Spaces are a lens: the list opens on the Space you're in, and picking one here moves the whole app there.
  const { space, setSpace } = useSpace();
  const [adding, setAdding] = useState(false);
  const [owner, setOwner] = useState(false);
  useEffect(() => { isOwner().then(setOwner); }, []);
  const [notice, setNotice] = useState('');

  const load = useCallback((s: string, sp: SpaceKey) => {
    listConversations(s, sp).then((c) => { setChats(c); setError(''); }).catch(() => setError("Couldn't load your chats. Pull down or reopen to try again."));
  }, []);

  useFocusEffect(useCallback(() => { load(search, space); }, [load, search, space]));
  useEffect(() => {
    const t = setTimeout(() => load(search, space), 250);
    return () => clearTimeout(t);
  }, [search, space, load]);

  const pickSpace = (k: SpaceKey) => {
    if (k === space) return;
    Haptics.selectionAsync().catch(() => {});
    setChats(null);
    setSpace(k);
  };

  const moveTo = async (c: Conversation, k: SpaceKey) => {
    try {
      await setConversationSpace(c.id, k);
      const next = k === 'all' ? null : k;
      // Moved out of the Space being shown: it leaves this list.
      setChats((all) => (all ?? []).flatMap((x) => (x.id !== c.id ? [x] : space !== 'all' && next !== space ? [] : [{ ...x, space: next }])));
    } catch { setError("Couldn't move that chat."); }
  };

  const chooseSpace = (c: Conversation) => {
    Alert.alert('Move to a Space', c.title, [
      ...SPACES.filter((s) => s.key !== 'all' && s.key !== c.space).map((s) => ({ text: `${s.icon}  ${s.name}`, onPress: () => moveTo(c, s.key) })),
      ...(c.space ? [{ text: 'No Space', onPress: () => moveTo(c, 'all') }] : []),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  };

  const open = (id: string) => {
    Haptics.selectionAsync().catch(() => {});
    router.dismissTo({ pathname: '/', params: { c: id } });
  };

  const remove = (c: Conversation) => {
    const go = async () => {
      try { await deleteConversation(c.id); setChats((all) => (all ?? []).filter((x) => x.id !== c.id)); } catch { setError("Couldn't delete that chat."); }
    };
    if (Platform.OS === 'web') { if (globalThis.confirm?.(`Delete "${c.title}"?`)) go(); return; }
    Alert.alert('Delete this chat?', c.title, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: go }]);
  };

  const exportChat = (c: Conversation) => {
    const go = async () => {
      try { setNotice(await runExport({ chats: c.id, memories: false, buildList: false }, c.title)); setError(''); }
      catch (e) { setError(e instanceof Error ? e.message : "Couldn't export that chat."); }
    };
    const msg = 'This file holds your private conversation. Only share it with people and places you trust.';
    if (Platform.OS === 'web') { if (globalThis.confirm?.(`Export "${c.title}"?\n\n${msg}`)) go(); return; }
    Alert.alert('Export this chat?', msg, [{ text: 'Cancel', style: 'cancel' }, { text: 'Export', onPress: go }]);
  };

  const copyChat = async (c: Conversation) => {
    try { setNotice(await runCopy({ chats: c.id, memories: false, buildList: false })); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't copy that chat."); }
  };

  const actions = (c: Conversation) => {
    if (Platform.OS === 'web') {
      // Web has no action sheet, so offer the same choices as a numbered prompt.
      const picks: [string, () => void][] = [
        ['Rename', () => setRenaming({ id: c.id, title: c.title })],
        ['Move to a Space', () => {
          const sp = SPACES.filter((x) => x.key !== 'all');
          const n = Number(globalThis.prompt?.(`Move "${c.title}" to which Space?\n\n${sp.map((x, i) => `${i + 1}. ${x.name}`).join('\n')}\n0. No Space`));
          if (n === 0) moveTo(c, 'all'); else if (n >= 1 && n <= sp.length) moveTo(c, sp[n - 1].key);
        }],
        ...(EXPORT_ENABLED ? ([['Copy as text', () => copyChat(c)], ['Export', () => exportChat(c)]] as [string, () => void][]) : []),
        ['Delete', () => remove(c)],
      ];
      const n = Number(globalThis.prompt?.(`${c.title}\n\n${picks.map(([l], i) => `${i + 1}. ${l}`).join('\n')}\n\nType a number`));
      if (n >= 1 && n <= picks.length) picks[n - 1][1]();
      return;
    }
    Alert.alert(c.title, c.space ? `In ${spaceName(c.space)}` : undefined, [
      { text: 'Rename', onPress: () => setRenaming({ id: c.id, title: c.title }) },
      { text: 'Move to a Space', onPress: () => chooseSpace(c) },
      ...(EXPORT_ENABLED ? [{ text: 'Copy as text', onPress: () => copyChat(c) }, { text: 'Export', onPress: () => exportChat(c) }] : []),
      { text: 'Delete', style: 'destructive' as const, onPress: () => remove(c) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const saveRename = async () => {
    if (!renaming) return;
    const r = renaming;
    setRenaming(null);
    try { await renameConversation(r.id, r.title); setChats((all) => (all ?? []).map((x) => (x.id === r.id ? { ...x, title: r.title.trim() || 'Chat' } : x))); } catch { setError("Couldn't rename that chat."); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 }}>
        <Text style={{ color: theme.text, ...display(28) }}>Chats</Text>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.text, fontSize: 16 }}>✕</Text>
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: 10, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <Row theme={theme} icon="✎" label="New chat" onPress={() => router.dismissTo({ pathname: '/', params: { fresh: String(Date.now()) } })} />
        <Row theme={theme} icon="▦" label="Everything: all features" onPress={() => { router.back(); router.push('/hub'); }} />
        <Row theme={theme} icon="◎" label="You: memories & files" onPress={() => { router.back(); router.navigate('/you'); }} />
        <Row theme={theme} icon="⌘" label="Command center" onPress={() => { router.back(); router.push('/command'); }} />
        <Row theme={theme} icon="✉" label="Replies in your voice" onPress={() => { router.back(); router.push('/replies'); }} />
        <Row theme={theme} icon="#" label="Authentic Workforce: team & Slack/Teams" onPress={() => { router.back(); router.push('/workspace'); }} />
        {WORK_ENABLED ? <Row theme={theme} icon="✦" label="Work: Slack & Teams" onPress={() => { router.back(); router.push('/work'); }} /> : null}
        {CRM_ENABLED ? <Row theme={theme} icon="$" label="Salesforce: tasks, leads & deals" onPress={() => { router.back(); router.push('/crm'); }} /> : null}
        {PODCAST_ENABLED ? <Row theme={theme} icon="◉" label="Podcast: host, play & share your show" onPress={() => { router.back(); router.push('/podcast'); }} /> : null}
        {DOCS_ENABLED ? <Row theme={theme} icon="▤" label="Documents: templates & PDFs" onPress={() => { router.back(); router.push('/docs'); }} /> : null}
        {OSINT_ENABLED ? <Row theme={theme} icon="⌕" label="Research (OSINT)" onPress={() => { router.back(); router.push('/osint'); }} /> : null}
        {IMPORT_ENABLED ? <Row theme={theme} icon="⇩" label="Import from ChatGPT, Claude, Gemini" onPress={() => { router.back(); router.push('/import'); }} /> : null}
        {DAY_ENABLED ? <Row theme={theme} icon="☾" label="Your day: daily read & getting started" onPress={() => { router.back(); router.push('/day'); }} /> : null}
        {KNOW_ENABLED ? <Row theme={theme} icon="✦" label="Know yourself: quick tests" onPress={() => { router.back(); router.push('/know'); }} /> : null}
        {owner ? <Row theme={theme} icon="✚" label="Add to build list" onPress={() => setAdding(true)} /> : null}
        {owner ? <Row theme={theme} icon="☰" label="Build list" onPress={() => { router.back(); router.push('/buildlist'); }} /> : null}
        {owner ? <Row theme={theme} icon="⎇" label="Repo visibility checker" onPress={() => { router.back(); router.push('/repocheck'); }} /> : null}
        <Row theme={theme} icon="⚙" label="Settings" onPress={() => { router.back(); router.push('/settings'); }} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 4, paddingTop: 10 }}
          accessibilityRole="tablist" accessibilityLabel="Filter chats by Space">
          {SPACES.map((s) => {
            const on = s.key === space;
            return (
              <Pressable key={s.key} onPress={() => pickSpace(s.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityHint={s.blurb}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999,
                  backgroundColor: on ? theme.accent : theme.surface, borderWidth: 1, borderColor: on ? theme.accent : theme.border }}>
                <Text style={{ color: on ? theme.onAccent : theme.soft, fontSize: 13 }}>{s.icon}</Text>
                <Text style={{ color: on ? theme.onAccent : theme.text, fontSize: 14, fontWeight: on ? '600' : '400' }}>{s.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <TextInput value={search} onChangeText={setSearch} placeholder="Search chats" placeholderTextColor={theme.muted}
          style={{ marginTop: 8, marginHorizontal: 4, color: theme.text, fontSize: 16, backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 14, paddingVertical: 10 }} />
        {error ? <Text style={{ color: '#F0A3A3', fontSize: 14, marginTop: 8, marginHorizontal: 6 }}>{error}</Text> : null}
        {notice ? <Text style={{ color: theme.muted, fontSize: 14, marginTop: 8, marginHorizontal: 6 }}>{notice}</Text> : null}
        {renaming ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, marginHorizontal: 4 }}>
            <TextInput value={renaming.title} onChangeText={(t) => setRenaming({ ...renaming, title: t })} autoFocus onSubmitEditing={saveRename}
              style={{ flex: 1, color: theme.text, fontSize: 16, backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.accent, paddingHorizontal: 14, paddingVertical: 10 }} />
            <Pressable onPress={saveRename} accessibilityRole="button" style={{ justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12, backgroundColor: theme.accent }}>
              <Text style={{ color: theme.onAccent, fontWeight: '600' }}>Save</Text>
            </Pressable>
          </View>
        ) : null}
        <AddBuildSheet visible={adding} onClose={() => setAdding(false)} />
      </View>

      {chats === null ? (
        <ActivityIndicator color={theme.accent} style={{ marginTop: 30 }} />
      ) : (
        <FlatList
          data={chats}
          keyExtractor={(c) => c.id}
          style={{ marginTop: 8 }}
          contentContainerStyle={{ paddingHorizontal: 10, paddingBottom: 40, maxWidth: 760, width: '100%', alignSelf: 'center' }}
          ListEmptyComponent={
            <Text style={{ color: theme.muted, fontSize: 15, textAlign: 'center', marginTop: 30, paddingHorizontal: 30 }}>
              {search ? 'No chats match that.'
                : space !== 'all' ? `No chats in ${spaceName(space)} yet. New chats you start here land in this Space, or long-press any chat to move it in.`
                : 'Your chats will show up here. Every conversation is saved automatically.'}
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable onPress={() => open(item.id)} onLongPress={() => actions(item)} accessibilityRole="button" accessibilityHint="Long-press to rename or delete"
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13, paddingHorizontal: 14, borderRadius: 14, backgroundColor: pressed ? theme.raised : 'transparent' })}>
              {space === 'all' && item.space ? (
                <Text accessibilityLabel={spaceName(item.space)} style={{ color: theme.accent, fontSize: 13, width: 16, textAlign: 'center' }}>
                  {SPACES.find((s) => s.key === item.space)?.icon}
                </Text>
              ) : null}
              <Text numberOfLines={1} style={{ flex: 1, color: theme.text, fontSize: 16 }}>{item.title}</Text>
              <Text style={{ color: theme.muted, fontSize: 12 }}>{when(item.updated_at)}</Text>
              {EXPORT_ENABLED ? (
                <Pressable onPress={() => exportChat(item)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Export ${item.title}`}>
                  <Text style={{ color: theme.muted, fontSize: 16, paddingHorizontal: 4 }}>⤓</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={() => actions(item)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Options for ${item.title}`}>
                <Text style={{ color: theme.muted, fontSize: 18, paddingHorizontal: 4 }}>⋯</Text>
              </Pressable>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}
