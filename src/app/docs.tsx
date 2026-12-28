// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Documents: pick a template (or save your own), drop in any info, get a finished PDF to share.
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { copyText } from '@/lib/copy';
import { allTemplates, deleteTemplate, fillDoc, saveTemplate, savePdf, templateFromDoc, type Template } from '@/lib/docs';

export default function Docs() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ text?: string }>();
  const [templates, setTemplates] = useState<Template[]>(allTemplates());
  const [tpl, setTpl] = useState<Template | null>(null);
  const [info, setInfo] = useState(typeof params.text === 'string' ? params.text : '');
  const [extra, setExtra] = useState('');
  const [doc, setDoc] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [namingTpl, setNamingTpl] = useState('');

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label); setMsg('');
    try { await fn(); } catch (e: any) { setMsg(e?.message || 'Something went wrong. Try again.'); }
    setBusy('');
  };
  const make = () => run('Writing your detailed document…', async () => {
    if (!info.trim()) { setMsg('Add some info first: type it, paste it, or send me a chat answer.'); return; }
    setDoc(await fillDoc(info, tpl, extra));
  });
  const pdf = () => run('Making the advanced PDF…', async () => { setMsg(await savePdf(doc)); });
  const asTemplate = () => run('Saving as a template…', async () => {
    const body = await templateFromDoc(doc);
    const name = namingTpl.trim() || (doc.match(/^#\s+(.+)$/m)?.[1] ?? 'My template');
    saveTemplate(name, body);
    setTemplates(allTemplates()); setNamingTpl(''); setMsg(`Saved “${name}” to your templates.`);
  });
  const saveRaw = () => {
    if (!info.trim()) { setMsg('Paste the layout you want to reuse into the box first.'); return; }
    saveTemplate(namingTpl.trim() || 'My template', info);
    setTemplates(allTemplates()); setNamingTpl(''); setMsg('Saved to your templates. Use [brackets] for the parts that change.');
  };
  const remove = (t: Template) => Alert.alert('Delete template?', t.name, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => { deleteTemplate(t.id); setTemplates(allTemplates()); if (tpl?.id === t.id) setTpl(null); } },
  ]);

  const box = { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, borderRadius: 14, padding: 12, color: theme.text, fontSize: 15 } as const;
  const btn = (label: string, onPress: () => void, primary = false, disabled = false) => (
    <Pressable onPress={onPress} disabled={disabled || !!busy} accessibilityRole="button"
      style={({ pressed }) => ({ opacity: disabled || busy ? 0.5 : 1, paddingVertical: 11, paddingHorizontal: 16, borderRadius: 14, backgroundColor: primary ? theme.accent : pressed ? theme.raised : theme.surface, borderWidth: primary ? 0 : 1, borderColor: theme.border })}>
      <Text style={{ color: primary ? theme.onAccent ?? '#fff' : theme.text, fontWeight: '600', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, maxWidth: 720, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back"><Text style={{ color: theme.soft, fontSize: 22 }}>‹</Text></Pressable>
          <Text style={{ color: theme.text, ...display(26) }}>Documents</Text>
        </View>
        <Text style={{ color: theme.soft, fontSize: 14 }}>Drop in anything — notes, a chat answer, a photo description, numbers, whatever. I turn it into a detailed advanced PDF or the exact form you need.</Text>

        <Text style={{ color: theme.muted, fontSize: 12, letterSpacing: 1 }}>1 · TEMPLATE</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {[{ id: '', name: 'No template', icon: '✦', blurb: 'I decide the best detailed layout', body: '' } as Template, ...templates].map((t) => {
            const on = (tpl?.id ?? '') === t.id;
            return (
              <Pressable key={t.id || 'none'} onPress={() => setTpl(t.id ? t : null)} onLongPress={() => t.custom && remove(t)} accessibilityRole="button"
                style={{ width: 150, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: on ? theme.accent : theme.border, backgroundColor: theme.surface }}>
                <Text style={{ fontSize: 18, color: theme.accent }}>{t.icon}</Text>
                <Text style={{ color: theme.text, fontWeight: '700', marginTop: 4 }}>{t.name}</Text>
                <Text style={{ color: theme.muted, fontSize: 12, marginTop: 2 }}>{t.blurb}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {templates.some((t) => t.custom) ? <Text style={{ color: theme.muted, fontSize: 12 }}>Press and hold one of your own templates to delete it.</Text> : null}

        <Text style={{ color: theme.muted, fontSize: 12, letterSpacing: 1 }}>2 · YOUR INFO</Text>
        <TextInput value={info} onChangeText={setInfo} multiline placeholder="Type or paste anything: notes, a text thread, numbers, an email, a photo description…"
          placeholderTextColor={theme.muted} style={{ ...box, minHeight: 130, textAlignVertical: 'top' }} />
        <TextInput value={extra} onChangeText={setExtra} placeholder="Anything else? (tone, length, who it's for, style) optional" placeholderTextColor={theme.muted} style={box} />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {btn('Make detailed document', make, true)}
          {busy ? <ActivityIndicator color={theme.accent} /> : null}
          {busy ? <Text style={{ color: theme.soft, alignSelf: 'center' }}>{busy}</Text> : null}
        </View>

        {doc ? (
          <View style={{ gap: 10 }}>
            <Text style={{ color: theme.muted, fontSize: 12, letterSpacing: 1 }}>3 · YOUR DOCUMENT (edit anything)</Text>
            <TextInput value={doc} onChangeText={setDoc} multiline style={{ ...box, minHeight: 260, textAlignVertical: 'top', fontSize: 14 }} />
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {btn('Make advanced PDF', pdf, true)}
              {btn('Copy text', async () => setMsg((await copyText(doc)) ? 'Copied.' : "Couldn't copy."))}
            </View>
            <TextInput value={namingTpl} onChangeText={setNamingTpl} placeholder="Name for a new template (optional)" placeholderTextColor={theme.muted} style={box} />
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {btn('Save this as a template', asTemplate)}
              {btn('Save my info box as a template', saveRaw)}
            </View>
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            <TextInput value={namingTpl} onChangeText={setNamingTpl} placeholder="Want your own template? Name it, paste the layout above, save" placeholderTextColor={theme.muted} style={box} />
            <View style={{ flexDirection: 'row' }}>{btn('Save my info box as a template', saveRaw)}</View>
          </View>
        )}
        {msg ? <Text style={{ color: theme.soft, fontSize: 14 }}>{msg}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
