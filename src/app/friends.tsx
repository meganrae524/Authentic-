// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Friends: share your code, add friends by theirs, and see a Co-Star-style compatibility read with each one.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { supabase } from '@/lib/supabase';
import { acceptFriend, cap, compatibility, getMyProfile, listFriends, removeFriend, requestByCode, saveMyProfile, SIGNS, type Friend, type MyProfile, type Sign } from '@/lib/friends';

export default function Friends() {
  const { theme } = useTheme();
  const [me, setMe] = useState<MyProfile | null | undefined>(undefined);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [name, setName] = useState('');
  const [sign, setSign] = useState<Sign | null>(null);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const p = await getMyProfile();
      setMe(p);
      if (p) { setName(p.display_name); setSign(p.sign); setFriends(await listFriends()); }
      else {
        const { data } = await supabase.auth.getUser();
        const md = (data.user?.user_metadata ?? {}) as { first_name?: string };
        setName(md.first_name ?? '');
      }
    } catch { setMe(null); setMsg("Couldn't load friends. Check your connection."); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!name.trim()) { setMsg('Add the name your friends will see.'); return; }
    try { setMe(await saveMyProfile(name, sign)); setEditing(false); setMsg(''); setFriends(await listFriends()); } catch (e) { setMsg((e as Error).message || "Couldn't save."); }
  };
  const add = async () => {
    if (!code.trim()) return;
    try {
      const r = await requestByCode(code);
      setMsg(r === 'sent' ? 'Request sent. They show up here once they accept.' : r === 'accepted' ? "You're friends!" : r === 'self' ? "That's your own code." : "No one has that code. Check it and try again.");
      if (r === 'sent' || r === 'accepted') setCode('');
      setFriends(await listFriends());
    } catch { setMsg("Couldn't send that."); }
  };
  const copy = async () => {
    if (!me) return;
    const text = `Add me on Authentic: my friend code is ${me.code}`;
    if (Platform.OS === 'web') { await Clipboard.setStringAsync(text); setMsg('Copied. Paste it to your friend.'); } else Share.share({ message: text }).catch(() => {});
  };
  const act = async (fn: () => Promise<void>) => { try { await fn(); setFriends(await listFriends()); } catch { setMsg("That didn't work. Try again."); } };

  const input = { color: theme.text, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, fontSize: 16 } as const;
  const chip = (on: boolean) => ({ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: on ? theme.accentRing : theme.border, backgroundColor: on ? theme.accentSoft : 'transparent' }) as const;
  const btn = { backgroundColor: theme.accent, borderRadius: 12, padding: 13, alignItems: 'center' } as const;
  const card = { padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, gap: 6 } as const;

  const setup = me === null || editing;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 }}>
        <Text style={{ color: theme.text, ...display(28) }}>Friends</Text>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.text, fontSize: 16 }}>✕</Text>
        </Pressable>
      </View>
      {me === undefined ? <ActivityIndicator color={theme.accent} style={{ marginTop: 40 }} /> : (
        <ScrollView contentContainerStyle={{ padding: 18, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          {setup ? (
            <View style={card}>
              <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>{me ? 'Your friend profile' : 'Set up your friend profile'}</Text>
              <Text style={{ color: theme.muted, fontSize: 13, lineHeight: 19 }}>Friends only see your name and sun sign. Nothing else about you is shared.</Text>
              <TextInput value={name} onChangeText={setName} placeholder="Name your friends see" placeholderTextColor={theme.muted} style={input} maxLength={40} />
              <Text style={{ color: theme.muted, fontSize: 13 }}>Sun sign (optional, for compatibility)</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {SIGNS.map((s) => (
                  <Pressable key={s} onPress={() => setSign(sign === s ? null : s)} style={chip(sign === s)} accessibilityRole="button">
                    <Text style={{ color: sign === s ? theme.text : theme.muted, fontSize: 13 }}>{cap(s)}</Text>
                  </Pressable>
                ))}
              </View>
              <Pressable onPress={save} style={btn} accessibilityRole="button"><Text style={{ color: theme.onAccent, fontWeight: '600' }}>Save</Text></Pressable>
            </View>
          ) : me && (
            <View style={card}>
              <Text style={{ color: theme.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>Your friend code</Text>
              <Text selectable style={{ color: theme.text, ...display(30), letterSpacing: 4 }}>{me.code}</Text>
              <View style={{ flexDirection: 'row', gap: 16, marginTop: 4 }}>
                <Pressable onPress={copy} accessibilityRole="button"><Text style={{ color: theme.accent }}>{Platform.OS === 'web' ? 'Copy invite' : 'Share invite'}</Text></Pressable>
                <Pressable onPress={() => setEditing(true)} accessibilityRole="button"><Text style={{ color: theme.muted }}>Edit profile</Text></Pressable>
              </View>
            </View>
          )}
          {!!me && !setup && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput value={code} onChangeText={(t) => setCode(t.toUpperCase())} placeholder="Friend's code" placeholderTextColor={theme.muted} autoCapitalize="characters" autoCorrect={false} maxLength={8} style={[input, { flex: 1 }]} onSubmitEditing={add} />
              <Pressable onPress={add} style={[btn, { paddingHorizontal: 18 }]} accessibilityRole="button"><Text style={{ color: theme.onAccent, fontWeight: '600' }}>Add</Text></Pressable>
            </View>
          )}
          {!!msg && <Text style={{ color: theme.muted, fontSize: 14 }}>{msg}</Text>}
          {!!me && !setup && friends.map((f) => {
            const c = me.sign && f.sign ? compatibility(me.sign, f.sign) : null;
            return (
              <View key={f.id} style={card}>
                <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>{f.display_name}{f.sign ? `  ·  ${cap(f.sign)}` : ''}</Text>
                {f.status === 'pending' ? (
                  f.incoming ? (
                    <View style={{ flexDirection: 'row', gap: 16 }}>
                      <Pressable onPress={() => act(() => acceptFriend(f.id))} accessibilityRole="button"><Text style={{ color: theme.accent }}>Accept</Text></Pressable>
                      <Pressable onPress={() => act(() => removeFriend(f.id))} accessibilityRole="button"><Text style={{ color: theme.muted }}>Decline</Text></Pressable>
                    </View>
                  ) : (
                    <View style={{ flexDirection: 'row', gap: 16 }}>
                      <Text style={{ color: theme.muted }}>Waiting for them to accept</Text>
                      <Pressable onPress={() => act(() => removeFriend(f.id))} accessibilityRole="button"><Text style={{ color: theme.muted }}>Cancel</Text></Pressable>
                    </View>
                  )
                ) : (
                  <>
                    {c ? (
                      <Pressable onPress={() => setOpen(open === f.id ? null : f.id)} accessibilityRole="button">
                        <Text style={{ color: theme.accent, fontSize: 14 }}>{c.score}% compatible {open === f.id ? '▴' : '▾'}</Text>
                      </Pressable>
                    ) : <Text style={{ color: theme.muted, fontSize: 13 }}>Add your sign (and ask them to add theirs) to see your compatibility.</Text>}
                    {c && open === f.id && (
                      <View style={{ gap: 4 }}>
                        <Text style={{ color: theme.soft, fontSize: 14, lineHeight: 20 }}>{c.line}</Text>
                        <Text style={{ color: theme.soft, fontSize: 14, lineHeight: 20 }}>{c.tip}</Text>
                        <Text style={{ color: theme.muted, fontSize: 12 }}>For fun, not a verdict on your friendship.</Text>
                      </View>
                    )}
                    <Pressable onPress={() => act(() => removeFriend(f.id))} accessibilityRole="button"><Text style={{ color: theme.muted, fontSize: 13 }}>Remove friend</Text></Pressable>
                  </>
                )}
              </View>
            );
          })}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
