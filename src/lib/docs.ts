// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Documents: turn any info (typed, pasted, or a chat answer) into a finished document from a template, save your own
// templates, and get a real PDF to share. The writing uses Authentic's normal ask; the PDF is built on-device (pdf.ts).
import { Platform, Share } from 'react-native';
import 'expo-sqlite/localStorage/install';
import { askAuthentic } from './ask';
import { makePdf } from './pdf';

export type Template = { id: string; name: string; icon: string; blurb: string; body: string; custom?: boolean };

export const BUILT_IN: Template[] = [
  { id: 'one-pager', name: 'One-pager', icon: '▤', blurb: 'Summary, key points, next steps', body: '# [Title]\n\n[One-sentence summary]\n\n## Key points\n- [point]\n\n## Details\n[short paragraphs]\n\n## Next steps\n1. [action, owner, date]' },
  { id: 'meeting-notes', name: 'Meeting notes', icon: '✎', blurb: 'Decisions, action items, open questions', body: '# [Meeting title]\n\n**Date:** [date]  **Attendees:** [names]\n\n## Summary\n[2-3 sentences]\n\n## Decisions\n- [decision]\n\n## Action items\n| Owner | Task | Due |\n|---|---|---|\n| [name] | [task] | [date] |\n\n## Open questions\n- [question]' },
  { id: 'invoice', name: 'Invoice / quote', icon: '$', blurb: 'Line items, totals, payment note', body: '# Invoice\n\n**To:** [client]  **Date:** [date]  **Invoice #:** [number]\n\n| Description | Qty | Price | Total |\n|---|---|---|---|\n| [service or item] | [1] | [$] | [$] |\n\n**Total due: [$]**\n\n[Payment terms and thank-you note]' },
  { id: 'guest-guide', name: 'Airbnb guest guide', icon: '⌂', blurb: 'Check-in, wifi, house rules, local tips', body: '# Welcome to [property]\n\n## Check-in & check-out\n[times, door code, parking]\n\n## Wifi & the basics\n[wifi name/password, thermostat, TV, laundry]\n\n## House rules\n- [rule]\n\n## Nearby\n- [restaurant / coffee / things to do]\n\n## Need help?\n[how to reach the host]' },
  { id: 'client-card', name: 'Salon client card', icon: '✂', blurb: 'Formula, service history, aftercare', body: '# Client card: [name]\n\n**Phone:** [phone]  **Last visit:** [date]\n\n## Hair profile\n[texture, history, allergies, goals]\n\n## Formula\n| Date | Service | Formula | Notes |\n|---|---|---|---|\n| [date] | [service] | [formula] | [notes] |\n\n## Aftercare & next appointment\n[home care, rebook interval]' },
  { id: 'deal-sheet', name: 'Dealership deal sheet', icon: '◆', blurb: 'Vehicle, numbers, status, follow-ups', body: '# Deal sheet: [customer / vehicle]\n\n| Item | Detail |\n|---|---|\n| Vehicle | [year make model, VIN] |\n| Price | [$] |\n| Trade-in | [$] |\n| Financing | [terms] |\n\n## Status\n[where the deal stands]\n\n## Follow-ups\n- [task, owner, date]' },
  { id: 'weekly-report', name: 'Weekly report', icon: '▦', blurb: 'Wins, numbers, blockers, plan', body: '# Weekly report: [week of date]\n\n## Wins\n- [win]\n\n## Numbers\n| Metric | This week | Last week |\n|---|---|---|\n| [metric] | [n] | [n] |\n\n## Blockers\n- [blocker]\n\n## Next week\n1. [priority]' },
  { id: 'exec-brief', name: 'Executive brief', icon: '★', blurb: 'Bottom line first, for the boss', body: '# [Topic]: brief\n\n**Bottom line:** [one or two sentences]\n\n## What happened\n[short]\n\n## Options & recommendation\n1. [option, pros, cons]\n\n**Recommended:** [pick and why]\n\n## Decisions needed\n- [decision, by when]' },
];

const KEY = 'authentic.docTemplates';
export function listCustom(): Template[] {
  try { return (JSON.parse(localStorage.getItem(KEY) || '[]') as Template[]).map((t) => ({ ...t, custom: true })); } catch { return []; }
}
const writeCustom = (l: Template[]) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* ignore */ } };
export function saveTemplate(name: string, body: string, blurb = 'Your template'): Template {
  const t: Template = { id: `c${Date.now()}`, name: name.trim() || 'My template', icon: '❖', blurb, body, custom: true };
  writeCustom([t, ...listCustom()]);
  return t;
}
export const deleteTemplate = (id: string) => writeCustom(listCustom().filter((t) => t.id !== id));
export const allTemplates = () => [...listCustom(), ...BUILT_IN];

/** Pull a template out of a document: keep its structure, swap the specifics for [placeholders]. */
export async function templateFromDoc(doc: string): Promise<string> {
  const r = await askAuthentic(
    `Turn this document into a reusable template. Keep the headings, tables and layout exactly, but replace every specific name, date, number and detail with a short [placeholder]. Reply with ONLY the template in Markdown, no commentary.\n\n${doc.slice(0, 9000)}`,
    [], { model: 'smart', effort: 'high' });
  return stripFence(r.answer);
}

const stripFence = (s: string) => s.trim().replace(/^```(?:markdown|md)?\n/i, '').replace(/\n```$/, '').trim();

/** Fill a template (or free-form, when there is none) from the person's info. Returns Markdown. */
export async function fillDoc(info: string, template: Template | null, extra = ''): Promise<string> {
  const how = template
    ? `Use this template. Keep its headings, tables and order. Replace the [placeholders] with the real details from the info. If something isn't in the info, write "TBD" instead of making it up, and drop sections that don't apply.\n\nTEMPLATE:\n${template.body}`
    : 'Organize it into a clean, well-structured document with a clear title, headings, bullets and tables where they help.';
  const r = await askAuthentic(
    `Write a finished, polished document from the info below. ${how}${extra ? `\n\nAlso: ${extra}` : ''}\n\nReply with ONLY the document in Markdown (# title, ## headings, - bullets, | tables |, **bold**). No commentary, no code fences.\n\nINFO:\n${info.slice(0, 12000)}`,
    [], { model: 'smart', effort: 'high' });
  return stripFence(r.answer);
}

export const docTitle = (md: string) => (md.match(/^#\s+(.+)$/m)?.[1] ?? 'Document').replace(/[*_`]/g, '').trim();
const fileSafe = (s: string) => s.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 50) || 'document';

function b64(b: Uint8Array) {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Build the PDF and hand it over: a download on the web, the share sheet (Save to Files, AirDrop, Mail) on iPhone. */
export async function savePdf(md: string): Promise<string> {
  const title = docTitle(md);
  const name = `${fileSafe(title)}.pdf`;
  const pdf = makePdf(md, { title, footer: 'Made with Authentic' });
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([pdf as BlobPart], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return `Saved ${name}`;
  }
  if (Platform.OS === 'ios') {
    const FS = await import('expo-file-system/legacy');
    const uri = `${FS.cacheDirectory}${name}`;
    await FS.writeAsStringAsync(uri, b64(pdf), { encoding: FS.EncodingType.Base64 });
    await Share.share({ url: uri });
    return 'Ready to save or share';
  }
  // Android's built-in share can't send files without a native module, so it shares the text instead.
  await Share.share({ message: md, title: name });
  return 'Shared as text (Android can’t attach a PDF yet)';
}
