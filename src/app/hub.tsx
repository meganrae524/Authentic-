// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Everything: one place that lists every Authentic feature, grouped by category.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, type Href } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { isOwner } from '@/lib/plan';
import { mailStatus } from '@/lib/mail';
import { healthReady } from '@/lib/health';
import { skydiveReady } from '@/lib/skydive';
import { supabase } from '@/lib/supabase';
import { CRM_ENABLED, DAY_ENABLED, EWAY_ENABLED, FRIENDS_ENABLED, HEALTH_ENABLED, IMPORT_ENABLED, KNOW_ENABLED, MAIL_ENABLED, DOCS_ENABLED, OSINT_ENABLED, PODCAST_ENABLED, SKYDIVE_ENABLED, VAULT_ENABLED, WORK_ENABLED } from '@/lib/flags';

type Item = { icon: string; label: string; blurb: string; href: Href; show?: boolean };
type Group = { title: string; items: Item[] };

export default function Hub() {
  const { theme } = useTheme();
  const [owner, setOwner] = useState(false);
  useEffect(() => { isOwner().then(setOwner); }, []);
  // Email stays hidden until its server function is deployed (supabase/functions/mail).
  const [mailOk, setMailOk] = useState(false);
  useEffect(() => { mailStatus().then(() => setMailOk(true)).catch(() => {}); }, []);
  // Health stays hidden until its table exists (supabase/migrations/20261216c_health_log.sql).
  const [healthOk, setHealthOk] = useState(false);
  useEffect(() => { healthReady().then(setHealthOk); }, []);
  // Skydive stays hidden until its table exists (supabase/migrations/20261217_skydive_log.sql).
  const [skyOk, setSkyOk] = useState(false);
  useEffect(() => { skydiveReady().then(setSkyOk); }, []);
  // Friends stays hidden until its database tables exist (see supabase/migrations/20261216b_friends.sql).
  const [friendsReady, setFriendsReady] = useState(false);
  useEffect(() => { supabase.from('friend_profiles').select('user_id').limit(1).then(({ error }) => setFriendsReady(!error)); }, []);

  const groups: Group[] = [
    { title: 'Talk', items: [
      { icon: '✎', label: 'Chats', blurb: 'Every conversation, by Space', href: '/menu' },
      { icon: '✉', label: 'Replies in your voice', blurb: 'Draft answers that sound like you', href: '/replies' },
      { icon: '⌘', label: 'Command center', blurb: 'Run things with one sentence', href: '/command' },
    ] },
    { title: 'Your day', items: [
      { icon: '☾', label: 'Your day', blurb: 'Daily read and getting started', href: '/day', show: DAY_ENABLED },
      { icon: '◎', label: 'You', blurb: 'Memories and files', href: '/you' },
      { icon: '✚', label: 'Health', blurb: 'Log sleep, steps, water, energy', href: '/health', show: HEALTH_ENABLED && healthOk },
      { icon: '☁', label: 'Skydive', blurb: 'Log jumps and a bucket list', href: '/skydive', show: SKYDIVE_ENABLED && skyOk },
      { icon: '♡', label: 'Friends', blurb: 'Add friends and see how you match', href: '/friends', show: FRIENDS_ENABLED && friendsReady },
      { icon: '🔒', label: 'Vault', blurb: 'Documents and medical records, behind Face ID', href: '/vault', show: VAULT_ENABLED },
      { icon: '▤', label: 'Documents', blurb: 'Turn info into templates + PDFs', href: '/docs', show: DOCS_ENABLED },
      { icon: '◉', label: 'Podcast', blurb: 'Host your show, Apple + Spotify feed', href: '/podcast', show: PODCAST_ENABLED },
      { icon: '✦', label: 'Know yourself', blurb: 'Quick, private tests', href: '/know', show: KNOW_ENABLED },
    ] },
    { title: 'Work', items: [
      { icon: '#', label: 'Authentic Workforce', blurb: 'Your team, channels and DMs', href: '/workspace' },
      { icon: '✉', label: 'Email', blurb: 'Gmail and Outlook, triaged', href: '/mail', show: MAIL_ENABLED && mailOk },
      { icon: '✦', label: 'Slack & Teams', blurb: 'Triage your connected inboxes', href: '/work', show: WORK_ENABLED },
      { icon: '$', label: 'Salesforce', blurb: 'Open tasks, leads and deals, with next steps', href: '/crm', show: CRM_ENABLED },
      { icon: '⚡', label: 'E-Way', blurb: 'Free AI engines: live status and a test', href: '/eway', show: EWAY_ENABLED },
      { icon: '⌕', label: 'Research', blurb: 'OSINT research tools', href: '/osint', show: OSINT_ENABLED },
    ] },
    { title: 'Bring and build', items: [
      { icon: '⇩', label: 'Import', blurb: 'From ChatGPT, Claude, Gemini', href: '/import', show: IMPORT_ENABLED },
      { icon: '☰', label: 'Build list', blurb: 'Ideas waiting to be built', href: '/buildlist', show: owner },
      { icon: '⎇', label: 'Repo visibility checker', blurb: 'Is your code private?', href: '/repocheck', show: owner },
    ] },
    { title: 'Account', items: [{ icon: '⚙', label: 'Settings', blurb: 'Look, privacy, export', href: '/settings' }] },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 }}>
        <Text style={{ color: theme.text, ...display(28) }}>Everything</Text>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.text, fontSize: 16 }}>✕</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 18, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        {groups.map((g) => {
          const items = g.items.filter((i) => i.show !== false);
          if (!items.length) return null;
          return (
            <View key={g.title} style={{ gap: 8 }}>
              <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>{g.title}</Text>
              {items.map((i) => (
                <Pressable key={i.label} accessibilityRole="button"
                  onPress={() => { Haptics.selectionAsync().catch(() => {}); router.push(i.href); }}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: pressed ? theme.raised : theme.surface })}>
                  <Text style={{ color: theme.accent, fontSize: 20, width: 26, textAlign: 'center' }}>{i.icon}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>{i.label}</Text>
                    <Text style={{ color: theme.muted, fontSize: 13, marginTop: 1 }}>{i.blurb}</Text>
                  </View>
                  <Text style={{ color: theme.muted, fontSize: 18 }}>›</Text>
                </Pressable>
              ))}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
