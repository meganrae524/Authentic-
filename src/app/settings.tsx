// Settings: your data (iCloud + iMessages), Face ID lock, theme, sign out.
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { supabase } from '@/lib/supabase';
import { buildTheme, GENDER_CHOICES, THEME_CHOICES, useTheme, type Theme } from '@/lib/theme';
import { connect, permissionStatus, syncNow, type SourceKey } from '@/lib/icloudSync';
import { prefs } from '@/lib/localPrefs';
import { canChangeIcon, currentIcon, ICON_CHOICES, setIcon, type IconId } from '@/lib/appIcon';
import { PlanCard } from '@/components/PlanCard';

const SOURCES: { key: SourceKey; label: string; desc: string }[] = [
  { key: 'calendar', label: 'Calendar', desc: 'Every calendar on this device, iCloud included' },
  { key: 'reminders', label: 'Reminders', desc: 'Open reminders from every list' },
  { key: 'contacts', label: 'Contacts', desc: 'Names, numbers, emails, birthdays' },
];

const BRIDGE_GUIDE = 'https://github.com/meganrae524/Authentic-/blob/main/bridge/README.md';

export default function Settings() {
  const { theme, setTheme, gender, setGender } = useTheme();
  const [perms, setPerms] = useState<Record<SourceKey, boolean>>({ calendar: false, reminders: false, contacts: false });
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [lock, setLock] = useState(prefs.faceIdLock());
  const [icon, setIconState] = useState<IconId>(currentIcon());
  const [imsg, setImsg] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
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

  const last = prefs.lastSync();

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
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom']}>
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

        {/* Privacy */}
        <Label theme={theme}>Privacy</Label>
        <Card theme={theme}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontSize: 16 }}>Face ID lock</Text>
              <Text style={{ color: theme.muted, fontSize: 13, marginTop: 2 }}>Asks when you open the app or come back after a minute</Text>
            </View>
            <Switch value={lock} onValueChange={(v) => { setLock(v); prefs.setFaceIdLock(v); }} trackColor={{ true: theme.accent, false: theme.raised }} thumbColor={theme.text} />
          </View>
        </Card>

        {/* Style: women vs men sets the starting look; everything below stays open to everyone */}
        <Label theme={theme}>Style</Label>
        <Card theme={theme}>
          <View style={{ flexDirection: 'row', gap: 8, backgroundColor: theme.raised, borderRadius: 12, padding: 4 }}>
            {GENDER_CHOICES.map((g) => {
              const on = g.id === gender;
              return (
                <Pressable key={g.id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={g.label}
                  onPress={() => {
                    if (on) return;
                    Haptics.selectionAsync().catch(() => {});
                    setGender(g.id);
                    if (g.theme === 'amber') setIconState('amber');
                    else if (icon === 'amber') setIconState('default');
                  }}
                  style={{ flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center', backgroundColor: on ? theme.accent : 'transparent', borderWidth: on ? 1 : 0, borderColor: theme.accentRing }}>
                  <Text style={{ color: on ? theme.onAccent : theme.soft, fontWeight: '600', fontSize: 15 }}>{g.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={{ color: theme.muted, fontSize: 12, marginTop: 8 }}>
            Sets your starting theme and icon. Every theme and icon below is still yours to pick, for women and men.
          </Text>
        </Card>

        {/* App icon (needs the real app; hidden in Expo Go) */}
        {canChangeIcon ? (
          <>
            <Label theme={theme}>App icon</Label>
            <Card theme={theme}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                {ICON_CHOICES.map((c) => {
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
