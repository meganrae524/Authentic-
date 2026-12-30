// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Command center: tell Authentic what to get done. It plans the steps on the free engine, your Mac runs the
// ones you approve (Authentic Mac helper), and it keeps going until it's finished. lib/command.ts + functions/agent.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useTheme, type Theme } from '@/lib/theme';
import { display } from '@/lib/type';
import { BRIDGE_GUIDE_URL } from '@/lib/site';
import {
  ACTIVE, approveSteps, cancelTask, composePrompt, EXAMPLES, followUp, getAutoSafe, getInstructions, getSpeed, isOnline, listDevices, listTasks, setAutoSafe, setInstructions, setSpeed, skipStep, SPEEDS, startTask,
  type Speed,
  type Device, type Step, type StepStatus, type Task,
} from '@/lib/command';

const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, Consolas, monospace' });
const HELPER_URL = BRIDGE_GUIDE_URL;

const STEP_TONE: Record<StepStatus, { dot: string; label: string }> = {
  proposed: { dot: '#E5B567', label: 'Waiting for your OK' },
  approved: { dot: '#9AA38E', label: 'Approved, up next' },
  running: { dot: '#8FB7D9', label: 'Running on your Mac' },
  done: { dot: '#9DC48A', label: 'Done' },
  failed: { dot: '#E8837A', label: 'Failed' },
  skipped: { dot: '#6F7766', label: 'Skipped' },
  blocked: { dot: '#E8837A', label: "Won't run" },
};

const RISK_LABEL = { safe: 'Look only', review: 'Changes things', blocked: 'Blocked' } as const;

export default function Command() {
  const { theme } = useTheme();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [prompt, setPrompt] = useState('');
  const [autoSafe, setAuto] = useState(getAutoSafe);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const devLoaded = useRef(0);
  const [speed, setSpd] = useState<Speed>(getSpeed);
  const [guide, setGuide] = useState(false);
  const [instr, setInstr] = useState(getInstructions);
  const [listening, setListening] = useState(false);
  const heard = useRef('');

  // Talk instead of type (like Skydive's voice mode): tap the mic, say it, tap again or pause to send what you said into the box.
  useSpeechRecognitionEvent('result', (e) => { const t = e.results[0]?.transcript ?? ''; heard.current = t; setPrompt(t); });
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('error', (e) => {
    setListening(false);
    if (e.error === 'not-allowed') setError('Allow the microphone and speech recognition for Authentic in Settings.');
  });
  const toggleMic = async () => {
    if (listening) { ExpoSpeechRecognitionModule.stop(); return; }
    setError('');
    try {
      const p = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!p.granted) { setError('Allow the microphone and speech recognition for Authentic in Settings.'); return; }
      heard.current = '';
      setListening(true);
      ExpoSpeechRecognitionModule.start({ lang: 'en-US', interimResults: true, continuous: false, addsPunctuation: true });
    } catch { setListening(false); setError("Voice isn't available here. You can type it instead."); }
  };

  const refresh = useCallback(async () => {
    try {
      setTasks(await listTasks());
      if (Date.now() - devLoaded.current > 30_000) { devLoaded.current = Date.now(); setDevices(await listDevices()); }
    } catch { setTasks((t) => t ?? []); }
  }, []);

  useFocusEffect(useCallback(() => { devLoaded.current = 0; refresh(); }, [refresh]));

  // Live updates while anything is in progress.
  const anyActive = (tasks ?? []).some((t) => ACTIVE.includes(t.status));
  useEffect(() => {
    if (!anyActive) return;
    const t = setInterval(refresh, 2500);
    return () => clearInterval(t);
  }, [anyActive, refresh]);

  const upsert = (t: Task) => setTasks((all) => [t, ...(all ?? []).filter((x) => x.id !== t.id)].sort((a, b) => b.created_at.localeCompare(a.created_at)));

  const go = async (text = prompt) => {
    const q = text.trim();
    if (!q || busy) return;
    setBusy(true); setError('');
    try {
      const { task } = await startTask(composePrompt(q, { speed, guide, instructions: instr }), speed === 'fast' || (speed === 'balanced' && autoSafe));
      upsert(task); setPrompt('');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const act = async (fn: () => Promise<{ task: Task }>) => {
    setError('');
    try { const { task } = await fn(); upsert(task); Haptics.selectionAsync().catch(() => {}); } catch (e) { setError((e as Error).message); }
  };

  const online = devices.filter(isOnline);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: 80, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.text, ...display(30) }}>Command center</Text>
            <Text style={{ color: theme.muted, fontSize: 13 }}>You say it. Your Mac does it. You approve every step.</Text>
          </View>
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button"><Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>Done</Text></Pressable>
        </View>

        <Card theme={theme}>
          {online.length ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: '#9DC48A' }} />
              <Text style={{ color: theme.text, fontSize: 15, flex: 1 }}>
                {online.map((d) => d.name ?? 'Mac').join(', ')} connected
                <Text style={{ color: theme.muted }}>{online.some((d) => d.trusted) ? ' · changes run after your OK here' : ' · changes also ask on the Mac'}</Text>
              </Text>
            </View>
          ) : (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: '#E5B567' }} />
                <Text style={{ color: theme.text, fontSize: 15, flex: 1 }}>{devices.length ? `${devices[0].name ?? 'Your Mac'} is offline` : 'No Mac connected yet'}</Text>
              </View>
              <Text style={{ color: theme.soft, fontSize: 14, lineHeight: 20 }}>
                {devices.length
                  ? 'Wake it up or open the lid. Steps you approve wait here and run as soon as it checks in (about once a minute).'
                  : 'The Authentic Mac helper does the work. Set it up once (5 minutes), or update it if you already use it for iMessages.'}
              </Text>
              <Text onPress={() => Linking.openURL(HELPER_URL)} style={{ color: theme.accent, fontSize: 14, fontWeight: '600' }}>Mac helper setup ↗</Text>
            </>
          )}
        </Card>

        <Card theme={theme}>
          <TextInput
            value={prompt} onChangeText={setPrompt} placeholder="What should your Mac do?" placeholderTextColor={theme.muted} multiline
            accessibilityLabel="What should your Mac do?"
            style={{ color: theme.text, backgroundColor: theme.raised, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, minHeight: 70, textAlignVertical: 'top' }}
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={toggleMic} accessibilityRole="button" accessibilityLabel={listening ? 'Stop listening' : 'Talk instead of typing'}
              style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, backgroundColor: listening ? theme.accent : theme.raised }}>
              <Text style={{ color: listening ? theme.onAccent : theme.text, fontWeight: '600' }}>{listening ? '● Listening… tap to stop' : '🎙 Talk'}</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SPEEDS.map((x) => (
              <Pressable key={x.key} onPress={() => { setSpeed(x.key); setSpd(x.key); }} accessibilityRole="button" accessibilityLabel={`${x.label}: ${x.hint}`}
                style={{ paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: speed === x.key ? theme.accentRing : theme.border, backgroundColor: speed === x.key ? theme.accentSoft : 'transparent' }}>
                <Text style={{ color: speed === x.key ? theme.text : theme.muted, fontSize: 13, fontWeight: '600' }}>{x.label}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => setGuide(!guide)} accessibilityRole="switch" accessibilityState={{ checked: guide }}
              style={{ paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: guide ? theme.accentRing : theme.border, backgroundColor: guide ? theme.accentSoft : 'transparent' }}>
              <Text style={{ color: guide ? theme.text : theme.muted, fontSize: 13, fontWeight: '600' }}>Guide me only</Text>
            </Pressable>
          </View>
          <Text style={{ color: theme.muted, fontSize: 12 }}>{SPEEDS.find((x) => x.key === speed)?.hint}{guide ? ' · Guide me only: it looks and tells you where to click, and changes nothing.' : ''}</Text>
          <TextInput value={instr} onChangeText={(t) => { setInstr(t); setInstructions(t); }} placeholder="How you like to work (optional), e.g. always use Chrome"
            placeholderTextColor={theme.muted} accessibilityLabel="How you like to work"
            style={{ color: theme.text, backgroundColor: theme.raised, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14 }} />
          <Button theme={theme} label={busy ? 'Planning the steps…' : 'Go'} onPress={() => go()} disabled={busy || !prompt.trim()} />
          <Pressable onPress={() => { setAutoSafe(!autoSafe); setAuto(!autoSafe); }} accessibilityRole="switch" accessibilityState={{ checked: autoSafe }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: theme.accent, backgroundColor: autoSafe ? theme.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {autoSafe ? <Text style={{ color: theme.onAccent, fontSize: 14, fontWeight: '800' }}>✓</Text> : null}
            </View>
            <Text style={{ color: theme.soft, fontSize: 14, flex: 1 }}>Run look-only steps without asking (anything that changes things still waits for you)</Text>
          </Pressable>
          {!tasks?.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {EXAMPLES.map((e) => <Chip key={e} theme={theme} label={e} onPress={() => setPrompt(e)} />)}
            </View>
          ) : null}
        </Card>

        {anyActive ? (
          <Pressable onPress={() => { (tasks ?? []).filter((t) => ACTIVE.includes(t.status)).forEach((t) => act(() => cancelTask(t.id))); }} accessibilityRole="button"
            style={{ alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: theme.raised }}>
            <Text style={{ color: '#E8837A', fontWeight: '700', fontSize: 14 }}>■ Stop everything</Text>
          </Pressable>
        ) : null}
        {error ? <Text style={{ color: '#F0A3A3', fontSize: 14 }}>{error}</Text> : null}
        {tasks === null ? <ActivityIndicator color={theme.accent} /> : null}

        {(tasks ?? []).map((t) => (
          <TaskCard key={t.id} theme={theme} task={t} macOnline={online.length > 0}
            onApprove={() => act(() => approveSteps(t.id))}
            onSkip={(id) => act(() => skipStep(t.id, id))}
            onCancel={() => act(() => cancelTask(t.id))}
            onFollowUp={(text) => act(() => followUp(t.id, text))} />
        ))}

        <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 17 }}>
          Planned on Authentic&apos;s free engine. Steps that only look run when you approve them (or automatically, if you checked the box). Steps that change
          things need your OK here, and ask on the Mac too unless you turned that off on the Mac. Admin (sudo), wiping disks, passwords and keys, and Mac security
          settings are never run.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function TaskCard({ theme, task, macOnline, onApprove, onSkip, onCancel, onFollowUp }: {
  theme: Theme; task: Task; macOnline: boolean;
  onApprove: () => void; onSkip: (id: string) => void; onCancel: () => void; onFollowUp: (text: string) => void;
}) {
  const [more, setMore] = useState('');
  const active = ACTIVE.includes(task.status);
  const pending = task.steps.filter((s) => s.status === 'proposed');
  const state =
    task.status === 'thinking' ? 'Thinking about the next step…'
    : task.status === 'waiting' ? `${pending.length} step${pending.length === 1 ? '' : 's'} waiting for your OK`
    : task.status === 'ready' ? (macOnline ? 'Sending to your Mac…' : 'Approved. Runs when your Mac checks in.')
    : task.status === 'running' ? 'Your Mac is on it…'
    : task.status === 'done' ? 'Done' : task.status === 'failed' ? "Couldn't finish" : 'Stopped';

  return (
    <Card theme={theme}>
      <Text style={{ color: theme.text, fontSize: 16, fontWeight: '700', lineHeight: 22 }}>{task.prompt}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {active && task.status !== 'waiting' ? <ActivityIndicator size="small" color={theme.accent} /> : null}
        <Text style={{ color: task.status === 'failed' ? '#E8837A' : theme.muted, fontSize: 13 }}>
          {state} · {new Date(task.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
        </Text>
      </View>
      {task.message ? <Text selectable style={{ color: theme.soft, fontSize: 15, lineHeight: 22 }}>{task.message}</Text> : null}

      {task.steps.map((s) => <StepRow key={s.id} theme={theme} step={s} onSkip={() => onSkip(s.id)} />)}

      {task.status === 'waiting' ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Button theme={theme} label={`Approve & run${pending.length > 1 ? ` (${pending.length})` : ''}`} onPress={onApprove} /></View>
          <Pressable onPress={onCancel} accessibilityRole="button" style={{ justifyContent: 'center', paddingHorizontal: 16, borderRadius: 14, backgroundColor: theme.raised }}>
            <Text style={{ color: theme.text, fontWeight: '600' }}>Stop</Text>
          </Pressable>
        </View>
      ) : active ? (
        <Text onPress={onCancel} style={{ color: theme.muted, fontSize: 13, fontWeight: '600' }}>Stop this task</Text>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput value={more} onChangeText={setMore} placeholder="Anything else on this?" placeholderTextColor={theme.muted}
            onSubmitEditing={() => { if (more.trim()) { onFollowUp(more.trim()); setMore(''); } }}
            style={{ flex: 1, color: theme.text, backgroundColor: theme.raised, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 }} />
          <Pressable onPress={() => { if (more.trim()) { onFollowUp(more.trim()); setMore(''); } }} disabled={!more.trim()} accessibilityRole="button"
            style={{ justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12, backgroundColor: theme.accent, opacity: more.trim() ? 1 : 0.5 }}>
            <Text style={{ color: theme.onAccent, fontWeight: '700' }}>Go</Text>
          </Pressable>
        </View>
      )}
    </Card>
  );
}

function StepRow({ theme, step, onSkip }: { theme: Theme; step: Step; onSkip: () => void }) {
  const [open, setOpen] = useState(step.status === 'failed');
  const tone = STEP_TONE[step.status];
  return (
    <View style={{ gap: 4, paddingTop: 8, borderTopWidth: 1, borderTopColor: theme.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: tone.dot }} accessibilityLabel={tone.label} />
        <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600', flex: 1 }}>{step.title}</Text>
        <Text style={{ color: step.risk === 'safe' ? theme.muted : step.risk === 'review' ? '#E5B567' : '#E8837A', fontSize: 12, fontWeight: '700' }}>{RISK_LABEL[step.risk]}</Text>
      </View>
      <Text selectable style={{ color: theme.soft, fontFamily: MONO, fontSize: 13, backgroundColor: theme.raised, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 }}>
        {step.command}
      </Text>
      <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
        <Text style={{ color: theme.muted, fontSize: 12 }}>
          {tone.label}{step.status === 'blocked' ? `: ${step.risk_reason}` : step.exit_code != null && step.status !== 'done' ? ` (code ${step.exit_code})` : ''}
        </Text>
        {step.why && step.status === 'proposed' ? <Text style={{ color: theme.muted, fontSize: 12, flex: 1 }}>{step.why}</Text> : null}
        {step.output ? <Text onPress={() => setOpen(!open)} style={{ color: theme.accent, fontSize: 12, fontWeight: '600' }}>{open ? 'Hide output' : 'Show output'}</Text> : null}
        {step.status === 'proposed' || step.status === 'approved' ? <Text onPress={onSkip} style={{ color: theme.muted, fontSize: 12, fontWeight: '600' }}>Skip</Text> : null}
      </View>
      {open && step.output ? (
        <ScrollView style={{ maxHeight: 260 }} nestedScrollEnabled>
          <Text selectable style={{ color: theme.soft, fontFamily: MONO, fontSize: 12, lineHeight: 17 }}>{step.output}</Text>
        </ScrollView>
      ) : null}
    </View>
  );
}

function Card({ children, theme }: { children: React.ReactNode; theme: Theme }) {
  return <View style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.border, gap: 10 }}>{children}</View>;
}

function Chip({ theme, label, onPress }: { theme: Theme; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ paddingVertical: 8, paddingHorizontal: 13, borderRadius: 999, backgroundColor: theme.raised }}>
      <Text style={{ color: theme.text, fontSize: 13, fontWeight: '600' }}>{label}</Text>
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
