// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Replies: your texts and emails, answered the way you would.
import { useCallback, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import { useTheme, type Theme } from '@/lib/theme';
import {
  draftFor, draftFromScreenshot, listModes, newShortcutKey, pickScreenshot, SHORTCUT_URL, listReplies, scanNow, send, sendFromPhone, setMode, updateReply,
  type ContactMode, type Reply,
} from '@/lib/replies';

const serif = Platform.select({ ios: 'Georgia', default: 'serif' });
const SECTIONS: { title: string; hint: string; match: (r: Reply) => boolean }[] = [
  { title: 'Needs you', hint: 'Money, plans or something personal. Check these before they go.', match: (r) => r.status === 'needs_you' || r.status === 'failed' },
  { title: 'Ready to send', hint: "Written the way you'd say it. Edit anything, then send.", match: (r) => r.status === 'pending' },
  { title: 'Sending', hint: 'Your Mac sends these within a minute.', match: (r) => r.status === 'approved' || r.status === 'sending' },
  { title: 'Sent', hint: '', match: (r) => r.status === 'sent' },
];
const MODE_LABEL: Record<ContactMode, string> = { ask: 'Ask me first', auto: 'Auto-reply', never: 'Never reply' };

export default function Replies() {
  const { theme } = useTheme();
  const [rows, setRows] = useState<Reply[]>([]);
  const [modes, setModes] = useState<Record<string, ContactMode>>({});
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [paste, setPaste] = useState('');
  const [pasteKind, setPasteKind] = useState<'text' | 'email'>('text');
  const [showSkipped, setShowSkipped] = useState(false);
  const [showIphone, setShowIphone] = useState(false);
  const [key, setKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, m] = await Promise.all([listReplies(), listModes()]);
      setRows(r); setModes(m);
    } catch (e) { setMsg((e as Error).message); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true); setMsg(null);
    try { const m = await fn(); if (m) setMsg(m); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); await load(); }
    catch (e) { setMsg((e as Error).message); }
    finally { setBusy(false); }
  };

  const check = () => run(async () => {
    const r = await scanNow();
    return r.drafted || r.skipped ? `Wrote ${r.drafted} repl${r.drafted === 1 ? 'y' : 'ies'}${r.skipped ? `, skipped ${r.skipped} you wouldn't answer` : ''}.` : 'Nothing new waiting on you.';
  });

  const write = () => run(async () => {
    if (!paste.trim()) return 'Paste the text or email first.';
    await draftFor(paste.trim(), pasteKind);
    setPaste('');
    return 'Written. It\'s at the top of your list.';
  });

  const fromScreenshot = () => run(async () => {
    const img = await pickScreenshot();
    if (!img) return;
    await draftFromScreenshot(img, pasteKind, paste.trim() || undefined);
    setPaste('');
    return 'Read it and wrote your reply. It\'s at the top of your list.';
  });

  const draftOf = (r: Reply) => edits[r.id] ?? r.draft ?? '';

  const doSend = (r: Reply) => run(async () => {
    const how = await send(r, draftOf(r));
    return how === 'mac' ? `Sending to ${r.contact_name ?? r.handle} from your Mac.` : undefined;
  });

  const mode = (r: Reply, m: ContactMode) => run(async () => {
    if (!r.handle) return;
    await setMode(r.handle, r.contact_name, m);
    if (m === 'never') await updateReply(r.id, { status: 'skipped' });
    return m === 'auto' ? `${r.contact_name ?? r.handle}: Authentic will reply on its own (anything that needs you still waits for you).` : undefined;
  });

  const skipped = rows.filter((r) => r.status === 'skipped');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={{ padding: 18, paddingBottom: 80, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={theme.accent} />}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: theme.text, fontSize: 34, fontFamily: serif }}>Replies</Text>
          <Pressable onPress={() => router.back()} hitSlop={10}><Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>Done</Text></Pressable>
        </View>
        <Text style={{ color: theme.soft, fontSize: 14 }}>Your texts and emails, answered the way you would. Your Mac checks every minute.</Text>

        <Button theme={theme} label={busy ? 'Working…' : 'Check my messages now'} onPress={check} disabled={busy} />

        {/* iPhone auto-reply (no Mac) */}
        <Card theme={theme}>
          <Pressable onPress={() => setShowIphone((v) => !v)}>
            <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>Auto-reply on iPhone (no Mac needed)</Text>
            <Text style={{ color: theme.muted, fontSize: 13, marginTop: 2 }}>{showIphone ? 'Hide steps' : 'One-time setup in Apple\'s Shortcuts app, about 3 minutes'}</Text>
          </Pressable>
          {showIphone && (
            <View style={{ gap: 10 }}>
              <Button theme={theme} label={key ? 'Copy my key' : 'Get my key'} disabled={busy}
                onPress={() => key ? Clipboard.setStringAsync(key).then(() => setMsg('Key copied.')) : run(async () => { const k = await newShortcutKey(); setKey(k.key); await Clipboard.setStringAsync(k.key); return 'Key made and copied. Keep it private: it lets your Shortcut answer texts as you.'; })} />
              {key ? <Text selectable style={{ color: theme.text, fontSize: 13, backgroundColor: theme.raised, padding: 10, borderRadius: 10 }}>{key}</Text> : null}
              {[
                'Open the Shortcuts app → Automation → + (top right) → Message.',
                'Sender → Choose → pick the people Authentic should answer. Leave Message Contains empty.',
                'Pick "Run Immediately" (turn off "Notify When Run" if you like) → Next → New Blank Automation.',
                `Add action "Get Contents of URL". URL: ${SHORTCUT_URL}`,
                'Tap the arrow on it → Method: POST → Headers: add x-authentic-key = your key → Request Body: JSON → add three Text fields: action = shortcut · from = Shortcut Input › Sender · message = Shortcut Input › Content.',
                'Add action "Get Dictionary Value" → Key: reply.',
                'Add action "If" → Dictionary Value → has any value.',
                'Inside the If, add "Send Message" → Message: Dictionary Value → Recipients: Shortcut Input › Sender. Turn off "Show When Run". Tap Done.',
              ].map((t, i) => (
                <Text key={i} style={{ color: theme.soft, fontSize: 14 }}>{`${i + 1}. ${t}`}</Text>
              ))}
              <Text style={{ color: theme.muted, fontSize: 13 }}>
                {"Authentic only sends when it's sure. Money, plans, or anything personal waits here in Needs you, and it skips texts you'd normally leave."}
              </Text>
              <Chip theme={theme} label="Copy the URL" onPress={() => Clipboard.setStringAsync(SHORTCUT_URL).then(() => setMsg('URL copied.'))} />
            </View>
          )}
        </Card>

        {/* Paste anything */}
        <Card theme={theme}>
          <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>Reply to anything</Text>
          <Text style={{ color: theme.muted, fontSize: 13 }}>Screenshot the conversation (or paste it). Your own bubbles teach it how you talk to this person.</Text>
          <Button theme={theme} label="Reply from a screenshot" onPress={fromScreenshot} disabled={busy} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip theme={theme} on={pasteKind === 'text'} label="Text" onPress={() => setPasteKind('text')} />
            <Chip theme={theme} on={pasteKind === 'email'} label="Email" onPress={() => setPasteKind('email')} />
          </View>
          <TextInput value={paste} onChangeText={setPaste} multiline placeholder="…or paste a text or email here (with a screenshot, use this to say what you want to get across)" placeholderTextColor={theme.muted}
            style={{ color: theme.text, backgroundColor: theme.raised, borderRadius: 10, padding: 10, fontSize: 15, minHeight: 90, textAlignVertical: 'top' }} />
          <Button theme={theme} label="Write my reply" onPress={write} disabled={busy} />
        </Card>

        {msg ? <Text style={{ color: theme.soft, fontSize: 14 }}>{msg}</Text> : null}
        {loading ? <ActivityIndicator color={theme.accent} /> : null}

        {SECTIONS.map((s) => {
          const list = rows.filter(s.match);
          if (!list.length) return null;
          return (
            <View key={s.title} style={{ gap: 10 }}>
              <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6 }}>{`${s.title} · ${list.length}`}</Text>
              {s.hint ? <Text style={{ color: theme.muted, fontSize: 13 }}>{s.hint}</Text> : null}
              {list.slice(0, s.title === 'Sent' ? 15 : 50).map((r) => (
                <Card key={r.id} theme={theme}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600', flex: 1 }}>{r.contact_name ?? r.handle ?? (r.channel === 'email' ? 'Email' : 'Message')}</Text>
                    <Text style={{ color: theme.muted, fontSize: 12 }}>{r.channel === 'imessage' ? 'iMessage' : r.channel === 'email' ? 'Email' : 'Text'}</Text>
                  </View>
                  <View style={{ backgroundColor: theme.raised, borderRadius: 12, padding: 10 }}>
                    <Text style={{ color: theme.soft, fontSize: 14 }} numberOfLines={6}>{r.incoming}</Text>
                  </View>
                  {r.reason && (r.status === 'needs_you') ? <Text style={{ color: theme.accent, fontSize: 13 }}>{r.reason}</Text> : null}
                  {r.status === 'failed' && r.error ? <Text style={{ color: theme.accent, fontSize: 13 }}>{`Didn't send: ${r.error}`}</Text> : null}

                  {r.status === 'sent' || r.status === 'approved' || r.status === 'sending' ? (
                    <Text style={{ color: theme.text, fontSize: 15 }}>{r.draft}</Text>
                  ) : (
                    <>
                      <TextInput value={draftOf(r)} onChangeText={(t) => setEdits((e) => ({ ...e, [r.id]: t }))} multiline
                        style={{ color: theme.text, borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 10, fontSize: 15, minHeight: 60, textAlignVertical: 'top' }} />
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        <Chip theme={theme} on label={r.channel === 'imessage' ? 'Send' : r.channel === 'email' ? 'Open in Mail' : 'Open in Messages'} onPress={() => doSend(r)} />
                        {r.channel === 'imessage' && Platform.OS !== 'web' ? <Chip theme={theme} label="Send from iPhone" onPress={() => run(() => sendFromPhone(r, draftOf(r)))} /> : null}
                        <Chip theme={theme} label="Skip" onPress={() => run(() => updateReply(r.id, { status: 'skipped' }))} />
                      </View>
                    </>
                  )}

                  {r.channel === 'imessage' && r.handle ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {(['ask', 'auto', 'never'] as ContactMode[]).map((m) => (
                        <Chip key={m} theme={theme} small on={(modes[r.handle!] ?? 'ask') === m} label={MODE_LABEL[m]} onPress={() => mode(r, m)} />
                      ))}
                    </View>
                  ) : null}
                </Card>
              ))}
            </View>
          );
        })}

        {skipped.length ? (
          <Pressable onPress={() => setShowSkipped((v) => !v)}>
            <Text style={{ color: theme.muted, fontSize: 14 }}>{`${showSkipped ? 'Hide' : 'Show'} ${skipped.length} you wouldn't answer`}</Text>
          </Pressable>
        ) : null}
        {showSkipped && skipped.slice(0, 40).map((r) => (
          <Card key={r.id} theme={theme}>
            <Text style={{ color: theme.text, fontWeight: '600' }}>{r.contact_name ?? r.handle}</Text>
            <Text style={{ color: theme.soft, fontSize: 14 }} numberOfLines={3}>{r.incoming}</Text>
            {r.reason ? <Text style={{ color: theme.muted, fontSize: 12 }}>{r.reason}</Text> : null}
            {r.draft ? <Chip theme={theme} label="Reply anyway" onPress={() => run(() => updateReply(r.id, { status: 'pending' }))} /> : null}
          </Card>
        ))}

        {!loading && !rows.length ? (
          <Text style={{ color: theme.muted, fontSize: 14 }}>
            Nothing yet. Make sure the Authentic Mac helper is updated and running (Settings → iMessages → Mac setup steps), then tap Check my messages now.
          </Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Card({ children, theme }: { children: React.ReactNode; theme: Theme }) {
  return <View style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.border, gap: 10 }}>{children}</View>;
}

function Chip({ theme, label, on, onPress, small }: { theme: Theme; label: string; on?: boolean; onPress: () => void; small?: boolean }) {
  return (
    <Pressable onPress={onPress} style={{ paddingVertical: small ? 6 : 8, paddingHorizontal: small ? 10 : 12, borderRadius: 999, backgroundColor: on ? theme.accent : theme.raised }}>
      <Text style={{ color: on ? theme.bg : theme.text, fontSize: small ? 12 : 13, fontWeight: '600' }}>{label}</Text>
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
