// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Export my data: chats, memories and the build list as readable Markdown plus one JSON file, bundled in a zip.
// Everything is built on this device from your own rows. No AI, nothing goes to a third party.
import { Platform, Share } from 'react-native';
import { copyText } from './copy';
import { DEMO, supabase } from './supabase';
import { listMemories, type MemoryRow } from './memories';
import { listBuilds, type BuildRow } from './buildList';
import type { SavedMessage } from './chats';

export type ExportChat = { id: string; title: string; created_at: string; updated_at: string; messages: (SavedMessage & { created_at: string })[] };
export type ExportOptions = { chats: 'all' | 'none' | string; memories: boolean; buildList: boolean };
export type ExportBundle = { exported_at: string; chats: ExportChat[]; memories: MemoryRow[]; build_list: BuildRow[] };

const PAGE = 1000;

async function pageAll<T>(table: string, cols: string, order: string, filter?: (q: any) => any): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 100000; from += PAGE) {
    let q = supabase.from(table).select(cols).order(order, { ascending: true }).range(from, from + PAGE - 1);
    if (filter) q = filter(q);
    const { data, error } = await q;
    if (error) throw new Error("Couldn't read your data. Check your connection and try again.");
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

export async function gatherExport(opts: ExportOptions): Promise<ExportBundle> {
  const bundle: ExportBundle = { exported_at: new Date().toISOString(), chats: [], memories: [], build_list: [] };
  if (DEMO) return bundle;
  if (opts.chats !== 'none') {
    const one = opts.chats !== 'all' ? opts.chats : null;
    const convs = await pageAll<{ id: string; title: string; created_at: string; updated_at: string }>(
      'conversations', 'id, title, created_at, updated_at', 'created_at', one ? (q) => q.eq('id', one) : undefined);
    const msgs = await pageAll<SavedMessage & { conversation_id: string; created_at: string }>(
      'messages', 'id, conversation_id, role, content, attachments, meta, created_at', 'created_at',
      one ? (q) => q.eq('conversation_id', one) : undefined);
    const by = new Map<string, ExportChat['messages']>();
    for (const m of msgs) { const l = by.get(m.conversation_id) ?? []; l.push(m); by.set(m.conversation_id, l); }
    bundle.chats = convs.map((c) => ({ ...c, messages: by.get(c.id) ?? [] }));
  }
  if (opts.memories) bundle.memories = await listMemories();
  if (opts.buildList) bundle.build_list = await listBuilds();
  return bundle;
}

const when = (iso: string) => { const d = new Date(iso); return isNaN(d.getTime()) ? iso : d.toLocaleString(); };
const safe = (s: string) => (s || 'chat').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 50) || 'chat';

export function chatMarkdown(c: ExportChat, who = 'You'): string {
  const lines = [`# ${c.title || 'Chat'}`, '', `Started ${when(c.created_at)} · Last message ${when(c.updated_at)}`, ''];
  for (const m of c.messages) {
    lines.push(`## ${m.role === 'user' ? who : 'Authentic'} · ${when(m.created_at)}`, '', m.content, '');
    const files = (m.attachments ?? []).map((a) => a.name).filter(Boolean);
    if (files.length) lines.push(`_Attached: ${files.join(', ')}_`, '');
  }
  if (!c.messages.length) lines.push('_No messages._');
  return lines.join('\n');
}

export function memoriesMarkdown(rows: MemoryRow[]): string {
  const lines = ['# Memories', ''];
  for (const r of rows) lines.push(`- ${r.content}${r.category ? ` _(${r.category})_` : ''}${r.created_at ? ` · ${when(r.created_at)}` : ''}`);
  return lines.join('\n');
}

export function buildListMarkdown(rows: BuildRow[]): string {
  const lines = ['# Build list', ''];
  for (const r of rows) lines.push(`- **${r.status}** · ${r.request}${r.summary ? `\n  - ${r.summary}` : ''}${r.pr_url ? `\n  - ${r.pr_url}` : ''}`);
  return lines.join('\n');
}

/** Every file in the export, as name → text. */
export function exportFiles(b: ExportBundle): Record<string, string> {
  const f: Record<string, string> = {
    'authentic-export.json': JSON.stringify(b, null, 2),
    'README.txt': `Authentic export, ${when(b.exported_at)}.\nauthentic-export.json has everything. The .md files are the same content, readable.\nThis file holds private data. Only share it with people you trust.\n`,
  };
  const used = new Set<string>();
  b.chats.forEach((c, i) => {
    let n = `chats/${safe(c.title)}`;
    if (used.has(n)) n += `-${i + 1}`;
    used.add(n);
    f[`${n}.md`] = chatMarkdown(c);
  });
  if (b.memories.length) f['memories.md'] = memoriesMarkdown(b.memories);
  if (b.build_list.length) f['build-list.md'] = buildListMarkdown(b.build_list);
  return f;
}

// --- Minimal store-only zip writer (no compression, no dependencies) ---
const CRC = (() => { const t: number[] = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b: Uint8Array) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

export function makeZip(files: Record<string, string>): Uint8Array {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const [name, text] of Object.entries(files)) {
    const nb = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nb.length, true); lh.setUint16(28, 0, true);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nb.length, true);
    ch.setUint32(42, offset, true);
    parts.push(new Uint8Array(lh.buffer), nb, data);
    central.push(new Uint8Array(ch.buffer), nb);
    offset += 30 + nb.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  const count = Object.keys(files).length;
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, count, true); end.setUint16(10, count, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(offset + cdSize + 22);
  let p = 0;
  for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}

function toBase64(b: Uint8Array) {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Build the export and hand it to the person: a download on the web, the share sheet on iPhone/iPad. */
export async function runExport(opts: ExportOptions, title?: string): Promise<string> {
  const bundle = await gatherExport(opts);
  const files = exportFiles(bundle);
  const stamp = new Date().toISOString().slice(0, 10);
  const name = `authentic-${title ? safe(title) : 'export'}-${stamp}.zip`;
  const zip = makeZip(files);
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: 'application/zip' }));
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return `Saved ${name}`;
  }
  if (Platform.OS === 'ios') {
    const FS = await import('expo-file-system/legacy');
    const uri = `${FS.cacheDirectory}${name}`;
    await FS.writeAsStringAsync(uri, toBase64(zip), { encoding: FS.EncodingType.Base64 });
    await Share.share({ url: uri });
    return 'Ready to save or share';
  }
  // Android's built-in share can't send files without a native module, so it shares the readable text.
  const text = [...bundle.chats.map((c) => chatMarkdown(c)), bundle.memories.length ? memoriesMarkdown(bundle.memories) : '',
    bundle.build_list.length ? buildListMarkdown(bundle.build_list) : ''].filter(Boolean).join('\n\n---\n\n');
  await Share.share({ message: text || 'Nothing to export.', title: name });
  return 'Ready to save or share';
}

/** Copy the same export as one block of readable text, ready to paste anywhere. */
export async function runCopy(opts: ExportOptions): Promise<string> {
  const bundle = await gatherExport(opts);
  const text = [...bundle.chats.map((c) => chatMarkdown(c)), bundle.memories.length ? memoriesMarkdown(bundle.memories) : '',
    bundle.build_list.length ? buildListMarkdown(bundle.build_list) : ''].filter(Boolean).join('\n\n---\n\n');
  if (!text) return 'Nothing to copy.';
  return (await copyText(text)) ? 'Copied. Paste it anywhere.' : "Couldn't copy. Try Export instead.";
}
