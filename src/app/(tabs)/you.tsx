// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// You: everything Authentic knows about you (memories you can see, edit and delete) and your files.
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { WEB_TAB_INSET } from '@/lib/layout';
import { addMemory, deleteMemory, listMemories, updateMemory, type MemoryRow, CATEGORY_NAMES } from '@/lib/memories';
import { FileViewer, type ViewerItem } from '@/components/FileViewer';
import { deleteFile, listFiles, openFileUrl, signedUrls, type StoredFile } from '@/lib/attach';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';

export default function You() {
  const { theme } = useTheme();
  const [mems, setMems] = useState<MemoryRow[] | null>(null);
  const [files, setFiles] = useState<StoredFile[] | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [viewing, setViewing] = useState<ViewerItem | null>(null);
  const [newText, setNewText] = useState('');
  const [editing, setEditing] = useState<{ id: string; content: string } | null>(null);
  const [msg, setMsg] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [m, f] = await Promise.all([listMemories().catch(() => null), listFiles().catch(() => null)]);
    setMems(m ?? []);
    setFiles(f ?? []);
    const imgs = (f ?? []).filter((x) => x.type.startsWith('image/')).map((x) => x.path);
    signedUrls(imgs).then(setThumbs).catch(() => {});
    if (!m) setMsg("Couldn't load your memories. Pull down to try again.");
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const confirm = (title: string, go: () => void) => {
    if (Platform.OS === 'web') { if (globalThis.confirm?.(title)) go(); return; }
    Alert.alert(title, undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: go }]);
  };

  const add = async () => {
    const t = newText.trim();
    if (!t) return;
    Haptics.selectionAsync().catch(() => {});
    setNewText('');
    try { const row = await addMemory(t); setMems((m) => [row, ...(m ?? [])]); setMsg('Saved. Authentic will use this from now on.'); }
    catch { setMsg("Couldn't save that. Try again."); setNewText(t); }
  };

  const saveEdit = async () => {
    if (!editing) return;
    const e = editing;
    setEditing(null);
    if (!e.content.trim()) return;
    try { await updateMemory(e.id, e.content.trim()); setMems((m) => (m ?? []).map((x) => (x.id === e.id ? { ...x, content: e.content.trim() } : x))); }
    catch { setMsg("Couldn't save that change."); }
  };

  const groups = (mems ?? []).reduce<Record<string, MemoryRow[]>>((acc, m) => {
    const k = CATEGORY_NAMES[m.category ?? ''] ? (m.category as string) : 'other';
    (acc[k] ??= []).push(m);
    return acc;
  }, {});
  const order = Object.keys(CATEGORY_NAMES).filter((k) => groups[k]?.length);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg, paddingTop: WEB_TAB_INSET }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: 18, paddingBottom: 140, maxWidth: 760, width: '100%', alignSelf: 'center' }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={theme.accent} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        <Text style={{ color: theme.text, ...display(34) }}>You</Text>
        <Text style={{ color: theme.muted, fontSize: 15, marginTop: 4, marginBottom: 18 }}>
          What Authentic knows about you. It learns as you talk, and you can add, change or delete anything.
        </Text>

        {/* Tell it something */}
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
          <TextInput value={newText} onChangeText={setNewText} placeholder="Tell Authentic something about you…" placeholderTextColor={theme.muted}
            onSubmitEditing={add} returnKeyType="done" multiline
            style={{ flex: 1, color: theme.text, fontSize: 16, backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 14, paddingVertical: 12, maxHeight: 120 }} />
          <Pressable onPress={add} disabled={!newText.trim()} accessibilityRole="button" accessibilityLabel="Save memory"
            style={{ justifyContent: 'center', paddingHorizontal: 16, borderRadius: 14, backgroundColor: newText.trim() ? theme.accent : theme.raised }}>
            <Text style={{ color: newText.trim() ? theme.onAccent : theme.muted, fontWeight: '700' }}>Save</Text>
          </Pressable>
        </View>
        {msg ? <Text style={{ color: theme.soft, fontSize: 13, marginBottom: 8 }}>{msg}</Text> : null}

        <Pressable onPress={() => router.push('/setup')} accessibilityRole="button"
          style={({ pressed }) => ({ marginTop: 6, marginBottom: 18, padding: 14, borderRadius: 16, backgroundColor: pressed ? theme.raised : theme.surface, borderWidth: 1, borderColor: theme.border })}>
          <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>How your brain works</Text>
          <Text style={{ color: theme.muted, fontSize: 13, marginTop: 2 }}>{"Retake the quick questions: how you like hard news, how you take things in, what helps when you're stressed"}</Text>
        </Pressable>

        {/* Memories */}
        <Text style={{ color: theme.text, fontSize: 20, fontWeight: '700', marginBottom: 6 }}>Memories</Text>
        {mems === null ? <ActivityIndicator color={theme.accent} style={{ marginVertical: 20 }} /> : null}
        {mems && !mems.length ? (
          <Text style={{ color: theme.muted, fontSize: 15, marginVertical: 10 }}>Nothing yet. Chat with Authentic or add something above and it shows up here.</Text>
        ) : null}
        {order.map((k) => (
          <View key={k} style={{ marginTop: 12 }}>
            <Text style={{ color: theme.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1, marginBottom: 6 }}>{CATEGORY_NAMES[k].toUpperCase()}</Text>
            <View style={{ backgroundColor: theme.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' }}>
              {groups[k].map((m, i) => (
                <View key={m.id} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: theme.border, paddingVertical: 12, paddingHorizontal: 14 }}>
                  {editing?.id === m.id ? (
                    <View style={{ gap: 8 }}>
                      <TextInput value={editing.content} onChangeText={(t) => setEditing({ id: m.id, content: t })} multiline autoFocus
                        style={{ color: theme.text, fontSize: 15, borderWidth: 1, borderColor: theme.accent, borderRadius: 10, padding: 10 }} />
                      <View style={{ flexDirection: 'row', gap: 16 }}>
                        <Pressable onPress={saveEdit} hitSlop={8}><Text style={{ color: theme.accent, fontWeight: '700' }}>Save</Text></Pressable>
                        <Pressable onPress={() => setEditing(null)} hitSlop={8}><Text style={{ color: theme.muted }}>Cancel</Text></Pressable>
                      </View>
                    </View>
                  ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                      <Text selectable style={{ flex: 1, color: theme.text, fontSize: 15, lineHeight: 21 }}>{m.content}</Text>
                      <Pressable onPress={() => setEditing({ id: m.id, content: m.content })} hitSlop={8} accessibilityLabel="Edit memory">
                        <Text style={{ color: theme.muted, fontSize: 15 }}>✎</Text>
                      </Pressable>
                      <Pressable onPress={() => confirm('Delete this memory?', async () => {
                        try { await deleteMemory(m.id); setMems((all) => (all ?? []).filter((x) => x.id !== m.id)); } catch { setMsg("Couldn't delete that."); }
                      })} hitSlop={8} accessibilityLabel="Delete memory">
                        <Text style={{ color: theme.muted, fontSize: 15 }}>✕</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              ))}
            </View>
          </View>
        ))}

        {/* Files */}
        <Text style={{ color: theme.text, fontSize: 20, fontWeight: '700', marginTop: 28, marginBottom: 6 }}>Files</Text>
        <Text style={{ color: theme.muted, fontSize: 14, marginBottom: 8 }}>{"Photos and files you've shared in chat. Tap + in the chat box to add more."}</Text>
        {files === null ? <ActivityIndicator color={theme.accent} style={{ marginVertical: 20 }} /> : null}
        {files && !files.length ? <Text style={{ color: theme.muted, fontSize: 15 }}>No files yet.</Text> : null}
        {files?.length ? (
          <View style={{ backgroundColor: theme.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' }}>
            {files.map((f, i) => (
              <View key={f.path} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: i ? 1 : 0, borderTopColor: theme.border, paddingVertical: 10, paddingHorizontal: 14 }}>
                <Pressable style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }} accessibilityRole="button" accessibilityLabel={`Open ${f.name}`}
                  onPress={async () => { try { setViewing({ name: f.name, type: f.type, url: thumbs[f.path] ?? (await openFileUrl(f.path)) }); } catch { setMsg("Couldn't open that file."); } }}>
                  {f.type.startsWith('image/') && thumbs[f.path] ? (
                    <Image source={{ uri: thumbs[f.path] }} style={{ width: 48, height: 48, borderRadius: 8, backgroundColor: theme.raised }} />
                  ) : (
                    <View style={{ width: 48, height: 48, borderRadius: 8, backgroundColor: theme.raised, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontSize: 22 }}>{f.type.startsWith('image/') ? '🖼' : '📄'}</Text>
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ color: theme.text, fontSize: 15 }}>{f.name}</Text>
                    <Text style={{ color: theme.muted, fontSize: 12 }}>{f.size ? `${Math.max(1, Math.round(f.size / 1024))} KB` : ''}</Text>
                  </View>
                  <Text style={{ color: theme.muted, fontSize: 18 }}>›</Text>
                </Pressable>
                <Pressable onPress={() => confirm(`Delete ${f.name}?`, async () => {
                  try { await deleteFile(f.path); setFiles((all) => (all ?? []).filter((x) => x.path !== f.path)); } catch { setMsg("Couldn't delete that file."); }
                })} hitSlop={8} accessibilityLabel={`Delete ${f.name}`}>
                  <Text style={{ color: theme.muted, fontSize: 15 }}>✕</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
      <FileViewer item={viewing} onClose={() => setViewing(null)} />
    </SafeAreaView>
  );
}
