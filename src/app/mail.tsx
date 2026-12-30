// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Email: your unread Gmail and Outlook, triaged. Read-only; replies are drafts you can copy.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { mailConnect, mailDisconnect, mailInbox, mailStatus, mailAutoReply, MAIL_LABEL, type MailItem, type MailProvider, type MailStatus } from '@/lib/mail';

export default function Mail() {
  const { theme } = useTheme();
  const [st, setSt] = useState<MailStatus | null>(null);
  const [mails, setMails] = useState<MailItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [autoBusy, setAutoBusy] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try { setSt(await mailStatus()); } catch (e) { setMsg((e as Error).message); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refresh(); }, [refresh]);

  const sync = async () => {
    setBusy(true); setMsg('');
    try { const r = await mailInbox(); setMails(r.mails); if (r.problems.length) setMsg(r.problems[0]!); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  const connect = async (p: MailProvider) => { try { await mailConnect(p); } catch (e) { setMsg((e as Error).message); } };
  const drop = async (p: MailProvider) => { try { await mailDisconnect(p); setMails(null); await refresh(); } catch (e) { setMsg((e as Error).message); } };

  const autoReply = async (id: string) => {
    setAutoBusy(id);
    try {
      const r = await mailAutoReply('gmail', id);
      setMsg(r.sent ? "I sent a reply for you." : "Couldn't send that one right now.");
      if (r.sent) {
        setTimeout(() => {
          setMails((prev) => prev ? prev.filter(m => m.id !== id) : null);
        }, 800);
      }
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setAutoBusy(null);
    }
  };

  const btn = { backgroundColor: theme.accent, borderRadius: 12, padding: 13, alignItems: 'center' } as const;
  const card = { padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, gap: 6 } as const;
  const connected = st?.connections ?? [];
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 }}>
        <Text style={{ color: theme.text, ...display(28) }}>Email</Text>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.text, fontSize: 16 }}>✕</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 12, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        {!st ? <ActivityIndicator color={theme.accent} /> : (
          <>
            <Text style={{ color: theme.muted, fontSize: 14, lineHeight: 20 }}>Authentic reads your unread mail, flags what&apos;s urgent and drafts replies in your voice. It can only read: it never sends, deletes or changes anything.</Text>
            {(['gmail', 'outlook'] as MailProvider[]).map((p) => {
              const c = connected.find((x) => x.provider === p);
              return (
                <View key={p} style={card}>
                  <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>{MAIL_LABEL[p]}</Text>
                  {c ? (
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ color: theme.muted }}>Connected{c.account_email ? `: ${c.account_email}` : ''}</Text>
                      <Pressable onPress={() => drop(p)} accessibilityRole="button"><Text style={{ color: theme.muted }}>Disconnect</Text></Pressable>
                    </View>
                  ) : st.available[p] ? (
                    <Pressable onPress={() => connect(p)} style={btn} accessibilityRole="button"><Text style={{ color: theme.onAccent, fontWeight: '600' }}>Connect {MAIL_LABEL[p]}</Text></Pressable>
                  ) : <Text style={{ color: theme.muted, fontSize: 13 }}>Not switched on for Authentic yet.</Text>}
                </View>
              );
            })}
            <Text style={{ color: theme.muted, fontSize: 12 }}>iCloud Mail can&apos;t be connected directly (Apple doesn&apos;t allow it). Forward it to Gmail or Outlook and it shows up here.</Text>
            {connected.length > 0 && (
              <Pressable onPress={sync} disabled={busy} style={[btn, { opacity: busy ? 0.6 : 1 }]} accessibilityRole="button">
                <Text style={{ color: theme.onAccent, fontWeight: '600' }}>{busy ? 'Reading your mail…' : mails ? 'Check again' : 'Check my unread mail'}</Text>
              </Pressable>
            )}
            {!!msg && <Text style={{ color: theme.muted, fontSize: 14 }}>{msg}</Text>}
            {mails && mails.length === 0 && <Text style={{ color: theme.muted }}>Nothing unread from the last 3 days.</Text>}
            {mails?.slice().sort((a, b) => Number(b.urgent) - Number(a.urgent)).map((m) => (
              <View key={`${m.provider}${m.id}`} style={card}>
                <Text style={{ color: m.urgent ? theme.accent : theme.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>{m.urgent ? 'Urgent · ' : ''}{MAIL_LABEL[m.provider]}</Text>
                <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>{m.subject || '(no subject)'}</Text>
                <Text style={{ color: theme.muted, fontSize: 13 }}>{m.from}</Text>
                <Text style={{ color: theme.soft, fontSize: 14, lineHeight: 20 }}>{m.summary ?? m.snippet}</Text>
                {!!m.draft && (
                  <View style={{ backgroundColor: theme.bg, borderRadius: 10, padding: 10, gap: 6 }}>
                    <Text selectable style={{ color: theme.text, fontSize: 14, lineHeight: 20 }}>{m.draft}</Text>
                    <Pressable onPress={() => Clipboard.setStringAsync(m.draft!).then(() => setMsg('Draft copied.'))} accessibilityRole="button"><Text style={{ color: theme.accent, fontSize: 14 }}>Copy draft</Text></Pressable>
                  </View>
                )}
                {m.provider === 'gmail' && m.needs_reply && (
                  <Pressable 
                    onPress={() => autoReply(m.id)} 
                    disabled={autoBusy === m.id}
                    style={{ backgroundColor: theme.accentSoft, padding: 10, borderRadius: 10, alignItems: 'center' }}
                    accessibilityRole="button"
                  >
                    <Text style={{ color: theme.accent, fontWeight: '600', fontSize: 14 }}>
                      {autoBusy === m.id ? 'Sending…' : 'Let Authentic reply for me'}
                    </Text>
                  </Pressable>
                )}
                <Pressable onPress={() => Linking.openURL(m.link)} accessibilityRole="link"><Text style={{ color: theme.accent, fontSize: 14 }}>Open in {MAIL_LABEL[m.provider]}</Text></Pressable>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
