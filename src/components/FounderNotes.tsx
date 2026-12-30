// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// A small floating side chat on every screen, founder's account only. Type a build note the moment you think of it;
// it goes straight onto the build list (the builder starts right away) and the note shows its real status here.
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { addFounderNote, isFounder, listFounderNotes, noteState, type FounderNote } from '@/lib/founderNotes';
import { useTheme } from '@/lib/theme';
import { SANS } from '@/lib/type';
import { PlusIcon } from './Icons';

export function FounderNotes() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [allowed, setAllowed] = useState(false);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [notes, setNotes] = useState<FounderNote[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const seenDone = useRef<Set<string> | null>(null);
  const [finished, setFinished] = useState(0);

  useEffect(() => { isFounder().then(setAllowed); }, []);

  const load = useCallback(async () => {
    try {
      const rows = await listFounderNotes();
      setNotes(rows);
      const done = new Set(rows.filter((r) => noteState(r.status).done).map((r) => r.id));
      if (seenDone.current) {
        const fresh = [...done].filter((id) => !seenDone.current!.has(id)).length;
        if (fresh) { setFinished((n) => n + fresh); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }
      }
      seenDone.current = done;
    } catch { /* keep what we have */ }
  }, []);

  // Check statuses every few seconds while there is something in flight (faster while the panel is open).
  const pending = notes.some((n) => !noteState(n.status).done && !noteState(n.status).failed);
  useEffect(() => {
    if (!allowed) return;
    const first = setTimeout(load, 0);
    const t = setInterval(load, open ? 5000 : pending ? 15000 : 60000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [allowed, open, pending, load]);

  if (!allowed) return null;

  const send = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true); setError('');
    try { await addFounderNote(t); setText(''); await load(); }
    catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  const bottom = insets.bottom + 96;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 50 }}>
      {open ? (
        <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'flex-end', padding: 12, paddingBottom: bottom, paddingLeft: 12 + insets.left, paddingRight: 12 + insets.right }}>
          <View style={{ width: 320, maxWidth: '100%', maxHeight: 440, backgroundColor: theme.raised, borderRadius: 20, borderWidth: 1, borderColor: theme.border, padding: 14, gap: 10, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 16, elevation: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: theme.text, fontSize: 15, fontWeight: '700', fontFamily: SANS }}>Build notes</Text>
              <Pressable onPress={() => setOpen(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close build notes">
                <Text style={{ color: theme.muted, fontSize: 16 }}>✕</Text>
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 250 }} contentContainerStyle={{ gap: 8 }}>
              {notes.length === 0 ? <Text style={{ color: theme.muted, fontSize: 13, fontFamily: SANS }}>Type a change you want as it comes to you. It is built right away.</Text> : null}
              {notes.map((n) => {
                const s = noteState(n.status);
                const link = n.preview_url || n.pr_url;
                return (
                  <View key={n.id} style={{ backgroundColor: theme.surface, borderRadius: 12, padding: 10, gap: 4 }}>
                    <Text style={{ color: theme.text, fontSize: 14, fontFamily: SANS }}>{n.request}</Text>
                    <Text style={{ color: s.failed ? '#F0A3A3' : s.done ? theme.accent : theme.muted, fontSize: 12, fontWeight: '600', fontFamily: SANS }}>{s.done ? '✓ ' : ''}{s.label}</Text>
                    {n.summary && (s.done || s.failed) ? <Text style={{ color: theme.soft, fontSize: 12, fontFamily: SANS }}>{n.summary.slice(0, 220)}</Text> : null}
                    {link && s.done ? <Pressable onPress={() => Linking.openURL(link)}><Text style={{ color: theme.accent, fontSize: 12, fontFamily: SANS }}>Open {n.preview_url ? 'preview' : 'change'}</Text></Pressable> : null}
                  </View>
                );
              })}
            </ScrollView>
            {error ? <Text style={{ color: '#F0A3A3', fontSize: 12 }}>{error}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
              <TextInput value={text} onChangeText={setText} multiline placeholder="What should change?" placeholderTextColor={theme.muted} selectionColor={theme.accent}
                style={[{ flex: 1, color: theme.text, fontSize: 15, maxHeight: 90, borderWidth: 1, borderColor: theme.border, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, fontFamily: SANS, backgroundColor: theme.surface },
                  Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]} />
              <Pressable onPress={send} disabled={!text.trim() || busy} accessibilityRole="button" accessibilityLabel="Send note"
                style={{ height: 38, paddingHorizontal: 14, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: text.trim() && !busy ? theme.accent : theme.surface }}>
                <Text style={{ color: text.trim() && !busy ? theme.onAccent : theme.muted, fontWeight: '700', fontSize: 14 }}>{busy ? '…' : 'Send'}</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      ) : (
        <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'flex-end', padding: 14, paddingBottom: bottom, paddingLeft: 14 + insets.left, paddingRight: 14 + insets.right }}>
          <Pressable onPress={() => { setOpen(true); setFinished(0); }} accessibilityRole="button" accessibilityLabel="Quick build note"
            style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.accent, opacity: 0.92, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 8, elevation: 6 }}>
            <PlusIcon size={22} color={theme.onAccent} />
            {finished > 0 ? <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 11, fontWeight: '800', color: '#1d2216' }}>{finished}</Text></View> : null}
          </Pressable>
        </View>
      )}
    </View>
  );
}
