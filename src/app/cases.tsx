// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Investigation cases: keep Research results together, grade sources, add notes, export a cited PDF.
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { OSINT_ENABLED } from '@/lib/flags';
import { addNote, deleteCase, exportCasePdf, GRADES, loadCases, newCase, removeItem, removeNote, setGrade, toggleClosed } from '@/lib/cases';

export default function Cases() {
  const { theme } = useTheme();
  const [cases, setCases] = useState(loadCases);
  const [openId, setOpenId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const open = cases.find((c) => c.id === openId);

  const card = { backgroundColor: theme.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.border, gap: 8 } as const;
  const btn = (label: string, on: () => void, primary?: boolean) => (
    <Pressable key={label} onPress={on} accessibilityRole="button" style={{ paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999, backgroundColor: primary ? theme.accent : theme.raised }}>
      <Text style={{ color: primary ? theme.onAccent : theme.text, fontSize: 13, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: 80, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={{ color: theme.text, ...display(30) }}>Cases</Text>
            <Text style={{ color: theme.muted, fontSize: 13 }}>Investigation files · this device only</Text>
          </View>
          <Pressable onPress={() => (open ? setOpenId(null) : router.back())} hitSlop={10} accessibilityRole="button">
            <Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>{open ? 'All cases' : 'Done'}</Text>
          </Pressable>
        </View>

        {!OSINT_ENABLED ? <Text style={{ color: theme.soft, fontSize: 15 }}>Cases come to the iPhone app with Research. They are on the web version now.</Text> : null}

        {OSINT_ENABLED && !open ? (
          <>
            <View style={card}>
              <TextInput value={title} onChangeText={setTitle} placeholder="New case name (a deal, a vendor, a listing…)" placeholderTextColor={theme.muted}
                style={{ color: theme.text, backgroundColor: theme.raised, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 }} />
              {btn('Start case', () => { setCases(newCase(title)); setTitle(''); }, true)}
            </View>
            {!cases.length ? <Text style={{ color: theme.soft, fontSize: 14, lineHeight: 20 }}>No cases yet. Run a check in Research, tap Save to case, and it lands here with a source grade and a fingerprint.</Text> : null}
            {cases.map((c) => (
              <Pressable key={c.id} onPress={() => { setOpenId(c.id); setMsg(''); }} accessibilityRole="button" style={({ pressed }) => ({ ...card, opacity: pressed ? 0.85 : 1 })}>
                <Text style={{ color: theme.text, fontSize: 16, fontWeight: '700' }}>{c.title}{c.closed ? ' · closed' : ''}</Text>
                <Text style={{ color: theme.muted, fontSize: 13 }}>{c.items.length} findings · {c.notes.length} notes · opened {new Date(c.created).toLocaleDateString()}</Text>
              </Pressable>
            ))}
          </>
        ) : null}

        {OSINT_ENABLED && open ? (
          <>
            <Text style={{ color: theme.text, fontSize: 20, fontWeight: '700' }}>{open.title}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {btn('Export PDF', async () => { try { setMsg(await exportCasePdf(open)); } catch { setMsg('Could not make the PDF.'); } }, true)}
              {btn('Research', () => router.push('/osint'))}
              {btn(open.closed ? 'Reopen' : 'Close case', () => setCases(toggleClosed(open.id)))}
              {btn('Delete', () => { setCases(deleteCase(open.id)); setOpenId(null); })}
            </View>
            {msg ? <Text style={{ color: theme.soft, fontSize: 14 }}>{msg}</Text> : null}

            <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '700' }}>FINDINGS</Text>
            {!open.items.length ? <Text style={{ color: theme.soft, fontSize: 14 }}>Nothing saved yet. Use Save to case on a Research result.</Text> : null}
            {open.items.map((i) => (
              <View key={i.id} style={card}>
                <Text style={{ color: theme.text, fontSize: 15, fontWeight: '700' }}>{i.report.verdict.headline}</Text>
                <Text style={{ color: theme.muted, fontSize: 12 }} numberOfLines={1}>{i.report.kind} · {i.report.target}</Text>
                <Text selectable style={{ color: theme.muted, fontSize: 11 }}>Fingerprint {i.hash.slice(0, 16)} · {new Date(i.report.checkedAt).toLocaleString()}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {GRADES.map((g) => (
                    <Pressable key={g.key} onPress={() => setCases(setGrade(open.id, i.id, g.key))} accessibilityRole="button" accessibilityLabel={g.label}
                      style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: i.grade === g.key ? theme.accent : theme.raised }}>
                      <Text style={{ color: i.grade === g.key ? theme.onAccent : theme.text, fontWeight: '700' }}>{g.key}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
                <Text style={{ color: theme.muted, fontSize: 12 }}>{GRADES.find((g) => g.key === i.grade)?.label}</Text>
                <Text onPress={() => setCases(removeItem(open.id, i.id))} style={{ color: theme.muted, fontSize: 13 }}>Remove</Text>
              </View>
            ))}

            <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '700' }}>NOTES</Text>
            {open.notes.map((n) => (
              <View key={n.id} style={card}>
                <Text selectable style={{ color: theme.text, fontSize: 15, lineHeight: 21 }}>{n.text}</Text>
                <Text style={{ color: theme.muted, fontSize: 12 }}>{new Date(n.at).toLocaleDateString()} · <Text onPress={() => setCases(removeNote(open.id, n.id))}>Delete</Text></Text>
              </View>
            ))}
            <View style={card}>
              <TextInput value={note} onChangeText={setNote} multiline placeholder="Add a note" placeholderTextColor={theme.muted}
                style={{ color: theme.text, backgroundColor: theme.raised, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, minHeight: 56, textAlignVertical: 'top' }} />
              {btn('Add note', () => { if (note.trim()) { setCases(addNote(open.id, note)); setNote(''); } })}
            </View>
          </>
        ) : null}

        <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 17 }}>Public sources only. Cases hold checks on things like sites, links and companies, never private details about people.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}
