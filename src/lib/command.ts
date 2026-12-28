// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Command center: tell Authentic what to get done; it plans the steps (free engine), your Mac runs the ones
// you approve (Authentic Mac helper), and it keeps going until it's finished. Server: supabase/functions/agent.
import 'expo-sqlite/localStorage/install';
import { supabase } from './supabase';

export type Risk = 'safe' | 'review' | 'blocked';
export type StepStatus = 'proposed' | 'approved' | 'running' | 'done' | 'failed' | 'skipped' | 'blocked';
export type TaskStatus = 'thinking' | 'waiting' | 'ready' | 'running' | 'done' | 'failed' | 'cancelled';

export interface Step {
  id: string; round: number; title: string; why: string; command: string;
  risk: Risk; risk_reason: string; status: StepStatus;
  exit_code?: number | null; output?: string | null; started_at?: string; finished_at?: string;
  tool?: string; args?: Record<string, unknown>; // set for Authentic's own tools (web, builds, GitHub, Slack...); absent = a Mac step
}
export interface Task {
  id: string; prompt: string; status: TaskStatus; message: string | null; steps: Step[];
  rounds: number; auto_safe: boolean; device: string | null; created_at: string; updated_at: string;
  parent_id?: string | null; title?: string | null; // set on a side thread started by another task
}
export interface Device { device: string; name: string | null; os: string | null; trusted: boolean; last_seen: string }

export const ACTIVE: TaskStatus[] = ['thinking', 'waiting', 'ready', 'running'];

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('agent', { body });
  if (error) throw new Error("The command center couldn't be reached. Try again in a moment.");
  if (data?.error) throw new Error(data.error);
  return data;
}

export const startTask = (prompt: string, autoSafe: boolean) => call({ action: 'plan', prompt, auto_safe: autoSafe }) as Promise<{ task: Task }>;
export const approveSteps = (taskId: string, stepIds?: string[]) => call({ action: 'approve', task_id: taskId, step_ids: stepIds }) as Promise<{ task: Task }>;
export const skipStep = (taskId: string, stepId: string) => call({ action: 'skip', task_id: taskId, step_id: stepId }) as Promise<{ task: Task }>;
export const cancelTask = (taskId: string) => call({ action: 'cancel', task_id: taskId }) as Promise<{ task: Task }>;
export const followUp = (taskId: string, text: string) => call({ action: 'followup', task_id: taskId, text }) as Promise<{ task: Task }>;

export async function listTasks(): Promise<Task[]> {
  const { data, error } = await supabase.from('agent_tasks').select('*').order('created_at', { ascending: false }).limit(30);
  if (error) throw new Error(error.message);
  return (data ?? []) as Task[];
}

export async function listDevices(): Promise<Device[]> {
  const { data } = await supabase.from('agent_devices').select('*').order('last_seen', { ascending: false });
  return (data ?? []) as Device[];
}

// A Mac counts as connected if its helper checked in within the last 3 minutes (it checks in every minute).
export const isOnline = (d: Device) => Date.now() - new Date(d.last_seen).getTime() < 3 * 60_000;

// "Run look-only steps without asking": remembered on this device.
const AUTO = 'authentic.commandAutoSafe';
export const getAutoSafe = () => { try { return localStorage.getItem(AUTO) === '1'; } catch { return false; } };
export const setAutoSafe = (on: boolean) => { try { localStorage.setItem(AUTO, on ? '1' : '0'); } catch { /* ignore */ } };

export const EXAMPLES = [
  "What's taking up the most space on my Mac?",
  'Find my newest résumé PDF and open it',
  'Open Wellfound and LinkedIn in Chrome',
  'Clean up my Downloads: list anything older than 60 days',
  "What's on my calendar tomorrow?",
];

// Skydive-style controls (OpenAI's Skydive drives a Mac by voice): how fast to act, standing instructions, and
// "guide me" mode that only explains where things are. All remembered on this device, all free.
export type Speed = 'deliberate' | 'balanced' | 'fast';
export const SPEEDS: { key: Speed; label: string; hint: string }[] = [
  { key: 'deliberate', label: 'Deliberate', hint: 'Asks before every step' },
  { key: 'balanced', label: 'Balanced', hint: 'Follows the look-only checkbox below' },
  { key: 'fast', label: 'Fast', hint: 'Look-only steps run on their own, fewest steps' },
];
const SPEED = 'authentic.commandSpeed';
const INSTR = 'authentic.commandInstructions';
export const getSpeed = (): Speed => { try { const v = localStorage.getItem(SPEED); return v === 'deliberate' || v === 'fast' ? v : 'balanced'; } catch { return 'balanced'; } };
export const setSpeed = (s: Speed) => { try { localStorage.setItem(SPEED, s); } catch { /* ignore */ } };
export const getInstructions = () => { try { return localStorage.getItem(INSTR) ?? ''; } catch { return ''; } };
export const setInstructions = (t: string) => { try { localStorage.setItem(INSTR, t.slice(0, 600)); } catch { /* ignore */ } };

/** Builds the text sent to the planner from what you said plus your standing instructions, speed and guide mode. */
export function composePrompt(text: string, o: { speed: Speed; guide: boolean; instructions: string }): string {
  const extra: string[] = [];
  if (o.guide) extra.push('GUIDE MODE: do not change anything. Only look, then tell me step by step where to click or what to do myself.');
  if (o.speed === 'fast') extra.push('Use the fewest steps possible.');
  if (o.speed === 'deliberate') extra.push('Go one careful step at a time and explain each.');
  if (o.instructions.trim()) extra.push(`How I like to work: ${o.instructions.trim()}`);
  return extra.length ? `${text}\n\n(${extra.join(' ')})` : text;
}
