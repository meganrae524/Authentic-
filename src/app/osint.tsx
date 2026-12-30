// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// OSINT research. Two ways in:
//   Ask         – a conversation: ask in plain words, Authentic runs the right public-source checks and answers
//                 like an analyst, with each check's full report and sources one tap away.
//   Quick check – paste a link, website, email, IP or company and get the report directly.
// People lookups are public + professional only, with a stated reason (via Ask). Web first; off on iOS until approved (lib/flags).
import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useTheme, type Theme } from '@/lib/theme';
import { display } from '@/lib/type';
import { OSINT_ENABLED } from '@/lib/flags';
import {
  agreeToPolicy, agreedToPolicy, ASK_EXAMPLES, askResearch, clearLookups, KINDS, recentLookups, rememberLookup, reportText, runOsint,
  type Level, type OsintKind, type OsintReport, type ResearchTurn,
} from '@/lib/osint';
import { loadCases, newCase, saveToCase, type Case } from '@/lib/cases';
import { reportAnswer, REPORT_REASONS, type ReportReason } from '@/lib/reports';

const TONE: Record<Level, { dot: string; label: string }> = {
  bad: { dot: '#E8837A', label: 'Red flag' },
  warn: { dot: '#E5B567', label: 'Check' },
  good: { dot: '#9DC48A', label: 'Good sign' },
  info: { dot: '#9AA38E', label: 'Note' },
};

type Mode = 'ask' | 'quick';

export default function Osint() {
  const { theme } = useTheme();
  const [agreed, setAgreed] = useState(agreedToPolicy);
  const [mode, setMode] = useState<Mode>('ask');
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // Ask (chat)
  const [turns, setTurns] = useState<ResearchTurn[]>([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);

  // Quick check
  const [kind, setKind] = useState<OsintKind>('url');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<OsintReport | null>(null);
  const [recent, setRecent] = useState(recentLookups);

  const [error, setError] = useState('');
  const k = KINDS.find((x) => x.key === kind)!;

  if (!OSINT_ENABLED) {
    return (
      <Shell theme={theme} scroll={scroll}>
        <Text style={{ color: theme.soft, fontSize: 15 }}>{'Research is coming to the iPhone app soon. It\'s on the web version now.'}</Text>
      </Shell>
    );
  }

  const ask = async (text = question) => {
    const q = text.trim();
    if (!q || asking) return;
    const before = turns;
    setTurns([...before, { role: 'user', content: q }]);
    setQuestion(''); setAsking(true); setError('');
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    try {
      const { answer, reports } = await askResearch(q, before);
      setTurns((t) => [...t, { role: 'assistant', content: answer, reports }]);
      const worst = reports.some((r) => r.verdict.level === 'bad');
      Haptics.notificationAsync(worst ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
      setTurns(before); setQuestion(q);
    } finally {
      setAsking(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
    }
  };

  const run = async (kk = kind, t = target) => {
    const q = t.trim();
    if (!q || busy) return;
    setBusy(true); setError(''); setReport(null);
    try {
      const r = await runOsint(kk, q);
      setReport(r);
      rememberLookup(kk, q); setRecent(recentLookups());
      Haptics.notificationAsync(r.verdict.level === 'bad' ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
    } finally { setBusy(false); }
  };

  if (!agreed) {
    return (
      <Shell theme={theme} scroll={scroll}>
        <Card theme={theme}>
          <Text style={{ color: theme.text, fontSize: 18, fontWeight: '700' }}>Before you dig in</Text>
          <Text style={{ color: theme.soft, fontSize: 15, lineHeight: 22 }}>
            Research checks links, websites, email contacts, IP addresses, companies and, for a stated reason, named people, using public records only: domain registrations, DNS, security certificates, web archives and business registries. Every result shows its sources.
          </Text>
          <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>The rules</Text>
          {[
            'Use it to stay safe and do business: vet a guest, a lead, a vendor, a link or a site.',
            "You can look up a named person for a real reason (hiring, a client or vendor, a renter, a business deal, checking they are who they say). You get public, professional info only. Results can be about someone else with the same name.",
            "Never home addresses, personal phone numbers, live location, family, health, finances, leaked data, or anything about minors. Court and campaign records are public, partial and can match someone with the same name. A filing or charge proves nothing. Donor addresses are never shown. Hiring and renting checks here are not a background check: use an FCRA-compliant service with the person's consent.",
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
    <Shell theme={theme} scroll={scroll}>
      <View style={{ flexDirection: 'row', backgroundColor: theme.surface, borderRadius: 999, padding: 4, borderWidth: 1, borderColor: theme.border }}>
        {([['ask', 'Ask'], ['quick', 'Quick check']] as const).map(([m, label]) => (
          <Pressable key={m} onPress={() => { setMode(m); setError(''); }} accessibilityRole="tab" accessibilityState={{ selected: mode === m }}
            style={{ flex: 1, paddingVertical: 9, borderRadius: 999, alignItems: 'center', backgroundColor: mode === m ? theme.accent : 'transparent' }}>
            <Text style={{ color: mode === m ? theme.onAccent : theme.text, fontSize: 14, fontWeight: '700' }}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <Pressable onPress={() => router.push('/cases')} accessibilityRole="button"
        style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.border, gap: 4 }}>
        <Text style={{ color: theme.text, fontSize: 16, fontWeight: '700' }}>Investigation cases ›</Text>
        <Text style={{ color: theme.soft, fontSize: 13, lineHeight: 19 }}>Keep results together with source grades, notes and a cited PDF report.</Text>
      </Pressable>

      <Pressable onPress={() => router.push('/livemap')} accessibilityRole="button"
        style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.border, gap: 4 }}>
        <Text style={{ color: theme.text, fontSize: 16, fontWeight: '700' }}>Live world map ›</Text>
        <Text style={{ color: theme.soft, fontSize: 13, lineHeight: 19 }}>Earthquakes, fires, flights and conflict news on one map, from free public feeds.</Text>
      </Pressable>

      {mode === 'ask' ? (
        <>
          {!turns.length ? (
            <Card theme={theme}>
              <Text style={{ color: theme.text, fontSize: 16, fontWeight: '700' }}>Ask anything about a link, site, email, IP or company</Text>
              <Text style={{ color: theme.soft, fontSize: 14, lineHeight: 20 }}>
                Paste it right into your question. Authentic runs the public-source checks, then tells you what it means and what to verify next, with every source.
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {ASK_EXAMPLES.map((e) => <Chip key={e} theme={theme} label={e} onPress={() => setQuestion(e.replace('…', ''))} />)}
              </View>
            </Card>
          ) : null}

          {turns.map((t, i) => (t.role === 'user' ? (
            <View key={i} style={{ alignSelf: 'flex-end', maxWidth: '88%', backgroundColor: theme.raised, borderRadius: 16, borderBottomRightRadius: 4, paddingHorizontal: 14, paddingVertical: 10 }}>
              <Text selectable style={{ color: theme.text, fontSize: 15, lineHeight: 21 }}>{t.content}</Text>
            </View>
          ) : (
            <View key={i} style={{ gap: 8 }}>
              <Text selectable style={{ color: theme.text, fontSize: 15, lineHeight: 23 }}>{t.content}</Text>
              {(t.reports ?? []).map((r, j) => <ReportCard key={j} theme={theme} report={r} onMessage={setError} />)}
            </View>
          )))}

          {asking ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <ActivityIndicator color={theme.accent} />
              <Text style={{ color: theme.muted, fontSize: 14 }}>Checking public sources…</Text>
            </View>
          ) : null}
          {error ? <Text style={{ color: theme.soft, fontSize: 14 }}>{error}</Text> : null}

          <Card theme={theme}>
            <TextInput
              value={question} onChangeText={setQuestion} placeholder={turns.length ? 'Ask a follow-up…' : 'e.g. Is this link safe? Is this dealership legit?'}
              placeholderTextColor={theme.muted} multiline accessibilityLabel="Ask Research a question"
              onSubmitEditing={Platform.OS === 'web' ? () => ask() : undefined} blurOnSubmit={Platform.OS === 'web'}
              style={{ color: theme.text, backgroundColor: theme.raised, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, minHeight: 56, textAlignVertical: 'top' }}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button theme={theme} label={asking ? 'Checking…' : 'Ask'} onPress={() => ask()} disabled={asking || !question.trim()} /></View>
              {turns.length ? (
                <Pressable onPress={() => { setTurns([]); setError(''); }} accessibilityRole="button" style={{ justifyContent: 'center', paddingHorizontal: 14, borderRadius: 14, backgroundColor: theme.raised }}>
                  <Text style={{ color: theme.text, fontWeight: '600' }}>New</Text>
                </Pressable>
              ) : null}
            </View>
          </Card>
        </>
      ) : (
        <>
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
          {report ? <ReportView theme={theme} report={report} onMessage={setError} /> : null}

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
        </>
      )}

      <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 17, paddingRight: 72 }}>
        Public sources only. Research looks up things, and people only for a stated reason using public professional info. Never home addresses, phone numbers, location or private details.
      </Text>
    </Shell>
  );
}

// A check inside a chat answer: verdict at a glance, full report on tap.
function ReportCard({ theme, report, onMessage }: { theme: Theme; report: OsintReport; onMessage: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  const tone = TONE[report.verdict.level];
  return (
    <View style={{ gap: 10 }}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityHint={open ? 'Hide the full report' : 'Show the full report'}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: tone.dot, backgroundColor: pressed ? theme.raised : theme.surface })}>
        <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: tone.dot }} accessibilityLabel={tone.label} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.text, fontSize: 14, fontWeight: '600' }} numberOfLines={2}>{report.verdict.headline}</Text>
          <Text style={{ color: theme.muted, fontSize: 12 }} numberOfLines={1}>{KINDS.find((x) => x.key === report.kind)?.label ?? report.kind} · {report.target}</Text>
        </View>
        <Text style={{ color: theme.accent, fontSize: 13, fontWeight: '600' }}>{open ? 'Hide' : 'Report'}</Text>
      </Pressable>
      {open ? <ReportView theme={theme} report={report} onMessage={onMessage} compact /> : null}
    </View>
  );
}

function ReportView({ theme, report, onMessage, compact }: { theme: Theme; report: OsintReport; onMessage: (m: string) => void; compact?: boolean }) {
  const [reporting, setReporting] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [cases, setCases] = useState<Case[]>([]);

  const toCase = async (id: string) => {
    await saveToCase(id, report); setSaving(false);
    onMessage('Saved to your case. Find it under Investigation cases.');
  };
  const toNewCase = async () => {
    const all = newCase(`${report.target}`.slice(0, 60));
    await toCase(all[0].id);
  };

  const dig = () => {
    const ask = `Here's an OSINT check I just ran. Read it like an analyst: what does it really tell me, what's the risk, and what should I check next from public sources? Keep it to businesses, sites and public records.\n\n${reportText(report)}`;
    router.dismissTo({ pathname: '/', params: { q: ask } });
  };

  const sendReport = async (reason: ReportReason) => {
    await reportAnswer(`[OSINT] ${reportText(report)}`, reason, note);
    setReporting(false); setNote('');
    onMessage('Thanks. We got your report and will look at it.');
  };

  return (
    <>
      {!compact ? (
        <View style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: TONE[report.verdict.level].dot, gap: 6 }}>
          <Text style={{ color: TONE[report.verdict.level].dot, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 }}>VERDICT</Text>
          <Text style={{ color: theme.text, fontSize: 18, fontWeight: '700', lineHeight: 24 }}>{report.verdict.headline}</Text>
          <Text style={{ color: theme.muted, fontSize: 13 }} numberOfLines={2}>{report.target}</Text>
        </View>
      ) : null}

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
        <Chip theme={theme} label="Save to case" onPress={() => { setCases(loadCases().filter((c) => !c.closed)); setSaving((v) => !v); }} />
        <Chip theme={theme} label="Copy report" onPress={() => { Clipboard.setStringAsync(reportText(report)).catch(() => {}); onMessage('Copied.'); }} />
        <Chip theme={theme} label="Report a problem" onPress={() => setReporting((v) => !v)} />
      </View>

      {saving ? (
        <Card theme={theme}>
          <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>Save to which case?</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {cases.map((c) => <Chip key={c.id} theme={theme} label={c.title} onPress={() => toCase(c.id)} />)}
            <Chip theme={theme} on label="+ New case" onPress={toNewCase} />
          </View>
        </Card>
      ) : null}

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
  );
}

function Shell({ theme, scroll, children }: { theme: Theme; scroll: React.RefObject<React.ComponentRef<typeof ScrollView> | null>; children: React.ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: 130, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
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
