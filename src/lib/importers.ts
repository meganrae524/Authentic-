// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Reads the official data exports from ChatGPT, Claude, Gemini (Google Takeout) and Wispr Flow, on the
// device. Nothing is sent anywhere and no AI is used: it only reshapes the files into Authentic chats
// and memories. Pure functions (no React / network), so they are easy to test.
import { unzipSync, strFromU8 } from 'fflate';

export type Source = 'chatgpt' | 'claude' | 'gemini' | 'wispr' | 'instagram' | 'text';
export type ImportedMessage = { role: 'user' | 'assistant'; content: string; at?: string };
export type ImportedChat = { key: string; title: string; at: string; messages: ImportedMessage[]; source: Source };
export type ImportedMemory = { key: string; content: string; category: string; source: Source };
export type ParseResult = { chats: ImportedChat[]; memories: ImportedMemory[]; notes: string[] };

export const SOURCE_NAMES: Record<Source, string> = { chatgpt: 'ChatGPT', claude: 'Claude', gemini: 'Gemini', wispr: 'Wispr Flow', instagram: 'Instagram', text: 'Pasted' };

const MAX_MSG = 20000; // characters kept per message
const MAX_ZIP_ENTRY = 200 * 1024 * 1024;
const iso = (v: unknown): string => {
  if (typeof v === 'number' && isFinite(v)) return new Date(v < 1e11 ? v * 1000 : v).toISOString();
  if (typeof v === 'string' && v) { const d = new Date(v); if (!isNaN(d.getTime())) return d.toISOString(); }
  return new Date(0).toISOString();
};
const clip = (s: string) => (s.length > MAX_MSG ? s.slice(0, MAX_MSG) + '\n…(trimmed)' : s);
const title = (t: unknown, first: string) => (String(t ?? '').trim() || first.replace(/\s+/g, ' ').slice(0, 60) || 'Imported chat').slice(0, 80);
const empty = (): ParseResult => ({ chats: [], memories: [], notes: [] });

// ---------- ChatGPT: conversations.json ----------
type GptNode = { parent?: string | null; message?: { author?: { role?: string }; content?: { parts?: unknown[]; text?: string }; create_time?: number; metadata?: { is_visually_hidden_from_conversation?: boolean } } | null };
export function parseChatGPT(json: unknown): ImportedChat[] {
  if (!Array.isArray(json)) return [];
  const out: ImportedChat[] = [];
  for (const c of json as Record<string, unknown>[]) {
    const mapping = (c.mapping ?? {}) as Record<string, GptNode>;
    // Walk back from the last message so only the branch the person actually saw is kept.
    const path: GptNode[] = [];
    let id = (c.current_node as string | undefined) ?? Object.keys(mapping).pop();
    const seen = new Set<string>();
    while (id && mapping[id] && !seen.has(id)) { seen.add(id); path.push(mapping[id]); id = mapping[id].parent ?? undefined; }
    const messages: ImportedMessage[] = [];
    for (const n of path.reverse()) {
      const m = n.message;
      const role = m?.author?.role;
      if (!m || (role !== 'user' && role !== 'assistant') || m.metadata?.is_visually_hidden_from_conversation) continue;
      const parts = m.content?.parts ?? (m.content?.text ? [m.content.text] : []);
      const text = parts.map((p) => (typeof p === 'string' ? p : '')).join('\n').trim();
      if (text) messages.push({ role, content: clip(text), at: m.create_time ? iso(m.create_time) : undefined });
    }
    if (messages.length) out.push({ key: `chatgpt:${c.id ?? c.conversation_id ?? out.length}`, title: title(c.title, messages[0].content), at: iso(c.create_time), messages, source: 'chatgpt' });
  }
  return out;
}

// ---------- Claude: conversations.json (+ memories.json) ----------
export function parseClaude(json: unknown): ImportedChat[] {
  if (!Array.isArray(json)) return [];
  const out: ImportedChat[] = [];
  for (const c of json as Record<string, unknown>[]) {
    const list = (c.chat_messages ?? []) as Record<string, unknown>[];
    const messages: ImportedMessage[] = [];
    for (const m of list) {
      const role = m.sender === 'human' ? 'user' : m.sender === 'assistant' ? 'assistant' : null;
      if (!role) continue;
      const blocks = Array.isArray(m.content) ? (m.content as Record<string, unknown>[]).filter((b) => b.type === 'text').map((b) => String(b.text ?? '')).join('\n') : '';
      const text = (blocks || String(m.text ?? '')).trim();
      if (text) messages.push({ role, content: clip(text), at: m.created_at ? iso(m.created_at) : undefined });
    }
    if (messages.length) out.push({ key: `claude:${c.uuid ?? out.length}`, title: title(c.name, messages[0].content), at: iso(c.created_at), messages, source: 'claude' });
  }
  return out;
}

/** Splits free text into one memory per line or bullet. */
export function memoriesFromText(text: string, source: Source, category = 'personal'): ImportedMemory[] {
  const seen = new Set<string>();
  const out: ImportedMemory[] = [];
  for (let line of text.split(/\r?\n/)) {
    line = line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').replace(/^#+\s*/, '').trim();
    if (line.length < 8 || line.length > 600 || /^[\w ]{1,40}:$/.test(line)) continue;
    const k = line.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ key: `${source}:m:${k.slice(0, 80)}`, content: line, category, source });
  }
  return out;
}

export function parseClaudeMemories(json: unknown): ImportedMemory[] {
  const strings: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === 'string') strings.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v as object).forEach(walk);
  };
  walk(json);
  return memoriesFromText(strings.filter((s) => s.length > 20).join('\n'), 'claude');
}

// ---------- Gemini: Google Takeout "My Activity" (JSON, or HTML as a fallback) ----------
const stripHtml = (h: string) => h.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|div|h\d)>/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

export function parseGemini(json: unknown): ImportedChat[] {
  if (!Array.isArray(json)) return [];
  const byDay = new Map<string, ImportedMessage[]>();
  // Takeout lists newest first; sort oldest first.
  const items = (json as Record<string, unknown>[]).filter((a) => typeof a.title === 'string').sort((a, b) => iso(a.time).localeCompare(iso(b.time)));
  for (const a of items) {
    const prompt = String(a.title).replace(/^(Prompted|Asked|Said)\s+/i, '').trim();
    if (!prompt || /^(Used|Gave feedback|Visited|Searched)\b/.test(String(a.title))) continue;
    const reply = ((a.safeHtmlItem ?? []) as Record<string, unknown>[]).map((h) => stripHtml(String(h.html ?? ''))).filter(Boolean).join('\n\n');
    const day = iso(a.time).slice(0, 10);
    const list = byDay.get(day) ?? [];
    list.push({ role: 'user', content: clip(prompt), at: iso(a.time) });
    if (reply) list.push({ role: 'assistant', content: clip(reply), at: iso(a.time) });
    byDay.set(day, list);
  }
  return [...byDay.entries()].map(([day, messages]) => ({
    key: `gemini:${day}`, title: title('', `Gemini: ${messages[0].content}`).replace(/^Gemini: /, 'Gemini · ' + day + ': '), at: `${day}T12:00:00.000Z`, messages, source: 'gemini' as const,
  }));
}

export function parseGeminiHtml(html: string): ImportedChat[] {
  const cells = html.split(/<div class="content-cell[^"]*mdl-typography--body-1">/).slice(1);
  const items = cells.map((c) => {
    const t = stripHtml(c.split('</div>')[0].replace(/<br>.*$/s, ''));
    const body = stripHtml(c.split('</div>')[0]);
    const dm = body.match(/([A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2}:\d{2}\s?[AP]M)/);
    const rest = body.replace(dm?.[0] ?? '', '').trim();
    const lines = rest.split('\n').map((l) => l.trim()).filter(Boolean);
    return { title: lines[0] ?? t, time: dm ? new Date(dm[1].replace(/\s/g, ' ')).toISOString() : undefined, safeHtmlItem: lines.length > 1 ? [{ html: lines.slice(1).join('<br>') }] : [] };
  });
  return parseGemini(items.filter((i) => i.title));
}

// ---------- Wispr Flow: notes / dictation history (text, markdown, CSV or JSON) ----------
export function parseWispr(name: string, text: string): ImportedChat[] {
  const notes: { at: string; text: string }[] = [];
  const t = text.trim();
  if (/\.json$/i.test(name) || /^[[{]/.test(t)) {
    try {
      const j = JSON.parse(t);
      const arr = Array.isArray(j) ? j : (j.items ?? j.notes ?? j.history ?? j.transcripts ?? [j]);
      for (const n of arr as Record<string, unknown>[]) {
        const body = typeof n === 'string' ? n : String(n.text ?? n.formattedText ?? n.transcript ?? n.content ?? n.notes ?? '');
        if (body.trim()) notes.push({ at: iso(n.timestamp ?? n.created_at ?? n.createdAt ?? n.time), text: body.trim() });
      }
    } catch { /* fall through to plain text */ }
  } else if (/\.csv$/i.test(name)) {
    const rows = parseCsv(t);
    const head = rows.shift()?.map((h) => h.toLowerCase()) ?? [];
    const ti = head.findIndex((h) => /text|transcript|content|note/.test(h));
    const di = head.findIndex((h) => /time|date|created/.test(h));
    for (const r of rows) if (ti >= 0 && r[ti]?.trim()) notes.push({ at: iso(di >= 0 ? r[di] : ''), text: r[ti].trim() });
  }
  if (!notes.length && t) for (const p of t.split(/\n{2,}/)) if (p.trim().length > 3) notes.push({ at: iso(''), text: p.trim() });
  const byDay = new Map<string, ImportedMessage[]>();
  for (const n of notes) { const d = n.at.slice(0, 10); (byDay.get(d) ?? byDay.set(d, []).get(d)!).push({ role: 'user', content: clip(n.text), at: n.at }); }
  return [...byDay.entries()].map(([d, messages]) => ({
    key: `wispr:${d}:${messages.length}`, title: d.startsWith('1970') ? 'Wispr Flow notes' : `Wispr Flow notes · ${d}`, at: d.startsWith('1970') ? iso('') : `${d}T12:00:00.000Z`, messages, source: 'wispr' as const,
  }));
}

function parseCsv(s: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cur = ''; let q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

// ---------- Instagram data export (JSON): your bio and your own post captions become memories ----------
// Direct messages are NOT read: they hold other people's private words.
const fixIg = (t: string) => { try { return decodeURIComponent(escape(t)); } catch { return t; } }; // Instagram stores UTF-8 as latin-1
export function parseInstagram(name: string, json: unknown): ImportedMemory[] {
  const out: ImportedMemory[] = [];
  const mem = (content: string, k: string) => { const c = fixIg(content).trim(); if (c) out.push({ key: `instagram:${k}:${c.slice(0, 60)}`, content: c.slice(0, 600), category: 'personal', source: 'instagram' }); };
  const lower = name.toLowerCase();
  if (/personal_information\.json$/.test(lower)) {
    // deno-lint-ignore no-explicit-any
    const v = ((json as any)?.profile_user ?? [])[0]?.string_map_data ?? {};
    const get = (k: string) => String(v[k]?.value ?? '');
    if (get('Bio')) mem(`Their Instagram bio: ${get('Bio')}`, 'bio');
    if (get('Name')) mem(`Their Instagram name is ${get('Name')}.`, 'name');
  } else if (/(^|\/)posts_\d+\.json$/.test(lower) && Array.isArray(json)) {
    // deno-lint-ignore no-explicit-any
    const caps = (json as any[]).map((p) => String(p?.title ?? p?.media?.[0]?.title ?? '')).filter((t) => t.trim().length > 15).slice(0, 25);
    if (caps.length) mem(`How they write on Instagram (their own post captions, for their voice): ${caps.map((c) => `"${fixIg(c).slice(0, 140)}"`).join(' | ')}`, 'captions');
  }
  return out;
}

// ---------- Any file or zip → what it contains ----------
export function parseFile(name: string, bytes: Uint8Array): ParseResult {
  const res = empty();
  const lower = name.toLowerCase();
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (isZip) {
    let files: Record<string, Uint8Array>;
    try {
      files = unzipSync(bytes, { filter: (f) => f.originalSize < MAX_ZIP_ENTRY && /(^|\/)(conversations\.json|memories\.json|my ?activity[^/]*\.(json|html)|personal_information\.json|posts_\d+\.json|[^/]*gemini[^/]*\.(json|html))$/i.test(f.name) });
    } catch { res.notes.push("That zip couldn't be opened. Is it the whole export file?"); return res; }
    const names = Object.keys(files);
    if (!names.length) res.notes.push("I didn't find chats in that zip. For Google Takeout, include \"My Activity\" → Gemini Apps.");
    for (const n of names) merge(res, parseFile(n, files[n]));
    return res;
  }
  const text = strFromU8(bytes);
  if (/\.html?$/i.test(lower)) { merge(res, { ...empty(), chats: parseGeminiHtml(text) }); return res; }
  if (/\.json$/i.test(lower)) {
    let j: unknown;
    try { j = JSON.parse(text); } catch { res.notes.push(`${name} isn't valid JSON.`); return res; }
    if (/memories/.test(lower) || /conversations_memory|project_memories/.test(text.slice(0, 2000))) { res.memories.push(...parseClaudeMemories(j)); return res; }
    if (/personal_information\.json$|(^|\/)posts_\d+\.json$/.test(lower)) { res.memories.push(...parseInstagram(name, j)); return res; }
    const first = Array.isArray(j) ? (j[0] as Record<string, unknown> | undefined) : undefined;
    if (first && 'mapping' in first) res.chats.push(...parseChatGPT(j));
    else if (first && 'chat_messages' in first) res.chats.push(...parseClaude(j));
    else if (first && ('header' in first || 'products' in first || ('title' in first && 'time' in first))) res.chats.push(...parseGemini(j));
    else res.chats.push(...parseWispr(name, text));
    return res;
  }
  res.chats.push(...parseWispr(name, text));
  return res;
}

function merge(a: ParseResult, b: ParseResult) { a.chats.push(...b.chats); a.memories.push(...b.memories); a.notes.push(...b.notes); }
export const mergeResults = merge;
export const emptyResult = empty;
