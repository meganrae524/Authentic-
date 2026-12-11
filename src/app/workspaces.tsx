// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Workspaces: Chat, Clinical (SOAP) and Vault logs. "Log directly" saves instantly on this device.
import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/lib/theme';
import { deleteEntry, listEntries, logDirectly, soapParts, SOAP_TEMPLATE, WORKSPACES, type LogEntry, type WorkspaceId } from '@/lib/workspaces';

const serif = Platform.select({ ios: 'Georgia', default: 'serif' });

export default function Workspaces() {
  const { theme } = useTheme();
  const [ws, setWs] = useState<WorkspaceId>('chat');
  const [drafts, setDrafts] = useState<Record<WorkspaceId, string>>({ chat: '', clinical: '', legal: '' });
  const [entries, setEntries] = useState<Record<WorkspaceId, LogEntry[]>>(() => ({
    chat: listEntries('chat'), clinical: listEntries('clinical'), legal: listEntries('legal'),
  }));
  const [msg, setMsg] = useState<string | null>(null);
  const cur = WORKSPACES.find((w) => w.id === ws)!;
  const text = drafts[ws];
  const setText = (t: string) => setDrafts((d) => ({ ...d, [ws]: t }));
  const refresh = (w: WorkspaceId) => setEntries((e) => ({ ...e, [w]: listEntries(w) }));

  const log = () => {
    const saved = logDirectly(ws, text);
    if (!saved) { setMsg(text.trim() ? "Couldn't save that on this device." : 'Type something to log first.'); return; }
    setText(''); setMsg('Logged.'); refresh(ws);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  const remove = (e: LogEntry) => {
    const go = () => { deleteEntry(ws, e.id); refresh(ws); };
    if (Platform.OS === 'web') { if (window.confirm('Delete this entry? This can\'t be undone.')) go(); }
    else Alert.alert('Delete this entry?', "This can't be undone.", [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: go }]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: 60, gap: 12, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: theme.text, fontSize: 34, fontFamily: serif }}>Workspaces</Text>
          <Pressable onPress={() => router.back()} hitSlop={10}><Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>Done</Text></Pressable>
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          {WORKSPACES.map((w) => {
            const on = w.id === ws;
            return (
              <Pressable key={w.id} onPress={() => { setWs(w.id); setMsg(null); }} accessibilityRole="button" accessibilityState={{ selected: on }}
                style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: on ? theme.accent : theme.border, backgroundColor: on ? theme.accent : theme.surface }}>
                <Text style={{ color: on ? theme.onAccent : theme.text, fontWeight: '600', fontSize: 15 }}>{w.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={{ color: theme.soft, fontSize: 14 }}>{cur.hint} Separate from every other workspace and from your chats, and never sent to the AI.</Text>

        <View style={{ backgroundColor: theme.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.border, padding: 12, gap: 10 }}>
          <TextInput value={text} onChangeText={setText} multiline placeholder={cur.placeholder} placeholderTextColor={theme.muted}
            accessibilityLabel={`New ${cur.label} entry`}
            style={{ color: theme.text, fontSize: 16, minHeight: ws === 'clinical' ? 130 : 80, textAlignVertical: 'top' }} />
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            {ws === 'clinical' ? (
              <Pressable onPress={() => setText(text.trim() ? text : SOAP_TEMPLATE)} accessibilityRole="button"
                style={{ paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.raised }}>
                <Text style={{ color: theme.text, fontSize: 14 }}>SOAP template</Text>
              </Pressable>
            ) : null}
            <View style={{ flex: 1 }} />
            <Pressable onPress={log} accessibilityRole="button" accessibilityLabel="Log directly"
              style={{ paddingVertical: 10, paddingHorizontal: 18, borderRadius: 12, backgroundColor: theme.accent }}>
              <Text style={{ color: theme.onAccent, fontWeight: '700', fontSize: 15 }}>Log directly</Text>
            </Pressable>
          </View>
          {msg ? <Text style={{ color: theme.soft, fontSize: 13 }}>{msg}</Text> : null}
        </View>

        {entries[ws].length === 0 ? (
          <Text style={{ color: theme.muted, fontSize: 15, textAlign: 'center', marginTop: 20 }}>Nothing logged here yet.</Text>
        ) : entries[ws].map((e) => {
          const soap = soapParts(e.text);
          return (
            <Pressable key={e.id} onLongPress={() => remove(e)} accessibilityHint="Long-press to delete"
              style={{ backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 12, gap: 6 }}>
              <Text style={{ color: theme.muted, fontSize: 12 }}>{new Date(e.at).toLocaleString()}</Text>
              {soap ? soap.map((p) => (
                <Text key={p.label} selectable style={{ color: theme.text, fontSize: 15 }}><Text style={{ color: theme.accent, fontWeight: '700' }}>{p.label}  </Text>{p.body}</Text>
              )) : <Text selectable style={{ color: theme.text, fontSize: 15 }}>{e.text}</Text>}
            </Pressable>
          );
        })}
        {entries[ws].length ? <Text style={{ color: theme.muted, fontSize: 12, textAlign: 'center' }}>Long-press an entry to delete it.</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
