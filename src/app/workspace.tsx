// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Workspace: your own Slack/Teams-style space inside Authentic. Channels, live messages, thread replies, invite code.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { WorkspaceSpace } from '@/components/WorkspaceSpace';
import { useTheme, type Theme } from '@/lib/theme';
import { display } from '@/lib/type';
import { WORK_ENABLED } from '@/lib/flags';
import { createWorkspace, joinWorkspace, listWorkspaces, type Workspace } from '@/lib/workspace';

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

  if (ws) return <WorkspaceSpace theme={theme} ws={ws} onBack={() => setWs(null)} />;

  const input = { color: theme.text, backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16 } as const;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      {bar('Authentic Workforce', () => (router.canGoBack() ? router.back() : router.replace('/')))}
      <View style={{ padding: 18, gap: 12, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <Text style={{ color: theme.soft, fontSize: 14 }}>Authentic Workforce: your own team space. Channels, DMs, threads, reactions and saved items, with the people you invite.</Text>
        <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', marginTop: 6 }}>Connected apps</Text>
        {WORK_ENABLED ? (
          <Pressable onPress={() => router.push('/work')} accessibilityRole="button"
            style={{ backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 14 }}>
            <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>Slack and Microsoft Teams</Text>
            <Text style={{ color: theme.muted, fontSize: 14, marginTop: 2 }}>Connect your accounts and triage both in one list.</Text>
          </Pressable>
        ) : <Text style={{ color: theme.muted, fontSize: 14 }}>Slack and Teams connections are coming to the iPhone app soon.</Text>}
        <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', marginTop: 6 }}>Your workforces</Text>
        {spaces === null ? <ActivityIndicator color={theme.accent} /> : spaces.map((w) => (
          <Pressable key={w.id} onPress={() => setWs(w)} accessibilityRole="button"
            style={{ backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 14 }}>
            <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>{w.name}</Text>
          </Pressable>
        ))}
        {err ? <Text style={{ color: '#F0A3A3', fontSize: 14 }}>{err}</Text> : null}
        <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', marginTop: 6 }}>Your name in the workforce</Text>
        <TextInput value={you} onChangeText={setYou} placeholder="Your name" placeholderTextColor={theme.muted} style={input} />
        <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', marginTop: 6 }}>Start a workforce</Text>
        <TextInput value={name} onChangeText={setName} placeholder="Workforce name" placeholderTextColor={theme.muted} style={input} />
        <Btn theme={theme} label="Create workforce" onPress={() => act(() => createWorkspace(name, you))} />
        <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', marginTop: 6 }}>Join with an invite code</Text>
        <TextInput value={code} onChangeText={setCode} autoCapitalize="none" placeholder="Invite code" placeholderTextColor={theme.muted} style={input} />
        <Btn theme={theme} label="Join" onPress={() => act(() => joinWorkspace(code, you))} />
      </View>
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
