// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Investigation cases: a case file holds Research results (with a fingerprint and a source grade), notes,
// and a cited report. Stored on this device only. Things, not people: same rules as Research.
import 'expo-sqlite/localStorage/install';
import { reportText, type OsintKind, type OsintReport } from './osint';
import { savePdf } from './docs';

export type Grade = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export const GRADES: { key: Grade; label: string }[] = [
  { key: 'A', label: 'A · Official or primary record' },
  { key: 'B', label: 'B · Usually reliable' },
  { key: 'C', label: 'C · Fairly reliable' },
  { key: 'D', label: 'D · Not usually reliable' },
  { key: 'E', label: 'E · Unreliable' },
  { key: 'F', label: 'F · Can\'t judge yet' },
];

export interface CaseItem { id: string; at: string; grade: Grade; hash: string; report: OsintReport; note: string }
export interface CaseNote { id: string; at: string; text: string }
export interface Case { id: string; title: string; created: string; closed?: boolean; items: CaseItem[]; notes: CaseNote[] }

const KEY = 'authentic.cases';
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export function loadCases(): Case[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; }
}
function save(all: Case[]) { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* ignore */ } }
function update(id: string, fn: (c: Case) => Case): Case[] {
  const all = loadCases().map((c) => (c.id === id ? fn(c) : c));
  save(all); return all;
}

export const newCase = (title: string): Case[] => {
  const all = [{ id: uid(), title: title.trim() || 'Untitled case', created: new Date().toISOString(), items: [], notes: [] } as Case, ...loadCases()];
  save(all); return all;
};
export const deleteCase = (id: string): Case[] => { const all = loadCases().filter((c) => c.id !== id); save(all); return all; };
export const toggleClosed = (id: string) => update(id, (c) => ({ ...c, closed: !c.closed }));
export const addNote = (id: string, text: string) => update(id, (c) => ({ ...c, notes: [...c.notes, { id: uid(), at: new Date().toISOString(), text: text.trim() }] }));
export const removeNote = (id: string, noteId: string) => update(id, (c) => ({ ...c, notes: c.notes.filter((n) => n.id !== noteId) }));
export const setGrade = (id: string, itemId: string, grade: Grade) => update(id, (c) => ({ ...c, items: c.items.map((i) => (i.id === itemId ? { ...i, grade } : i)) }));
export const removeItem = (id: string, itemId: string) => update(id, (c) => ({ ...c, items: c.items.filter((i) => i.id !== itemId) }));

// A starting grade by what was checked: registries and DNS are strong; handles and emails are weaker.
const START: Record<OsintKind, Grade> = { company: 'B', domain: 'B', ip: 'B', url: 'C', email: 'C', username: 'D', person: 'D', records: 'B', official: 'B' };

/** SHA-256 fingerprint of the saved report text, so a later edit or mix-up is easy to spot. */
export async function fingerprint(text: string): Promise<string> {
  try {
    const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    let h = 5381; for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
    return `weak-${(h >>> 0).toString(16)}`;
  }
}

export async function saveToCase(caseId: string, report: OsintReport): Promise<Case[]> {
  const hash = await fingerprint(reportText(report));
  const item: CaseItem = { id: uid(), at: new Date().toISOString(), grade: START[report.kind] ?? 'F', hash, report, note: '' };
  return update(caseId, (c) => ({ ...c, items: [...c.items, item] }));
}

/** The cited report, as markdown: findings, with grade, fingerprint and sources, then notes. */
export function caseMarkdown(c: Case): string {
  const out = [`# ${c.title}`, '', `Opened ${new Date(c.created).toLocaleDateString()} · ${c.items.length} findings · ${c.notes.length} notes`, ''];
  out.push('## Summary', '');
  if (!c.items.length) out.push('No findings saved yet.');
  c.items.forEach((i, n) => out.push(`${n + 1}. [${i.grade}] ${i.report.verdict.headline} (${i.report.kind}: ${i.report.target})`));
  out.push('', '## Findings', '');
  c.items.forEach((i, n) => {
    out.push(`### ${n + 1}. ${i.report.target}`, '', `Source grade ${i.grade}. Checked ${new Date(i.report.checkedAt).toLocaleString()}. Fingerprint ${i.hash.slice(0, 16)}`, '', `**${i.report.verdict.headline}**`, '');
    i.report.signals.forEach((s) => out.push(`- ${s.text}`));
    i.report.sections.forEach((s) => { out.push('', `**${s.title}**`); s.rows.forEach((r) => out.push(`- ${r.label}: ${r.value}`)); });
    out.push('', '**Sources**'); i.report.sources.forEach((s) => out.push(`- ${s.label}: ${s.href}`));
    if (i.note) out.push('', `Note: ${i.note}`);
    out.push('');
  });
  if (c.notes.length) { out.push('## Notes', ''); c.notes.forEach((n) => out.push(`- ${new Date(n.at).toLocaleDateString()}: ${n.text}`)); out.push(''); }
  out.push('## Grades', '', 'A official record, B usually reliable, C fairly reliable, D not usually reliable, E unreliable, F can\'t judge. Public sources only; verify before acting.');
  return out.join('\n');
}

export const exportCasePdf = (c: Case) => savePdf(caseMarkdown(c));
