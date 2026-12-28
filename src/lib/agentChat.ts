// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Agent mode in chat: say what you want done and Authentic does it itself, step by step, showing each step as it
// happens. It uses Authentic's own tools (web, search across everything, calendar, texts, build list, GitHub deploys,
// Salesforce, Slack/Teams, mail, Today board, memories) and your Mac. Anything that sends or ships waits for your tap.
// Server: supabase/functions/agent (action "act" starts, "resume" continues after Approve / Skip).
import { fetch as streamFetch } from 'expo/fetch';
import 'expo-sqlite/localStorage/install';
import { DEMO, supabase, supabaseUrl, supabasePublishableKey } from './supabase';
import type { Task } from './command';

export type { Task } from './command';

const AUTO = 'authentic.agentAuto';
/** Settings → "Do things for me": when on, a request like "deploy the functions" runs as a task without typing /do. */
export const getAgentAuto = () => { try { return localStorage.getItem(AUTO) !== '0'; } catch { return true; } };
export const setAgentAuto = (on: boolean) => { try { localStorage.setItem(AUTO, on ? '1' : '0'); } catch { /* ignore */ } };

const LEAD = '(?:(?:hey |ok |okay |so )?(?:authentic[,:]? )?)?(?:please |pls )?(?:(?:can|could|would) you (?:please )?|i need you to |i want you to |go |just )?';
// Clear requests to DO something with Authentic's own tools. Everything else stays a normal chat.
const DOES: RegExp[] = [
  /^(deploy|redeploy|ship it|ship that|ship the|release|restart|rerun|re-run)\b/,
  /^(sync|pull|refresh|scan)\b.*\b(salesforce|slack|teams|email|mail|inbox|texts?|messages|imessages?|leads|replies|work)\b/,
  /^(check|show|list|what('| i)?s)\b.*\b(builds?|build list|deploys?|deployments?|pull requests?|prs?|actions|runs?|workflows?)\b/,
  /^(add|put|queue|throw)\b.+\b(to|on|onto|in) (my |the )?(today( board)?|build list|reminders|calendar|memory)\b/,
  /^remind me\b/,
  /^remember (that|this)\b/,
  /^(approve|ship|merge)\b.*\b(build|preview|pr|it)\b/,
  /^(add|change|fix|make|remove|update|rename|build|create|redesign|restyle|turn)\b.+\b(in|to|on|for) (the )?(authentic|app|this app|the app)\b/,
  /^(look up|research|find out|dig into)\b.+\band\b.+\b(add|save|send|put|remind|draft|tell|email|text)\b/,
  /^(draft|write)\b.+\b(reply|response)\b.*\b(to|for)\b/,
  /^(schedule|book|set up|set a)\b.+\b(meeting|call|appointment|reminder|time)\b/,
  /^(open|find|move|clean up|organize|rename|delete)\b.+\b(on my mac|my mac|my desktop|my downloads|my documents|finder)\b/,
];

/** The task to run, or null when this is just a normal chat message. "/do ..." (or "/agent ...") always counts. */
export function agentGoal(text: string, auto = getAgentAuto()): string | null {
  const t = text.trim();
  const slash = t.match(/^\/(?:do|agent|task)\b[\s:,-]*([\s\S]*)$/i);
  if (slash) return slash[1].trim();
  if (!auto || t.length < 8 || t.length > 1500 || t.includes('\n\n')) return null;
  const low = t.toLowerCase().replace(/[.!]+$/, '');
  const body = low.replace(new RegExp(`^${LEAD}`), '');
  return DOES.some((re) => re.test(body)) ? t : null;
}

type Body = Record<string, unknown>;

/** onTask(task, isThread): isThread is true for the side threads a task starts (they run in parallel). */
type OnTask = (t: Task, isThread: boolean) => void;

async function stream(body: Body, onTask: OnTask): Promise<Task> {
  const { data: s } = await supabase.auth.getSession();
  const token = s.session?.access_token;
  if (!token) throw new Error('Please sign in again.');
  const res = await streamFetch(`${supabaseUrl}/functions/v1/agent`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, apikey: supabasePublishableKey, 'content-type': 'application/json', accept: 'application/x-ndjson' },
    body: JSON.stringify({ ...body, stream: true, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
  });
  if (!res.ok || !res.body) throw new Error(res.status === 401 ? 'Please sign in again.' : `The agent had a problem (${res.status}). Try again.`);
  if ((res.headers.get('content-type') ?? '').includes('application/json')) {
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(j.error ?? 'Something went wrong. Try again.');
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let last: Task | null = null;
  let failure: string | null = null;
  const handle = (line: string) => {
    if (!line) return;
    let ev: { t?: string; task?: Task; error?: string; thread?: string };
    try { ev = JSON.parse(line); } catch { return; }
    if ((ev.t === 'task' || ev.t === 'done' || ev.t === 'thread') && ev.task) {
      const side = ev.t === 'thread' || !!ev.thread;
      if (!side) last = ev.task;
      onTask(ev.task, side);
    }
    else if (ev.t === 'error') failure = ev.error ?? 'Something went wrong.';
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf('\n')) >= 0) { handle(buf.slice(0, nl).trim()); buf = buf.slice(nl + 1); }
  }
  handle((buf + dec.decode()).trim());
  if (failure) throw new Error(failure);
  if (!last) throw new Error('The agent stopped before it answered. Try again.');
  return last;
}

export const runAgent = (prompt: string, history: { role: string; content: string }[], onTask: OnTask) =>
  stream({ action: 'act', prompt, history: history.slice(-6), auto_safe: true }, onTask);

/** Tap on Approve (approve: step ids, or undefined for all waiting) / Skip (skip: step ids). */
export const resumeAgent = (taskId: string, o: { approve?: string[]; skip?: string[] }, onTask: OnTask) =>
  stream({ action: 'resume', task_id: taskId, step_ids: o.approve, skip_ids: o.skip }, onTask);

export const continueAgent = (taskId: string, text: string, onTask: OnTask) =>
  stream({ action: 'followup', task_id: taskId, text }, onTask);

export type { OnTask };
export const isWorking = (t: Task) => t.status === 'thinking' || t.status === 'running';
export const waitingSteps = (t: Task) => t.steps.filter((s) => s.status === 'proposed' && s.risk !== 'blocked');

const STEP_ICON: Record<string, string> = { done: '✓', failed: '✕', skipped: '–', blocked: '⛔', running: '…', approved: '…', proposed: '?' };
export const stepIcon = (status: string) => STEP_ICON[status] ?? '•';

/** The text that gets saved to the chat (and read back as context later). */
export function summarize(t: Task): string {
  const done = t.steps.filter((s) => s.status === 'done').map((s) => `✓ ${s.title}`);
  const bad = t.steps.filter((s) => s.status === 'failed').map((s) => `✕ ${s.title}`);
  const wait = waitingSteps(t).map((s) => `? ${s.title} (waiting for your OK)`);
  const lines = [...done, ...bad, ...wait];
  return [t.message?.trim() || (t.status === 'failed' ? "That didn't work." : 'Done.'), lines.length ? `\n${lines.join('\n')}` : ''].join('\n').trim();
}

/** Keeps the agent turn in the chat history, so the next normal message knows what was done. Returns the conversation id. */
export async function saveAgentTurn(conversationId: string | null, userText: string, answer: string, taskId: string): Promise<string | null> {
  if (DEMO) return conversationId;
  try {
    let id = conversationId;
    if (!id) {
      const { data, error } = await supabase.from('conversations').insert({ title: userText.replace(/^\/\w+\s*/, '').slice(0, 60) || 'Task' }).select('id').single();
      if (error || !data) return null;
      id = data.id as string;
    }
    const { error } = await supabase.from('messages').insert([
      { conversation_id: id, role: 'user', content: userText },
      { conversation_id: id, role: 'assistant', content: answer, meta: { agent_task: taskId } },
    ]);
    if (error) return conversationId;
    await supabase.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', id);
    return id;
  } catch { return conversationId; }
}
