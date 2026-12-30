// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Import: bring your chats and memories from ChatGPT, Claude, Gemini and Wispr Flow into Authentic.
// Files are read on this device, previewed with counts, and only what you keep is saved. No AI is used
// and nothing is sent to a third party. Off on iOS until App Store approval (lib/flags).
import { useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { readAsStringAsync } from 'expo-file-system/legacy';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { IMPORT_ENABLED } from '@/lib/flags';
import { base64ToBytes } from '@/lib/attach';
import { emptyResult, memoriesFromText, parseFile, SOURCE_NAMES, type ImportedChat, type ImportedMemory, type ParseResult } from '@/lib/importers';
import { chatDupKey, existingChatKeys, existingMemoryTexts, saveImport } from '@/lib/importSave';

const GUIDES: { name: string; steps: string[]; link: string; linkLabel: string; file: string }[] = [
  { name: 'ChatGPT', link: 'https://chatgpt.com/#settings/DataControls', linkLabel: 'Open ChatGPT data controls',
    file: 'The zip ChatGPT emails you (or just its conversations.json).',
    steps: ['Open the link and sign in.', 'Tap Data controls → Export data → Confirm export.', 'Open the email from OpenAI and download the zip.', 'Pick that zip here. For memories: Settings → Personalization → Manage memories, copy them, and paste below.'] },
  { name: 'Claude', link: 'https://claude.ai/settings/data-privacy-controls', linkLabel: 'Open Claude privacy settings',
    file: 'The zip Claude emails you (or its conversations.json / memories.json).',
    steps: ['Open the link and sign in.', 'Tap Export data.', 'Open the email from Anthropic and download the zip.', 'Pick that zip here.'] },
  { name: 'Gemini', link: 'https://takeout.google.com/settings/takeout/custom/myactivity', linkLabel: 'Open Google Takeout',
    file: 'Google Takeout zip with My Activity → Gemini Apps (JSON format).',
    steps: ['Open the link and sign in.', 'Tap All activity data included → pick only "Gemini Apps" → OK.', 'Next step → Export once → Create export. Under "Activity records", choose the JSON format.', 'Download the zip from the email Google sends, then pick it here.'] },
  { name: 'Wispr Flow', link: 'https://wisprflow.ai', linkLabel: 'Open Wispr Flow',
    file: 'Notes or dictation history as text, markdown, CSV or JSON.',
    steps: ['Wispr has no one-tap export. Open the note or history in Wispr Flow and copy or export it as text.', 'Pick that file here, or paste the text into the box below.'] },
  { name: 'Instagram', link: 'https://accountscenter.instagram.com/info_and_permissions/dyi/', linkLabel: 'Open Instagram Download your information',
    file: 'The zip Instagram prepares (choose JSON format). Only your bio and your own post captions are read; messages are skipped.',
    steps: ['Open the link and sign in.', 'Tap Export your information → Create export → pick your Instagram profile.', 'Choose Export to device, set Format to JSON, and start the export.', 'When Instagram says it is ready (up to a day), download the zip and pick it here.'] },
];

type Kept = { chats: Set<string>; memories: Set<string> };

export default function ImportScreen() {
  const { theme } = useTheme();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [res, setRes] = useState<ParseResult>(emptyResult);
  const [skip, setSkip] = useState<Kept>({ chats: new Set(), memories: new Set() });
  const [open, setOpen] = useState<string | null>(null);
  const [paste, setPaste] = useState('');
  const [dups, setDups] = useState({ chats: 0, memories: 0 });
  const [done, setDone] = useState('');

  const chats = res.chats, memories = res.memories;
  const counts = useMemo(() => {
    const by: Record<string, number> = {};
    for (const c of chats) by[c.source] = (by[c.source] ?? 0) + 1;
    return by;
  }, [chats]);
  const keepChats = chats.filter((c) => !skip.chats.has(c.key));
  const keepMems = memories.filter((m) => !skip.memories.has(m.key));
  const msgCount = keepChats.reduce((n, c) => n + c.messages.length, 0);

  const add = async (r: ParseResult) => {
    const [ck, mk] = await Promise.all([existingChatKeys().catch(() => new Set<string>()), existingMemoryTexts().catch(() => new Set<string>())]);
    const seenC = new Set(res.chats.map((c) => c.key)), seenM = new Set(res.memories.map((m) => m.key));
    let dc = 0, dm = 0;
    const newChats = r.chats.filter((c) => { if (seenC.has(c.key)) return false; if (ck.has(chatDupKey(c))) { dc++; return false; } return true; });
    const newMems = r.memories.filter((m) => { if (seenM.has(m.key)) return false; if (mk.has(m.content.trim().toLowerCase())) { dm++; return false; } return true; });
    setRes({ chats: [...res.chats, ...newChats], memories: [...res.memories, ...newMems], notes: [...res.notes, ...r.notes] });
    setDups((d) => ({ chats: d.chats + dc, memories: d.memories + dm }));
  };

  const pick = async () => {
    setError(''); setDone('');
    try {
      const out = await DocumentPicker.getDocumentAsync({ type: ['application/zip', 'application/json', 'text/*', 'application/octet-stream', '*/*'], multiple: true, copyToCacheDirectory: true });
      if (out.canceled) return;
      for (const a of out.assets) {
        if (a.size && a.size > 400 * 1024 * 1024) { setError(`${a.name} is over 400 MB. Re-export just the conversations, or pick the conversations.json inside it.`); continue; }
        setBusy(`Reading ${a.name}…`);
        await new Promise((r) => setTimeout(r, 30)); // let the spinner paint before the heavy work
        const bytes = Platform.OS === 'web'
          ? new Uint8Array(await (a.file ? a.file.arrayBuffer() : (await fetch(a.uri)).arrayBuffer()))
          : base64ToBytes(await readAsStringAsync(a.uri, { encoding: 'base64' }));
        await add(parseFile(a.name, bytes));
      }
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn't read that file. If it's huge, pick the conversations.json from inside the zip instead.");
    } finally { setBusy(''); }
  };

  const addPaste = async () => {
    const t = paste.trim();
    if (!t) return;
    setError(''); setDone('');
    await add({ chats: [], memories: memoriesFromText(t, 'text'), notes: [] });
    setPaste('');
  };

  const toggle = (kind: keyof Kept, key: string) => setSkip((s) => {
    const n = new Set(s[kind]); if (n.has(key)) n.delete(key); else n.add(key); return { ...s, [kind]: n };
  });

  const save = async () => {
    setError(''); setDone(''); setBusy('Saving…');
    try {
      await saveImport(keepChats, keepMems, (d, t) => setBusy(`Saving… ${d} of ${t}`));
      setDone(`Saved ${keepChats.length} chat${keepChats.length === 1 ? '' : 's'} and ${keepMems.length} memor${keepMems.length === 1 ? 'y' : 'ies'}. They're in your Chats and You tab now.`);
      setRes(emptyResult()); setSkip({ chats: new Set(), memories: new Set() }); setDups({ chats: 0, memories: 0 });
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save. Try again."); }
    finally { setBusy(''); }
  };

  const btn = (label: string, onPress: () => void, primary = false, disabled = false) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={{ paddingVertical: 12, paddingHorizontal: 18, borderRadius: 14, alignItems: 'center', opacity: disabled ? 0.5 : 1,
        backgroundColor: primary ? theme.accent : theme.surface, borderWidth: primary ? 0 : 1, borderColor: theme.border }}>
      <Text style={{ color: primary ? theme.onAccent : theme.text, fontWeight: '600', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );

  const card = { backgroundColor: theme.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.border, padding: 14, marginTop: 12 } as const;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 }}>
        <Text style={{ color: theme.text, ...display(28) }}>Import</Text>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.text, fontSize: 16 }}>✕</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60, maxWidth: 760, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        {!IMPORT_ENABLED ? (
          <Text style={{ color: theme.soft, fontSize: 15 }}>Import is coming to the iPhone app soon. It&apos;s on the web version and Android now.</Text>
        ) : (
          <>
            <Text style={{ color: theme.soft, fontSize: 15, lineHeight: 22 }}>
              Bring your chats and memories from ChatGPT, Claude, Gemini, Wispr Flow and Instagram so Authentic knows you. Files are read on this device, you see counts before anything is saved, and nothing is sent to anyone.
            </Text>

            <Text style={{ color: theme.text, fontWeight: '600', fontSize: 16, marginTop: 20 }}>1. Get your export</Text>
            {GUIDES.map((g) => (
              <View key={g.name} style={card}>
                <Pressable onPress={() => setOpen(open === g.name ? null : g.name)} accessibilityRole="button" style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: theme.text, fontSize: 16 }}>{g.name}</Text>
                  <Text style={{ color: theme.muted }}>{open === g.name ? '–' : '+'}</Text>
                </Pressable>
                {open === g.name ? (
                  <View style={{ marginTop: 10, gap: 6 }}>
                    <Text style={{ color: theme.muted, fontSize: 14 }}>You need: {g.file}</Text>
                    {g.steps.map((s, i) => <Text key={i} style={{ color: theme.soft, fontSize: 14, lineHeight: 20 }}>{i + 1}. {s}</Text>)}
                    <Pressable onPress={() => Linking.openURL(g.link)} accessibilityRole="link"><Text style={{ color: theme.accent, fontSize: 15, marginTop: 4 }}>{g.linkLabel} ↗</Text></Pressable>
                  </View>
                ) : null}
              </View>
            ))}

            <Text style={{ color: theme.text, fontWeight: '600', fontSize: 16, marginTop: 24 }}>2. Pick the file</Text>
            <View style={{ marginTop: 10 }}>{btn(busy ? busy : 'Choose export file(s)', pick, true, !!busy)}</View>
            {busy ? <ActivityIndicator color={theme.accent} style={{ marginTop: 10 }} /> : null}
            <Text style={{ color: theme.muted, fontSize: 13, marginTop: 8 }}>Zips, conversations.json, memories.json, Gemini activity files, or Wispr notes. Big files are fine; only the chats are read out of a zip.</Text>

            <Text style={{ color: theme.soft, fontSize: 14, marginTop: 16 }}>Or paste memories (one per line), like the ChatGPT &ldquo;Manage memories&rdquo; list:</Text>
            <TextInput value={paste} onChangeText={setPaste} multiline placeholder="Likes olive green and pink…" placeholderTextColor={theme.muted}
              style={{ marginTop: 8, minHeight: 90, color: theme.text, fontSize: 15, backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 12, textAlignVertical: 'top' }} />
            <View style={{ marginTop: 8 }}>{btn('Add pasted memories', addPaste, false, !paste.trim())}</View>

            {error ? <Text style={{ color: '#F0A3A3', fontSize: 14, marginTop: 14 }}>{error}</Text> : null}
            {res.notes.map((n, i) => <Text key={i} style={{ color: '#E5B567', fontSize: 14, marginTop: 8 }}>{n}</Text>)}
            {done ? <Text style={{ color: '#9DC48A', fontSize: 15, marginTop: 14 }}>{done}</Text> : null}

            {chats.length || memories.length ? (
              <>
                <Text style={{ color: theme.text, fontWeight: '600', fontSize: 16, marginTop: 24 }}>3. Check and save</Text>
                <View style={card}>
                  <Text style={{ color: theme.text, fontSize: 15 }}>
                    {keepChats.length} chat{keepChats.length === 1 ? '' : 's'} ({msgCount.toLocaleString()} messages) and {keepMems.length} memor{keepMems.length === 1 ? 'y' : 'ies'} will be saved.
                  </Text>
                  <Text style={{ color: theme.muted, fontSize: 13, marginTop: 4 }}>
                    {Object.entries(counts).map(([k, n]) => `${SOURCE_NAMES[k as keyof typeof SOURCE_NAMES]}: ${n}`).join(' · ')}
                    {dups.chats || dups.memories ? `  ·  Skipped ${dups.chats + dups.memories} already in Authentic` : ''}
                  </Text>
                </View>

                {chats.length ? <Text style={{ color: theme.muted, fontSize: 13, marginTop: 14 }}>Tap a chat to leave it out.</Text> : null}
                {chats.slice(0, 300).map((c: ImportedChat) => <Row key={c.key} theme={theme} off={skip.chats.has(c.key)} onPress={() => toggle('chats', c.key)}
                  main={c.title} sub={`${SOURCE_NAMES[c.source]} · ${c.messages.length} msgs · ${c.at.slice(0, 10)}`} />)}
                {chats.length > 300 ? <Text style={{ color: theme.muted, fontSize: 13, marginTop: 8 }}>Showing the first 300 of {chats.length}. All of them are saved unless you skip them.</Text> : null}
                {memories.length ? <Text style={{ color: theme.muted, fontSize: 13, marginTop: 14 }}>Memories. Tap to leave one out.</Text> : null}
                {memories.slice(0, 300).map((m: ImportedMemory) => <Row key={m.key} theme={theme} off={skip.memories.has(m.key)} onPress={() => toggle('memories', m.key)} main={m.content} sub={SOURCE_NAMES[m.source]} />)}

                <View style={{ marginTop: 18, gap: 10 }}>
                  {btn(busy.startsWith('Saving') ? busy : `Save ${keepChats.length} chats and ${keepMems.length} memories`, save, true, !!busy || (!keepChats.length && !keepMems.length))}
                  {btn('Start over', () => { setRes(emptyResult()); setSkip({ chats: new Set(), memories: new Set() }); setDups({ chats: 0, memories: 0 }); }, false, !!busy)}
                </View>
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ theme, main, sub, off, onPress }: { theme: ReturnType<typeof useTheme>['theme']; main: string; sub: string; off: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: !off }}
      style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 9, opacity: off ? 0.4 : 1 }}>
      <Text style={{ color: theme.accent, fontSize: 18 }}>{off ? '○' : '●'}</Text>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={2} style={{ color: theme.text, fontSize: 15, textDecorationLine: off ? 'line-through' : 'none' }}>{main}</Text>
        <Text style={{ color: theme.muted, fontSize: 12 }}>{sub}</Text>
      </View>
    </Pressable>
  );
}
