// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// What the agent is doing inside a chat message: each step with a tick as it finishes, and Approve / Skip
// buttons for the ones that send or ship something. When a request is split into threads, each thread shows as its
// own card (title, status, steps) while they all work at once. Tap a step to see what it ran and what came back.
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { SANS } from '@/lib/type';
import { isWorking, stepIcon, waitingSteps, type Task } from '@/lib/agentChat';

const PRETTY: Record<string, string> = {
  web_search: 'Web', fetch_url: 'Web page', search_everything: 'Search', calendar: 'Calendar', find_contact: 'Contacts', imessages: 'Texts',
  query_data: 'Your data', builds: 'Build list', github_runs: 'GitHub', github_prs: 'GitHub', app_sync: 'Sync', today_add: 'Today', today_done: 'Today',
  memory_save: 'Memory', build_add: 'Build list', build_ship: 'Ship it', github_run: 'GitHub', slack_teams_send: 'Slack / Teams', draft_reply: 'Draft',
  spawn_threads: 'Threads',
};
const STATUS: Record<string, string> = { thinking: 'Thinking…', running: 'Working…', waiting: 'Needs your OK', ready: 'Waiting on your Mac', done: 'Done', failed: "Couldn't finish", cancelled: 'Stopped' };

function Steps({ task, hideThreads }: { task: Task; hideThreads?: boolean }) {
  const { theme } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const working = isWorking(task);
  return (
    <View style={{ gap: 6 }}>
      {task.steps.filter((s) => !(hideThreads && s.tool === 'spawn_threads')).map((s) => {
        const color = s.status === 'done' ? theme.accent : s.status === 'failed' || s.status === 'blocked' ? '#F0A3A3' : theme.soft;
        return (
          <View key={s.id}>
            <Pressable onPress={() => setOpen(open === s.id ? null : s.id)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.raised, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 }}>
              {s.status === 'running' || (s.status === 'approved' && working) ? <ActivityIndicator size="small" color={theme.accent} /> : <Text style={{ color, fontSize: 14, width: 16, textAlign: 'center' }}>{stepIcon(s.status)}</Text>}
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontSize: 14, fontFamily: SANS }} numberOfLines={open === s.id ? undefined : 1}>{s.title}</Text>
                <Text style={{ color: theme.muted, fontSize: 11, marginTop: 1 }}>
                  {s.tool ? PRETTY[s.tool] ?? s.tool : 'Your Mac'}{s.status === 'proposed' ? ' · waiting for your OK' : s.status === 'blocked' ? ` · ${s.risk_reason}` : ''}
                </Text>
              </View>
            </Pressable>
            {open === s.id ? (
              <View style={{ paddingHorizontal: 12, paddingVertical: 8, gap: 4 }}>
                <Text selectable style={{ color: theme.muted, fontSize: 12 }}>{s.command}</Text>
                {s.why ? <Text style={{ color: theme.soft, fontSize: 12 }}>{s.why}</Text> : null}
                {s.output ? <Text selectable style={{ color: theme.soft, fontSize: 12 }}>{s.output.slice(0, 1200)}</Text> : null}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function Taps({ task, onApprove, onSkip, disabled }: { task: Task; onApprove: (taskId: string, ids?: string[]) => void; onSkip: (taskId: string, ids: string[]) => void; disabled?: boolean }) {
  const { theme } = useTheme();
  const waiting = waitingSteps(task);
  if (!waiting.length) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
      <Pressable disabled={disabled} onPress={() => onApprove(task.id)} style={{ backgroundColor: theme.accent, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10, opacity: disabled ? 0.5 : 1 }}>
        <Text style={{ color: theme.bg, fontWeight: '700', fontSize: 14 }}>{waiting.length > 1 ? `Approve all ${waiting.length}` : 'Approve'}</Text>
      </Pressable>
      <Pressable disabled={disabled} onPress={() => onSkip(task.id, waiting.map((w) => w.id))} style={{ backgroundColor: theme.raised, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10, opacity: disabled ? 0.5 : 1 }}>
        <Text style={{ color: theme.text, fontSize: 14 }}>Skip</Text>
      </Pressable>
    </View>
  );
}

export function AgentRun({ task, threads = [], onApprove, onSkip, disabled }: {
  task: Task;
  threads?: Task[];
  onApprove: (taskId: string, ids?: string[]) => void;
  onSkip: (taskId: string, ids: string[]) => void;
  disabled?: boolean;
}) {
  const { theme } = useTheme();
  const working = isWorking(task);
  if (!task.steps.length && !working && !threads.length) return null;
  return (
    <View style={{ marginTop: 10, gap: 8 }}>
      <Steps task={task} hideThreads={threads.length > 0} />
      {threads.map((t) => (
        <View key={t.id} style={{ borderWidth: 1, borderColor: theme.raised, borderRadius: 14, padding: 10, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {isWorking(t) ? <ActivityIndicator size="small" color={theme.accent} /> : <Text style={{ color: t.status === 'done' ? theme.accent : theme.soft, width: 16, textAlign: 'center' }}>{t.status === 'done' ? '✓' : t.status === 'failed' ? '✕' : '•'}</Text>}
            <Text style={{ color: theme.text, fontSize: 14, fontWeight: '600', flex: 1 }} numberOfLines={1}>{t.title || t.prompt.slice(0, 50)}</Text>
            <Text style={{ color: theme.muted, fontSize: 12 }}>{STATUS[t.status] ?? t.status}</Text>
          </View>
          <Steps task={t} />
          {!isWorking(t) && t.message ? <Text style={{ color: theme.soft, fontSize: 13 }}>{t.message}</Text> : null}
          <Taps task={t} onApprove={onApprove} onSkip={onSkip} disabled={disabled} />
        </View>
      ))}
      <Taps task={task} onApprove={onApprove} onSkip={onSkip} disabled={disabled} />
      {task.status === 'ready' || (task.status === 'running' && !task.steps.some((s) => s.status === 'running' && s.tool)) ? (
        <Text style={{ color: theme.muted, fontSize: 12 }}>Waiting on your Mac to run its step. Make sure the Authentic Mac helper is on.</Text>
      ) : null}
    </View>
  );
}
