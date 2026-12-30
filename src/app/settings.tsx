// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Settings: your data (iCloud + iMessages), Face ID lock, theme, sign out.
import { getAgentAuto, setAgentAuto } from '@/lib/agentChat';
import { useCallback, useState } from 'react';
import { redeemInvite } from '@/lib/invite';
import { clearUserFlagsCache } from '@/lib/userFlags';
import { ActivityIndicator, Alert, Image, Linking, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { supabase } from '@/lib/supabase';
import { buildTheme, GLOW_CHOICES, THEME_CHOICES, useTheme, type Theme } from '@/lib/theme';
import { connect, permissionStatus, syncNow, type SourceKey } from '@/lib/icloudSync';
import { prefs } from '@/lib/localPrefs';
import { canChangeIcon, currentIcon, ICON_PICKER, setIcon, type IconId } from '@/lib/appIcon';
import { PlanCard } from '@/components/PlanCard';
import { FEEL, NO_MOTOR, feelPrefs } from '@/lib/feel';
import { clearMoodHistory } from '@/lib/moodData';
import { confirm } from '@/components/Calm';
import { EXPORT_ENABLED } from '@/lib/flags';
import { runCopy, runExport } from '@/lib/exportData';
import { BRIDGE_GUIDE_URL, PRIVACY_URL, TERMS_URL } from '@/lib/site';

const SOURCES: { key: SourceKey; label: string; desc: string }[] = [
  { key: 'calendar', label: 'Calendar', desc: 'Every calendar on this device, iCloud included' },
  { key: 'reminders', label: 'Reminders', desc: 'Open reminders from every list' },
  { key: 'contacts', label: 'Contacts', desc: 'Names, numbers, emails, birthdays' },
];

const BRIDGE_GUIDE = BRIDGE_GUIDE_URL;

export default function Settings() {
  const { theme, setTheme, glow, setGlow } = useTheme();
  const [perms, setPerms] = useState<Record<SourceKey, boolean>>({ calendar: false, reminders: false, contacts: false });
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [lock, setLock] = useState(prefs.faceIdLock());
  const [curse, setCurse] = useState(prefs.curse());
  const [agentAuto, setAgentAutoOn] = useState(getAgentAuto());
  const [moodOn, setMoodOn] = useState(feelPrefs.moodRead());
  const [ringOn, setRingOn] = useState(feelPrefs.moodRing());
  const [hapticsOn, setHapticsOn] = useState(feelPrefs.haptics());
  const [soundOn, setSoundOn] = useState(feelPrefs.sound());
  const [cleared, setCleared] = useState<string | null>(null);
  const [icon, setIconState] = useState<IconId>(currentIcon());
  const [imsg, setImsg] = useState<string | null>(null);
  const [callMe, setCallMe] = useState('');
  const [fullName, setFullName] = useState('');
  const [nameMsg, setNameMsg] = useState('');
  const [expChats, setExpChats] = useState(true);
  const [expMem, setExpMem] = useState(true);
  const [expBuild, setExpBuild] = useState(false);
  const [expBusy, setExpBusy] = useState(false);
  const [expMsg, setExpMsg] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [inviteMsg, setInviteMsg] = useState('');
  const useInvite = async () => {
    const err = await redeemInvite(inviteCode);
    if (!err) { clearUserFlagsCache(); setInviteCode(''); }
    setInviteMsg(err ?? 'Done. Go back to Chat to see it.');
  };

  useFocusEffect(useCallback(() => {
    supabase.auth.getUser().then(({ data }) => {
      const md = data.user?.user_metadata ?? {};
      setCallMe(typeof md.first_name === 'string' ? md.first_name : '');
      setFullName(typeof md.full_name === 'string' ? md.full_name : '');
    });
    permissionStatus().then(setPerms);
    supabase.from('imessages').select('sent_at').order('sent_at', { ascending: false }).limit(1)
      .then(({ data }) => setImsg(data?.[0]?.sent_at ? new Date(data[0].sent_at).toLocaleString() : null));
  }, []));

  const doConnect = async (k: SourceKey) => {
    Haptics.selectionAsync().catch(() => {});
    if (perms[k]) return;
    const ok = await connect(k);
    if (!ok) setSyncMsg('Access was turned off. Open the Settings app → Authentic to allow it.');
    permissionStatus().then(setPerms);
  };

  const doSync = async () => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const c = await syncNow();
      setSyncMsg(`Synced ${c.events} events, ${c.reminders} reminders, ${c.contacts} contacts.`);
    } catch (e) {
      setSyncMsg(`Couldn't sync. ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSyncing(false);
    }
  };

  const doExport = async () => {
    setExpBusy(true); setExpMsg('');
    try { setExpMsg(await runExport({ chats: expChats ? 'all' : 'none', memories: expMem, buildList: expBuild })); }
    catch (e) { setExpMsg(e instanceof Error ? e.message : "Couldn't export. Try again."); }
    finally { setExpBusy(false); }
  };

  const doCopy = async () => {
    setExpBusy(true); setExpMsg('');
    try { setExpMsg(await runCopy({ chats: expChats ? 'all' : 'none', memories: expMem, buildList: expBuild })); }
    catch (e) { setExpMsg(e instanceof Error ? e.message : "Couldn't copy. Try again."); }
    finally { setExpBusy(false); }
  };

  const last = prefs.lastSync();

  // Authentic uses exactly these names and never guesses a last name.
  const saveName = async () => {
    const first = callMe.trim().slice(0, 40);
    const full = fullName.trim().replace(/\s+/g, ' ').slice(0, 80);
    const { error } = await supabase.auth.updateUser({ data: { first_name: first || null, full_name: full || null } });
    setNameMsg(error ? "Couldn't save. Check your connection and try again." : 'Saved');
    if (!error) setTimeout(() => setNameMsg(''), 1500);
  };

  const confirmDelete = () => {
    const run = async () => {
      const { data, error } = await supabase.functions.invoke('delete-account', { body: { confirm: 'DELETE' } });
      if (error || data?.error) {
        Alert.alert("Couldn't delete your account", 'Check your connection and try again.');
        return;
      }
      await supabase.auth.signOut();
    };
    const msg = 'This permanently deletes your Authentic account and everything in it: memories, Today board, synced calendar, contacts and messages. This cannot be undone.';
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(msg)) run();
      return;
    }
    Alert.alert('Delete your account?', msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: run },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 }}>
        <Text style={{ color: theme.text, fontSize: 20, fontWeight: '600' }}>Settings</Text>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>Done</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center', paddingBottom: 60 }}>
        {/* Replies */}
        <Pressable accessibilityRole="button" onPress={() => { router.back(); router.push('/replies'); }}
          style={({ pressed }) => ({ padding: 16, borderRadius: 16, backgroundColor: pressed ? theme.raised : theme.accent })}>
          <Text style={{ color: theme.bg, fontSize: 17, fontWeight: '700' }}>Replies</Text>
          <Text style={{ color: theme.bg, fontSize: 13, opacity: 0.85, marginTop: 2 }}>Your texts and emails, answered the way you would</Text>
        </Pressable>

        {/* Plan */}
        <Pressable accessibilityRole="button" onPress={() => router.push('/setup')}
          style={({ pressed }) => ({ padding: 16, borderRadius: 16, backgroundColor: pressed ? theme.raised : theme.surface, borderWidth: 1, borderColor: theme.border })}>
          <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>Setup guide</Text>
          <Text style={{ color: theme.muted, fontSize: 13, marginTop: 2 }}>Step by step: how Authentic works and how to set it up</Text>
        </Pressable>

        <Label theme={theme}>Your name</Label>
        <Card theme={theme}>
          <Text style={{ color: theme.muted, fontSize: 13 }}>What Authentic calls you</Text>
          <TextInput value={callMe} onChangeText={setCallMe} onEndEditing={saveName} onBlur={saveName} placeholder="First name or nickname"
            placeholderTextColor={theme.muted} autoCapitalize="words" returnKeyType="done"
            style={{ color: theme.text, fontSize: 16, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.border }} />
          <Text style={{ color: theme.muted, fontSize: 13, marginTop: 12 }}>Your full name</Text>
          <TextInput value={fullName} onChangeText={setFullName} onEndEditing={saveName} onBlur={saveName} placeholder="First and last name"
            placeholderTextColor={theme.muted} autoCapitalize="words" autoComplete="name" textContentType="name" returnKeyType="done"
            style={{ color: theme.text, fontSize: 16, paddingVertical: 8 }} />
          <Text style={{ color: nameMsg === 'Saved' ? theme.accent : theme.muted, fontSize: 12, marginTop: 6 }}>
            {nameMsg || 'Authentic only ever uses this name for you, never one from your calendar or contacts.'}
          </Text>
        </Card>

        <Label theme={theme}>Invite code</Label>
        <Card theme={theme}>
          <TextInput value={inviteCode} onChangeText={setInviteCode} placeholder="Paste an invite code" placeholderTextColor={theme.muted}
            autoCapitalize="none" autoCorrect={false} returnKeyType="done"
            style={{ color: theme.text, fontSize: 16, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.border }} />
          <Pressable onPress={useInvite} disabled={!inviteCode.trim()} style={{ marginTop: 10 }}>
            <Text style={{ color: inviteCode.trim() ? theme.accent : theme.muted, fontSize: 15, fontWeight: '600' }}>Use code</Text>
          </Pressable>
          {inviteMsg ? <Text style={{ color: theme.muted, fontSize: 12, marginTop: 6 }}>{inviteMsg}</Text> : null}
        </Card>

        <Label theme={theme}>Your plan</Label>
        <PlanCard theme={theme} />

        {/* Your data */}
        <Label theme={theme}>Your data · iCloud</Label>
        <Card theme={theme}>
          {SOURCES.map((s, i) => (
            <Pressable key={s.key} onPress={() => doConnect(s.key)} disabled={Platform.OS === 'web'}
              style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: theme.border }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontSize: 16 }}>{s.label}</Text>
                <Text style={{ color: theme.muted, fontSize: 13, marginTop: 2 }}>{s.desc}</Text>
              </View>
              <Text style={{ color: perms[s.key] ? theme.accent : theme.soft, fontWeight: '600', fontSize: 14 }}>
                {perms[s.key] ? 'Connected' : 'Connect'}
              </Text>
            </Pressable>
          ))}
          <Pressable onPress={doSync} disabled={syncing}
            style={{ marginTop: 10, backgroundColor: theme.accent, borderRadius: 12, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: theme.accentRing }}>
            {syncing ? <ActivityIndicator color={theme.onAccent} /> : <Text style={{ color: theme.onAccent, fontWeight: '600', fontSize: 15 }}>Sync now</Text>}
          </Pressable>
          <Text style={{ color: theme.muted, fontSize: 12, marginTop: 8 }}>
            {syncMsg ?? (last ? `Last synced ${new Date(last).toLocaleString()}` : 'Syncs on its own every 30 minutes while you use the app.')}
          </Text>
          <Text style={{ color: theme.muted, fontSize: 12, marginTop: 6 }}>
            Sign into Authentic on every iPhone, iPad and Mac you use, and each one adds its iCloud here. Only you can see it.
          </Text>
        </Card>

        <Label theme={theme}>iMessages · from your Mac</Label>
        <Card theme={theme}>
          <Text style={{ color: theme.text, fontSize: 16 }}>{imsg ? 'Connected' : 'Not connected yet'}</Text>
          <Text style={{ color: theme.muted, fontSize: 13, marginTop: 4 }}>
            {imsg ? `Newest message synced: ${imsg}` : 'Apple only lets a Mac read and send iMessages. Run the Authentic Mac helper once: it syncs every minute and sends the replies you approve.'}
          </Text>
          <Pressable onPress={() => Linking.openURL(BRIDGE_GUIDE)} style={{ marginTop: 10 }}>
            <Text style={{ color: theme.accent, fontWeight: '600', fontSize: 14 }}>Mac setup steps</Text>
          </Pressable>
        </Card>

        {/* Agent mode */}
        <Label theme={theme}>Do things for me</Label>
        <Card theme={theme}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontSize: 16 }}>Act on requests in chat</Text>
              <Text style={{ color: theme.muted, fontSize: 13, marginTop: 2 }}>
                {agentAuto ? 'On: ask it to deploy, check builds, add to Today, sync Salesforce or Slack and it does it, step by step. Anything that sends or ships waits for your Approve. Start any message with /do to force it.' : 'Off: it only acts when a message starts with /do.'}
              </Text>
            </View>
            <Switch value={agentAuto} onValueChange={(v) => { setAgentAutoOn(v); setAgentAuto(v); }} trackColor={{ true: theme.accent, false: theme.raised }} thumbColor={theme.text} {...({ activeThumbColor: theme.text } as object)} />
          </View>
        </Card>

        {/* How Authentic talks */}
        <Label theme={theme}>How Authentic talks</Label>
        <Card theme={theme}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontSize: 16 }}>Authentic can curse</Text>
              <Text style={{ color: theme.muted, fontSize: 13, marginTop: 2 }}>
                {curse ? 'On: it talks the way you do. Replies it drafts for other people stay clean.' : 'Off: it always keeps it clean.'}
              </Text>
            </View>
            <Switch value={curse} onValueChange={(v) => { setCurse(v); prefs.setCurse(v); }} trackColor={{ true: theme.accent, false: theme.raised }} thumbColor={theme.text} {...({ activeThumbColor: theme.text } as object)} />
          </View>
        </Card>

        {/* Emotional layer: mood read, haptics, and clearing what it learned */}
        {FEEL ? (
          <>
            <Label theme={theme}>Reading the room</Label>
            <Card theme={theme}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontSize: 16 }}>Read my mood</Text>
                  <Text style={{ color: theme.muted, fontSize: 13, marginTop: 2 }}>
                    {moodOn
                      ? 'On: it senses how each message feels, on this device, and adapts its tone. Only a one-word mood is saved (never your words), just for you.'
                      : 'Off: no mood is read or saved.'}
                  </Text>
                </View>
                <Switch value={moodOn} onValueChange={(v) => { setMoodOn(v); feelPrefs.setMoodRead(v); }} trackColor={{ true: theme.accent, false: theme.raised }} thumbColor={theme.text} {...({ activeThumbColor: theme.text } as object)} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontSize: 16 }}>Mood ring header</Text>
                  <Text style={{ color: theme.muted, fontSize: 13, marginTop: 2 }}>The top bar softly shifts color with your mood: pink when calm, olive when focused, golden when excited. Off keeps it plain.</Text>
                </View>
                <Switch value={ringOn} onValueChange={(v) => { setRingOn(v); feelPrefs.setMoodRing(v); }} trackColor={{ true: theme.accent, false: theme.raised }} thumbColor={theme.text} {...({ activeThumbColor: theme.text } as object)} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontSize: 16 }}>{NO_MOTOR ? 'Typing pulse (this device has no vibration)' : 'Soft haptics'}</Text>
                  <Text style={{ color: theme.muted, fontSize: 13, marginTop: 2 }}>{NO_MOTOR ? 'A soft glow around the message box as you type and when it gets you (this device has no vibration motor, so this stands in)' : 'A gentle tap when it gets you, a firmer one when something matters'}</Text>
                </View>
                <Switch value={hapticsOn} onValueChange={(v) => { setHapticsOn(v); feelPrefs.setHaptics(v); }} trackColor={{ true: theme.accent, false: theme.raised }} thumbColor={theme.text} {...({ activeThumbColor: theme.text } as object)} />
              </View>
              {Platform.OS === 'web' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.text, fontSize: 16 }}>Soft typing sound</Text>
                    <Text style={{ color: theme.muted, fontSize: 13, marginTop: 2 }}>A quiet tick with each key and a low tone when it gets you</Text>
                  </View>
                  <Switch value={soundOn} onValueChange={(v) => { setSoundOn(v); feelPrefs.setSound(v); }} trackColor={{ true: theme.accent, false: theme.raised }} thumbColor={theme.text} {...({ activeThumbColor: theme.text } as object)} />
                </View>
              ) : null}
              <Pressable accessibilityRole="button" style={{ marginTop: 14 }}
                onPress={() => confirm('Clear your mood history and tone feedback?', 'Clear', async () => {
                  setCleared((await clearMoodHistory()) ? 'Cleared.' : "Couldn't clear it. Try again.");
                })}>
                <Text style={{ color: theme.accent, fontSize: 15, fontWeight: '600' }}>Clear mood history</Text>
                {cleared ? <Text style={{ color: theme.muted, fontSize: 13, marginTop: 2 }}>{cleared}</Text> : null}
              </Pressable>
            </Card>
          </>
        ) : null}

        {/* Export */}
        {EXPORT_ENABLED ? (
          <>
            <Label theme={theme}>Export my data</Label>
            <Card theme={theme}>
              <Text style={{ color: theme.muted, fontSize: 13 }}>Saves a zip with a readable file for each chat (who said what, dates, attached file names) plus one JSON file with everything. Built on this device. Nothing is sent to an AI or anyone else.</Text>
              {([['All my chats', expChats, setExpChats], ['My memories', expMem, setExpMem], ['My build list', expBuild, setExpBuild]] as const).map(([label, v, set]) => (
                <View key={label} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
                  <Text style={{ flex: 1, color: theme.text, fontSize: 16 }}>{label}</Text>
                  <Switch value={v} onValueChange={set} trackColor={{ true: theme.accent, false: theme.raised }} thumbColor={theme.text} {...({ activeThumbColor: theme.text } as object)} />
                </View>
              ))}
              <Text style={{ color: theme.muted, fontSize: 12, marginTop: 10 }}>This file holds your private conversations. Only share it with people and places you trust. To export one chat, use Export on that chat in the Chats list.</Text>
              <Pressable accessibilityRole="button" disabled={expBusy || !(expChats || expMem || expBuild)} onPress={doExport}
                style={{ marginTop: 12, paddingVertical: 12, borderRadius: 12, alignItems: 'center', backgroundColor: theme.accent, opacity: expBusy || !(expChats || expMem || expBuild) ? 0.5 : 1 }}>
                {expBusy ? <ActivityIndicator color={theme.onAccent} /> : <Text style={{ color: theme.onAccent, fontSize: 16, fontWeight: '600' }}>Export</Text>}
              </Pressable>
              <Pressable accessibilityRole="button" disabled={expBusy || !(expChats || expMem || expBuild)} onPress={doCopy}
                style={{ marginTop: 8, paddingVertical: 12, borderRadius: 12, alignItems: 'center', backgroundColor: theme.raised, opacity: expBusy || !(expChats || expMem || expBuild) ? 0.5 : 1 }}>
                <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>Copy as text</Text>
              </Pressable>
              {expMsg ? <Text style={{ color: theme.muted, fontSize: 13, marginTop: 8 }}>{expMsg}</Text> : null}
            </Card>
          </>
        ) : null}

        {/* Privacy */}
        <Label theme={theme}>Privacy</Label>
        <Card theme={theme}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontSize: 16 }}>Face ID lock</Text>
              <Text style={{ color: theme.muted, fontSize: 13, marginTop: 2 }}>Asks when you open the app or come back after a minute</Text>
            </View>
            <Switch value={lock} onValueChange={(v) => { setLock(v); prefs.setFaceIdLock(v); }} trackColor={{ true: theme.accent, false: theme.raised }} thumbColor={theme.text} {...({ activeThumbColor: theme.text } as object)} />
          </View>
        </Card>

        {/* Legal */}
        <Label theme={theme}>Legal</Label>
        <Card theme={theme}>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(TERMS_URL)} style={{ paddingVertical: 4 }}>
            <Text style={{ color: theme.accent, fontSize: 15, fontWeight: '600' }}>Terms of Use</Text>
          </Pressable>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_URL)} style={{ paddingVertical: 4, marginTop: 6 }}>
            <Text style={{ color: theme.accent, fontSize: 15, fontWeight: '600' }}>Privacy Policy</Text>
          </Pressable>
          <Text style={{ color: theme.muted, fontSize: 12, marginTop: 10 }}>© 2026 Megan Ansley. Authentic is proprietary software. Patent pending.</Text>
        </Card>

        {/* App icon (needs the real app; hidden in Expo Go) */}
        {canChangeIcon ? (
          <>
            <Label theme={theme}>App icon</Label>
            <Card theme={theme}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                {ICON_PICKER.map((c) => {
                  const on = c.id === icon;
                  return (
                    <Pressable key={c.id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={c.label}
                      onPress={async () => { Haptics.selectionAsync().catch(() => {}); prefs.setIconPicked(true); if (await setIcon(c.id)) setIconState(c.id); }}
                      style={{ alignItems: 'center', gap: 6, flex: 1 }}>
                      <Image source={c.preview} style={{ width: 64, height: 64, borderRadius: 15, borderWidth: on ? 2 : 0, borderColor: theme.accent }} />
                      <Text style={{ color: on ? theme.text : theme.muted, fontSize: 12, textAlign: 'center' }}>{c.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          </>
        ) : null}

        {/* Theme */}
        <Label theme={theme}>Theme</Label>
        {THEME_CHOICES.map((c) => {
          const t = buildTheme(c.id);
          const on = c.id === theme.id;
          return (
            <Pressable key={c.id} accessibilityRole="radio" accessibilityState={{ checked: on }}
              onPress={() => { Haptics.selectionAsync().catch(() => {}); setTheme(c.id); }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, backgroundColor: theme.surface, borderWidth: on ? 2 : 1, borderColor: on ? theme.accent : theme.border }}>
              <View style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: t.accent, borderWidth: 1, borderColor: t.accentRing }} />
              </View>
              <Text style={{ flex: 1, color: theme.text, fontSize: 16 }}>{c.label}</Text>
              {on && <Text style={{ color: theme.accent, fontSize: 18, fontWeight: '700' }}>✓</Text>}
            </Pressable>
          );
        })}

        {/* Glow: how lit the logo is, in the theme's own color */}
        <Label theme={theme}>Glow</Label>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 10 }}>
          {GLOW_CHOICES.map((g) => {
            const on = g.id === glow;
            return (
              <Pressable key={g.id} accessibilityRole="radio" accessibilityState={{ checked: on }}
                onPress={() => { Haptics.selectionAsync().catch(() => {}); setGlow(g.id); }}
                style={{ flex: 1, paddingVertical: 14, borderRadius: 16, alignItems: 'center', backgroundColor: theme.surface, borderWidth: on ? 2 : 1, borderColor: on ? theme.accent : theme.border }}>
                <Text style={{ color: on ? theme.accent : theme.text, fontSize: 15, fontWeight: on ? '700' : '400' }}>{g.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable onPress={() => supabase.auth.signOut()}
          style={{ marginTop: 24, padding: 14, borderRadius: 16, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}>
          <Text style={{ color: theme.soft, fontSize: 16 }}>Sign out</Text>
        </Pressable>

        <Pressable onPress={confirmDelete} accessibilityRole="button"
          style={{ marginTop: 10, padding: 14, borderRadius: 16, alignItems: 'center' }}>
          <Text style={{ color: '#F0A3A3', fontSize: 15 }}>Delete account</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function Label({ children, theme }: { children: string; theme: Theme }) {
  return <Text style={{ color: theme.muted, fontSize: 13, marginLeft: 4, marginTop: 8 }}>{children}</Text>;
}

function Card({ children, theme }: { children: React.ReactNode; theme: Theme }) {
  return <View style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.border }}>{children}</View>;
}
