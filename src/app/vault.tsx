// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Vault: your important documents and medical records in one private place. Opens with Face ID (a PIN on the web).
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { addItem, checkPin, hasPin, KINDS, listItems, openItem, pickVaultFile, removeItem, setPin, unlockNative, type Picked, type VaultItem, type VaultKind } from '@/lib/vault';

export default function Vault() {
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [pin, setPinText] = useState('');
  const web = Platform.OS === 'web';
  const [items, setItems] = useState<VaultItem[] | null>(null);
  const [kind, setKind] = useState<VaultKind | 'all'>('all');
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [addKind, setAddKind] = useState<VaultKind>('document');
  const [file, setFile] = useState<Picked>(null);
  const [busy, setBusy] = useState(false);

  const tryNative = useCallback(async () => {
    const r = await unlockNative();
    if (r.ok) setOpen(true); else setMsg(r.reason ?? 'Locked.');
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (!web) tryNative(); }, [web, tryNative]);
  useEffect(() => {
    if (open) listItems().then(setItems).catch(() => setMsg("Couldn't load your Vault. Check your connection."));
  }, [open]);

  const submitPin = async () => {
    if (pin.length < 4) { setMsg('Use at least 4 digits.'); return; }
    if (!hasPin()) { await setPin(pin); setOpen(true); return; }
    if (await checkPin(pin)) setOpen(true); else setMsg('That PIN is not right.');
    setPinText('');
  };

  const save = async () => {
    if (!title.trim()) { setMsg('Give it a name.'); return; }
    setBusy(true); setMsg('');
    try {
      await addItem(addKind, title, notes, file);
      setTitle(''); setNotes(''); setFile(null); setAdding(false);
      setItems(await listItems());
    } catch (e) { setMsg((e as Error).message || "Couldn't save that."); } finally { setBusy(false); }
  };
  const view = async (i: VaultItem) => {
    try { const u = await openItem(i); if (u) Linking.openURL(u); } catch { setMsg("Couldn't open that file."); }
  };
  const del = (i: VaultItem) => {
    const go = async () => { try { await removeItem(i); setItems((a) => (a ?? []).filter((x) => x.id !== i.id)); } catch { setMsg("Couldn't delete that."); } };
    if (web) { if (globalThis.confirm?.(`Delete "${i.title}"?`)) go(); return; }
    Alert.alert('Delete this?', i.title, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: go }]);
  };

  const input = { color: theme.text, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, fontSize: 16 } as const;
  const chip = (on: boolean) => ({ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: on ? theme.accentRing : theme.border, backgroundColor: on ? theme.accentSoft : 'transparent' }) as const;
  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 }}>
      <Text style={{ color: theme.text, ...display(28) }}>Vault</Text>
      <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
        style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
        <Text style={{ color: theme.text, fontSize: 16 }}>✕</Text>
      </Pressable>
    </View>
  );

  if (!open) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
        {header}
        <View style={{ padding: 24, gap: 14, maxWidth: 420, width: '100%', alignSelf: 'center' }}>
          <Text style={{ color: theme.muted, fontSize: 15, lineHeight: 22 }}>
            Your documents and medical records, in one private place. {web ? (hasPin() ? 'Enter your Vault PIN.' : 'Pick a PIN to protect it on this browser.') : 'Opens with Face ID.'}
          </Text>
          {web ? (
            <>
              <TextInput value={pin} onChangeText={setPinText} secureTextEntry keyboardType="number-pad" placeholder="PIN" placeholderTextColor={theme.muted} style={input} onSubmitEditing={submitPin} accessibilityLabel="Vault PIN" />
              <Pressable onPress={submitPin} accessibilityRole="button" style={{ backgroundColor: theme.accent, borderRadius: 12, padding: 14, alignItems: 'center' }}>
                <Text style={{ color: theme.onAccent, fontWeight: '600' }}>{hasPin() ? 'Open Vault' : 'Set PIN and open'}</Text>
              </Pressable>
            </>
          ) : (
            <Pressable onPress={tryNative} accessibilityRole="button" style={{ backgroundColor: theme.accent, borderRadius: 12, padding: 14, alignItems: 'center' }}>
              <Text style={{ color: theme.onAccent, fontWeight: '600' }}>Unlock with Face ID</Text>
            </Pressable>
          )}
          {!!msg && <Text style={{ color: theme.muted, fontSize: 14 }}>{msg}</Text>}
        </View>
      </SafeAreaView>
    );
  }

  const shown = (items ?? []).filter((i) => kind === 'all' || i.kind === kind);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      {header}
      <ScrollView contentContainerStyle={{ padding: 18, gap: 12, maxWidth: 760, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[{ key: 'all', label: 'All' }, ...KINDS].map((k) => (
            <Pressable key={k.key} onPress={() => setKind(k.key as VaultKind | 'all')} style={chip(kind === k.key)} accessibilityRole="button">
              <Text style={{ color: kind === k.key ? theme.text : theme.muted, fontSize: 14 }}>{k.label}</Text>
            </Pressable>
          ))}
        </View>
        {!adding ? (
          <Pressable onPress={() => setAdding(true)} accessibilityRole="button" style={{ backgroundColor: theme.accent, borderRadius: 12, padding: 13, alignItems: 'center' }}>
            <Text style={{ color: theme.onAccent, fontWeight: '600' }}>+ Add to Vault</Text>
          </Pressable>
        ) : (
          <View style={{ gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {KINDS.map((k) => (
                <Pressable key={k.key} onPress={() => setAddKind(k.key)} style={chip(addKind === k.key)} accessibilityRole="button">
                  <Text style={{ color: addKind === k.key ? theme.text : theme.muted, fontSize: 14 }}>{k.label}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput value={title} onChangeText={setTitle} placeholder="Name (e.g. Passport, Lab results)" placeholderTextColor={theme.muted} style={input} maxLength={200} />
            <TextInput value={notes} onChangeText={setNotes} placeholder="Notes (optional)" placeholderTextColor={theme.muted} style={[input, { minHeight: 80, textAlignVertical: 'top' }]} multiline maxLength={5000} />
            <Pressable onPress={async () => { try { setFile(await pickVaultFile()); } catch (e) { setMsg((e as Error).message); } }} accessibilityRole="button" style={{ borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, alignItems: 'center' }}>
              <Text style={{ color: theme.text }}>{file ? `Attached: ${file.name}` : 'Attach a file or photo (up to 15 MB)'}</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={() => { setAdding(false); setFile(null); setMsg(''); }} accessibilityRole="button" style={{ flex: 1, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, alignItems: 'center' }}>
                <Text style={{ color: theme.text }}>Cancel</Text>
              </Pressable>
              <Pressable onPress={save} disabled={busy} accessibilityRole="button" style={{ flex: 1, backgroundColor: theme.accent, borderRadius: 12, padding: 12, alignItems: 'center', opacity: busy ? 0.6 : 1 }}>
                <Text style={{ color: theme.onAccent, fontWeight: '600' }}>{busy ? 'Saving…' : 'Save'}</Text>
              </Pressable>
            </View>
          </View>
        )}
        {!!msg && <Text style={{ color: theme.muted, fontSize: 14 }}>{msg}</Text>}
        {items === null ? <ActivityIndicator color={theme.accent} /> : shown.length === 0 ? (
          <Text style={{ color: theme.muted, fontSize: 15, lineHeight: 22, marginTop: 8 }}>Nothing here yet. Add your passport, insurance card, lab results or anything you want close and private.</Text>
        ) : shown.map((i) => (
          <View key={i.id} style={{ padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, gap: 4 }}>
            <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>{i.title}</Text>
            <Text style={{ color: theme.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>{KINDS.find((k) => k.key === i.kind)?.label} · {new Date(i.created_at).toLocaleDateString()}</Text>
            {!!i.notes && <Text style={{ color: theme.soft, fontSize: 14, lineHeight: 20 }}>{i.notes}</Text>}
            <View style={{ flexDirection: 'row', gap: 16, marginTop: 6 }}>
              {!!i.file_path && <Pressable onPress={() => view(i)} accessibilityRole="button"><Text style={{ color: theme.accent, fontSize: 14 }}>Open {i.file_name ?? 'file'}</Text></Pressable>}
              <Pressable onPress={() => del(i)} accessibilityRole="button"><Text style={{ color: theme.muted, fontSize: 14 }}>Delete</Text></Pressable>
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
