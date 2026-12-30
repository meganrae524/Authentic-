// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// OSINT research: public-source checks on websites, links, email contacts, IPs and companies.
// The work happens on the server (supabase/functions/osint), using free public sources only.
import 'expo-sqlite/localStorage/install';
import { DEMO, supabase } from './supabase';
import { SAMPLE_REPORT } from './osintSample';

export type OsintKind = 'domain' | 'url' | 'email' | 'ip' | 'company' | 'username' | 'person' | 'records' | 'official';
export type Level = 'good' | 'warn' | 'bad' | 'info';

export interface OsintReport {
  kind: OsintKind; target: string; checkedAt: string;
  verdict: { level: Level; headline: string };
  signals: { level: Level; text: string }[];
  sections: { title: string; rows: { label: string; value: string; href?: string }[] }[];
  sources: { label: string; href: string }[];
}

export const KINDS: { key: OsintKind; label: string; hint: string; placeholder: string; example: string }[] = [
  { key: 'url', label: 'Link check', hint: 'Is this link safe? Follows redirects and spots phishing tricks.', placeholder: 'Paste a link from a text, email or listing', example: 'bit.ly/3xYz…' },
  { key: 'domain', label: 'Website', hint: 'Who registered it, how old it is, what it runs on, its subdomains and history.', placeholder: 'example.com', example: 'carvana.com' },
  { key: 'email', label: 'Email', hint: 'Is this contact real? Checks the domain behind it. Your own email also gets a breach check.', placeholder: 'name@company.com', example: 'you@gmail.com' },
  { key: 'company', label: 'Company', hint: 'Public business registries, plus their website if you add it.', placeholder: 'Business name + website (optional)', example: 'Acme Motors acmemotors.com' },
  { key: 'records', label: 'Company records', hint: 'Public records on a business: who owns it, lawsuits, recalls, government contracts and political committees. Official sources, each linked.', placeholder: 'Business name', example: 'Carvana' },
  { key: 'official', label: 'Official', hint: 'An elected federal official: office, recent votes and campaign committee totals. Totals only, never donors.', placeholder: 'Full name of the official', example: 'Nancy Pelosi' },
  { key: 'username', label: 'Username', hint: 'Where a handle has a public profile across ~40 sites. Best on your own handles. Same name is not always same person.', placeholder: 'a username, no spaces', example: 'yourhandle' },
  { key: 'person', label: 'Person', hint: 'Public, professional info only, for a real reason. Type the full name, a | and why: hiring, client, renter, business or verify. Not a background check. Could be someone with the same name.', placeholder: 'Jane Smith|client', example: 'Jane Smith|client' },
  { key: 'ip', label: 'IP address', hint: 'Who runs the network behind an IP. Never a person or street address.', placeholder: '8.8.8.8', example: '8.8.8.8' },
];

export async function runOsint(kind: OsintKind, target: string): Promise<OsintReport> {
  if (DEMO) { await new Promise((r) => setTimeout(r, 400)); return SAMPLE_REPORT; }
  const { data, error } = await supabase.functions.invoke('osint', { body: { kind, target } });
  if (error) throw new Error("Research couldn't run right now. Try again in a moment.");
  if (data?.error) throw new Error(data.error);
  return data as OsintReport;
}

// Ask in plain words: Authentic runs the right checks and answers like an analyst, with the reports attached.
export interface ResearchTurn { role: 'user' | 'assistant'; content: string; reports?: OsintReport[] }

export async function askResearch(question: string, history: ResearchTurn[]): Promise<{ answer: string; reports: OsintReport[] }> {
  if (DEMO) { await new Promise((r) => setTimeout(r, 400)); return { answer: 'Sample answer: this site looks established.', reports: [SAMPLE_REPORT] }; }
  const { data, error } = await supabase.functions.invoke('osint', {
    body: { question, history: history.slice(-8).map((m) => ({ role: m.role, content: m.content })) },
  });
  if (error) throw new Error("Research couldn't run right now. Try again in a moment.");
  if (data?.error) throw new Error(data.error);
  return { answer: String(data?.answer ?? ''), reports: (data?.reports ?? []) as OsintReport[] };
}

export const ASK_EXAMPLES = [
  'Is this link safe? https://bit.ly/…',
  'Is acmemotors.com a legit dealership?',
  'Who runs the server at 8.8.8.8?',
  'Is this guest’s email real: name@company.com',
  'Has my email been in any breaches?',
  'Vetting a vendor: Jane Smith at Acme Motors',
  'Who owns Acme Motors, and have they been sued or recalled?',
  'How did Senator Warren vote lately?',
];

// Plain-text version of a report, for "Dig deeper in chat", copying, or a report.
export function reportText(r: OsintReport): string {
  const lines = [`OSINT check (${r.kind}): ${r.target}`, `Verdict: ${r.verdict.headline}`, '', ...r.signals.map((s) => `- [${s.level}] ${s.text}`)];
  for (const s of r.sections) {
    lines.push('', `${s.title}:`);
    for (const row of s.rows) lines.push(`  ${row.label}: ${row.value}`);
  }
  lines.push('', 'Sources:', ...r.sources.map((s) => `  ${s.label}: ${s.href}`));
  return lines.join('\n');
}

// Use policy: agreed once per device.
const AGREED = 'authentic.osintAgreed';
export const agreedToPolicy = () => { try { return localStorage.getItem(AGREED) === '1'; } catch { return false; } };
export const agreeToPolicy = () => { try { localStorage.setItem(AGREED, '1'); } catch { /* ignore */ } };

// Recent lookups, on this device only.
const RECENT = 'authentic.osintRecent';
export function recentLookups(): { kind: OsintKind; target: string }[] {
  try { return JSON.parse(localStorage.getItem(RECENT) ?? '[]'); } catch { return []; }
}
export function rememberLookup(kind: OsintKind, target: string) {
  const list = [{ kind, target }, ...recentLookups().filter((x) => !(x.kind === kind && x.target === target))].slice(0, 8);
  try { localStorage.setItem(RECENT, JSON.stringify(list)); } catch { /* ignore */ }
}
export function clearLookups() { try { localStorage.removeItem(RECENT); } catch { /* ignore */ } }
