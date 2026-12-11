// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Workspaces: separate on-device logs (Chat notes, Clinical / SOAP notes, Legal / Vault).
// Local-first: entries are written straight to this device's app storage. Nothing here is sent to an AI
// provider or to Supabase, and nothing here is read by chat answers or memories. Each workspace has its own key.
import 'expo-sqlite/localStorage/install';

export type WorkspaceId = 'chat' | 'clinical' | 'legal';

export const WORKSPACES: { id: WorkspaceId; label: string; hint: string; placeholder: string }[] = [
  { id: 'chat', label: 'Chat', hint: 'Quick notes and thoughts. Kept apart from your AI chats.', placeholder: 'Jot something down…' },
  { id: 'clinical', label: 'Clinical', hint: 'Client and SOAP notes. Stays on this device only.', placeholder: 'Client note…' },
  { id: 'legal', label: 'Vault', hint: 'Legal and sensitive records. Stays on this device only.', placeholder: 'Record to keep…' },
];

export type LogEntry = { id: string; at: number; text: string };

const key = (w: WorkspaceId) => `authentic.workspace.${w}`;

function read(w: WorkspaceId): LogEntry[] {
  try {
    const raw = localStorage.getItem(key(w));
    const list = raw ? (JSON.parse(raw) as LogEntry[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function write(w: WorkspaceId, list: LogEntry[]): boolean {
  try {
    localStorage.setItem(key(w), JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

/** Newest first. */
export function listEntries(w: WorkspaceId): LogEntry[] {
  return read(w).sort((a, b) => b.at - a.at);
}

/** Log directly: synchronous, no AI round trip, no network. Returns the saved entry, or null if empty or storage failed. */
export function logDirectly(w: WorkspaceId, text: string): LogEntry | null {
  const t = text.trim();
  if (!t) return null;
  const entry: LogEntry = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), text: t };
  return write(w, [...read(w), entry]) ? entry : null;
}

export function deleteEntry(w: WorkspaceId, id: string): void {
  write(w, read(w).filter((e) => e.id !== id));
}

export const SOAP_TEMPLATE = 'S (what they told me): \nO (what I saw / did): \nA (assessment): \nP (plan / next visit): ';

/** Only the Subjective/Objective/Assessment/Plan template is a SOAP note; split it for nicer display. */
export function soapParts(text: string): { label: string; body: string }[] | null {
  const m = text.match(/^S \(what they told me\): ([\s\S]*?)\nO \(what I saw \/ did\): ([\s\S]*?)\nA \(assessment\): ([\s\S]*?)\nP \(plan \/ next visit\): ([\s\S]*)$/);
  if (!m) return null;
  return [['Subjective', m[1]], ['Objective', m[2]], ['Assessment', m[3]], ['Plan', m[4]]]
    .map(([label, body]) => ({ label, body: body.trim() }))
    .filter((p) => p.body);
}
