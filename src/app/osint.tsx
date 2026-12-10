// OSINT research: check a link, website, email contact, IP or company against public sources.
// Things, not people: there is no "search a person" mode. Web first; off on iOS until approved (lib/flags).
import { useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useTheme, type Theme } from '@/lib/theme';
import { display } from '@/lib/type';
import { OSINT_ENABLED } from '@/lib/flags';
import {
  agreeToPolicy, agreedToPolicy, clearLookups, KINDS, recentLookups, rememberLookup, reportText, runOsint,
  type Level, type OsintKind, type OsintReport,
} from '@/lib/osint';
import { reportAnswer, REPORT_REASONS, type ReportReason } from '@/lib/reports';

const TONE: Record<Level, { dot: string; label: string }> = {
  bad: { dot: '#E8837A', label: 'Red flag' },
  warn: { dot: '#E5B567', label: 'Check' },
  good: { dot: '#9DC48A', label: 'Good sign' },
  info: { dot: '#9AA38E', label: 'Note' },
};

export default function Osint() {
  const { theme } = useTheme();
  const [agreed, setAgreed] = useState(agreedToPolicy);
  const [kind, setKind] = useState<OsintKind>('url');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState<OsintReport | null>(null);
  const [recent, setRecent] = useState(recentLookups);
  const [reporting, setReporting] = useState(false);
  const [note, setNote] = useState('');
  const k = KINDS.find((x) => x.key === kind)!;

  if (!OSINT_ENABLED) {
    return (
      <Shell theme={theme}>
        <Text style={{ color: theme.soft, fontSize: 15 }}>{'Research is coming to the iPhone app soon. It\'s on the web version now.'}</Text>
      </Shell>
    );
  }

  const run = async (kk = kind, t = target) => {
    const q = t.trim();
    if (!q || busy) return;
    setBusy(true); setError(''); setReport(null); setReporting(false);
    try {
      const r = await runOsint(kk, q);
      setReport(r);
      rememberLookup(kk, q); setRecent(recentLookups());
      Haptics.notificationAsync(r.verdict.level === 'bad' ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
    } finally { setBusy(false); }
  };

  const dig = () => {
    if (!report) return;
    const ask = `Here's an OSINT check I just ran. Read it like an analyst: what does it really tell me, what's the risk, and what should I check next from public sources? Keep it to businesses, sites and public records.\n\n${reportText(report)}`;
    router.dismissTo({ pathname: '/', params: { q: ask } });
  };

  const sendReport = async (reason: ReportReason) => {
    if (!report) return;
    await reportAnswer(`[OSINT] ${reportText(report)}`, reason, note);
    setReporting(false); setNote('');
    setError('Thanks. We got your report and will look at it.');
  };

  if (!agreed) {
    return (
      <Shell theme={theme}>
        <Card theme={theme}>
          <Text style={{ color: theme.text, fontSize: 18, fontWeight: '700' }}>Before you dig in</Text>
          <Text style={{ color: theme.soft, fontSize: 15, lineHeight: 22 }}>
            Research checks links, websites, email contacts, IP addresses and companies using public records only: domain registrations, DNS, security certificates, web archives and business registries. Every result shows its sources.
          </Text>
          <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>The rules</Text>
          {[
            'Use it to stay safe and do business: vet a guest, a lead, a vendor, a link or a site.',
            "It doesn't search people. No home addresses, phone owners, live location or private details.",
            "Breach checks only work for your own sign-in email.",
            "Don't use it to stalk, harass, threaten or discriminate against anyone. That gets accounts removed.",
            'Public info can be wrong or out of date. Double-check before acting on it.',
          ].map((r) => (
            <View key={r} style={{ flexDirection: 'row', gap: 8 }}>
              <Text style={{ color: theme.accent, fontSize: 15 }}>•</Text>
              <Text style={{ color: theme.soft, fontSize: 15, lineHeight: 21, flex: 1 }}>{r}</Text>
            </View>
          ))}
          <Button theme={theme} label="I agree" onPress={() => { agreeToPolicy(); setAgreed(true); }} />
        </Card>
      </Shell>
    );
  }

  return (
    <Shell theme={theme}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {KINDS.map((x) => (
          <Chip key={x.key} theme={theme} on={kind === x.key} label={x.label} onPress={() => { setKind(x.key); setReport(null); setError(''); }} />
        ))}
      </ScrollView>

      <Card theme={theme}>
        <Text style={{ color: theme.soft, fontSize: 14, lineHeight: 20 }}>{k.hint}</Text>
        <TextInput
          value={target} onChangeText={setTarget} onSubmitEditing={() => run()} placeholder={k.placeholder} placeholderTextColor={theme.muted}
          autoCapitalize="none" autoCorrect={false} keyboardType={kind === 'email' ? 'email-address' : kind === 'url' || kind === 'domain' ? 'url' : 'default'}
          returnKeyType="search" accessibilityLabel={k.label}
          style={{ color: theme.text, backgroundColor: theme.raised, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 }}
        />
        <Button theme={theme} label={busy ? 'Checking public sources…' : 'Run check'} onPress={() => run()} disabled={busy || !target.trim()} />
      </Card>

      {busy ? <ActivityIndicator color={theme.accent} /> : null}
      {error ? <Text style={{ color: theme.soft, fontSize: 14 }}>{error}</Text> : null}

      {report ? (
        <>
          <View style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: TONE[report.verdict.level].dot, gap: 6 }}>
            <Text style={{ color: TONE[report.verdict.level].dot, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 }}>VERDICT</Text>
            <Text style={{ color: theme.text, fontSize: 18, fontWeight: '700', lineHeight: 24 }}>{report.verdict.headline}</Text>
            <Text style={{ color: theme.muted, fontSize: 13 }} numberOfLines={2}>{report.target}</Text>
          </View>

          {report.signals.length ? (
            <Card theme={theme}>
              {report.signals.map((s, i) => (
                <View key={i} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                  <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: TONE[s.level].dot, marginTop: 6 }} accessibilityLabel={TONE[s.level].label} />
                  <Text style={{ color: theme.text, fontSize: 15, lineHeight: 21, flex: 1 }}>{s.text}</Text>
                </View>
              ))}
            </Card>
          ) : null}

          {report.sections.map((sec) => (
            <Card key={sec.title} theme={theme}>
              <Text style={{ color: theme.text, fontSize: 15, fontWeight: '700' }}>{sec.title}</Text>
              {sec.rows.map((row, i) => (
                <View key={i} style={{ flexDirection: Platform.OS === 'web' ? 'row' : 'column', gap: Platform.OS === 'web' ? 12 : 2 }}>
                  <Text style={{ color: theme.muted, fontSize: 13, width: Platform.OS === 'web' ? 150 : undefined, flexShrink: 0 }}>{row.label}</Text>
                  <Text selectable onPress={row.href ? () => Linking.openURL(row.href!) : undefined}
                    style={{ color: row.href ? theme.accent : theme.soft, fontSize: 14, lineHeight: 20, flex: 1 }}>{row.value}</Text>
                </View>
              ))}
            </Card>
          ))}

          <Card theme={theme}>
            <Text style={{ color: theme.text, fontSize: 15, fontWeight: '700' }}>Sources</Text>
            {report.sources.map((s, i) => (
              <Text key={i} onPress={() => Linking.openURL(s.href)} style={{ color: theme.accent, fontSize: 14 }}>{s.label} ↗</Text>
            ))}
            <Text style={{ color: theme.muted, fontSize: 12 }}>Checked {new Date(report.checkedAt).toLocaleString()}</Text>
          </Card>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip theme={theme} on label="Dig deeper in chat" onPress={dig} />
            <Chip theme={theme} label="Copy report" onPress={() => { Clipboard.setStringAsync(reportText(report)).catch(() => {}); setError('Copied.'); }} />
            <Chip theme={theme} label="Report a problem" onPress={() => setReporting((v) => !v)} />
          </View>

          {reporting ? (
            <Card theme={theme}>
              <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>{'What\'s wrong with this result?'}</Text>
              <TextInput value={note} onChangeText={setNote} placeholder="Add a note (optional)" placeholderTextColor={theme.muted}
                style={{ color: theme.text, backgroundColor: theme.raised, borderRadius: 10, padding: 10, fontSize: 15 }} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {REPORT_REASONS.map((r) => <Chip key={r.key} theme={theme} label={r.label} onPress={() => sendReport(r.key)} />)}
              </View>
            </Card>
          ) : null}
        </>
      ) : null}

      {!report && !busy && recent.length ? (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: theme.muted, fontSize: 13 }}>Recent on this device</Text>
            <Text onPress={() => { clearLookups(); setRecent([]); }} style={{ color: theme.muted, fontSize: 13 }}>Clear</Text>
          </View>
          {recent.map((r) => (
            <Pressable key={`${r.kind}:${r.target}`} onPress={() => { setKind(r.kind); setTarget(r.target); run(r.kind, r.target); }}
              style={({ pressed }) => ({ paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: pressed ? theme.raised : theme.surface })}>
              <Text style={{ color: theme.text, fontSize: 14 }} numberOfLines={1}>
                <Text style={{ color: theme.muted }}>{KINDS.find((x) => x.key === r.kind)?.label} · </Text>{r.target}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 17 }}>
        Public sources only. Research checks things, never people, and never shows home addresses or private details.
      </Text>
    </Shell>
  );
}

function Shell({ theme, children }: { theme: Theme; children: React.ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: 80, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={{ color: theme.text, ...display(30) }}>Research</Text>
            <Text style={{ color: theme.muted, fontSize: 13 }}>OSINT · public sources, cited</Text>
          </View>
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button"><Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>Done</Text></Pressable>
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

function Card({ children, theme }: { children: React.ReactNode; theme: Theme }) {
  return <View style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.border, gap: 10 }}>{children}</View>;
}

function Chip({ theme, label, on, onPress }: { theme: Theme; label: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ paddingVertical: 8, paddingHorizontal: 13, borderRadius: 999, backgroundColor: on ? theme.accent : theme.raised }}>
      <Text style={{ color: on ? theme.onAccent : theme.text, fontSize: 13, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

function Button({ theme, label, onPress, disabled }: { theme: Theme; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={({ pressed }) => ({ padding: 14, borderRadius: 14, alignItems: 'center', backgroundColor: theme.accent, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 })}>
      <Text style={{ color: theme.onAccent, fontSize: 16, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}
