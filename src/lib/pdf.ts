// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Makes a real PDF from Markdown-style text, entirely on this device with no dependencies and no native code,
// so it works on the web, Android and iPhone (including over-the-air updates). Handles headings, paragraphs,
// **bold**, bullets, numbered lists, tables, rules and page breaks. Fonts are the built-in Helvetica pair.

// Helvetica / Helvetica-Bold advance widths for ASCII 32..126 (units per 1000).
const W_REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const W_BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];

// Unicode characters that Helvetica's WinAnsi encoding can show, as their byte.
const WIN: Record<string, number> = { '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '…': 0x85, '€': 0x80, '™': 0x99 };

function clean(s: string): string {
  let out = '';
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c === 9) out += '    ';
    else if (c >= 32 && c <= 126) out += ch;
    else if (WIN[ch] != null) out += ch;
    else if (c >= 0xa0 && c <= 0xff) out += ch;
    else if (c === 0xa0) out += ' ';
    else out += '';
  }
  return out;
}

const charW = (ch: string, bold: boolean): number => {
  const c = ch.charCodeAt(0);
  if (c >= 32 && c <= 126) return (bold ? W_BOLD : W_REG)[c - 32];
  return bold ? 611 : 556;
};
const strW = (s: string, bold: boolean, size: number) => { let w = 0; for (const ch of s) w += charW(ch, bold); return (w * size) / 1000; };

function bytes(s: string): number[] {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    if (WIN[ch] != null) out.push(WIN[ch]);
    else if (c <= 255) out.push(c);
  }
  return out;
}
const esc = (s: string) => bytes(s).map((b) => (b === 0x28 || b === 0x29 || b === 0x5c ? '\\' + String.fromCharCode(b) : b < 32 || b > 126 ? '\\' + b.toString(8).padStart(3, '0') : String.fromCharCode(b))).join('');

type Word = { t: string; bold: boolean };
type Style = { size: number; bold: boolean; color: string; lead: number; before: number; after: number };

const PAGE_W = 612, PAGE_H = 792, M = 56;
const CONTENT_W = PAGE_W - M * 2;
const BODY: Style = { size: 10.5, bold: false, color: '0.15 0.15 0.17', lead: 15, before: 0, after: 6 };
const H1: Style = { size: 22, bold: true, color: '0.08 0.08 0.1', lead: 28, before: 4, after: 10 };
const H2: Style = { size: 15, bold: true, color: '0.08 0.08 0.1', lead: 20, before: 12, after: 6 };
const H3: Style = { size: 12, bold: true, color: '0.25 0.25 0.3', lead: 17, before: 8, after: 4 };

/** Split a line into words, honoring **bold** and stripping other light Markdown. */
function words(line: string, baseBold: boolean): Word[] {
  const text = clean(line).replace(/`([^`]*)`/g, '$1').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)').replace(/(^|\W)_([^_]+)_(?=\W|$)/g, '$1$2');
  const out: Word[] = [];
  text.split(/(\*\*[^*]+\*\*)/).forEach((seg) => {
    const b = /^\*\*[^*]+\*\*$/.test(seg);
    const t = b ? seg.slice(2, -2) : seg.replace(/\*\*/g, '').replace(/\*([^*]+)\*/g, '$1');
    t.split(/\s+/).filter(Boolean).forEach((w) => out.push({ t: w, bold: baseBold || b }));
  });
  return out;
}

function wrap(ws: Word[], size: number, width: number): Word[][] {
  const lines: Word[][] = [];
  let cur: Word[] = [], w = 0;
  const space = (size * 278) / 1000;
  for (const wd of ws) {
    let parts = [wd.t];
    // A single word longer than the line is broken up.
    if (strW(wd.t, wd.bold, size) > width) { parts = []; let p = ''; for (const ch of wd.t) { if (strW(p + ch, wd.bold, size) > width) { parts.push(p); p = ''; } p += ch; } if (p) parts.push(p); }
    for (const part of parts) {
      const pw = strW(part, wd.bold, size);
      if (cur.length && w + space + pw > width) { lines.push(cur); cur = []; w = 0; }
      w += (cur.length ? space : 0) + pw; cur.push({ t: part, bold: wd.bold });
    }
  }
  if (cur.length) lines.push(cur);
  return lines;
}

export type PdfOptions = { title?: string; footer?: string };

/** Markdown-ish text → PDF bytes. */
export function makePdf(markdown: string, opts: PdfOptions = {}): Uint8Array {
  const pages: string[][] = [[]];
  let y = PAGE_H - M;
  const ops = () => pages[pages.length - 1];
  const newPage = () => { pages.push([]); y = PAGE_H - M; };
  const need = (h: number) => { if (y - h < M + 14) newPage(); };

  const drawLine = (ln: Word[], x: number, size: number, color: string, justify = 0) => {
    ops().push(`BT ${color} rg 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm`);
    let font = '';
    let first = true;
    for (const wd of ln) {
      const f = wd.bold ? '/F2' : '/F1';
      if (f !== font) { ops().push(`${f} ${size} Tf`); font = f; }
      ops().push(`(${first ? '' : ' '}${esc(wd.t)}) Tj`);
      first = false;
    }
    ops().push('ET');
    void justify;
  };

  const para = (text: string, st: Style, indent = 0, bullet = '') => {
    const ws = words(text, st.bold);
    if (!ws.length && !bullet) return;
    const lines = wrap(ws, st.size, CONTENT_W - indent);
    y -= st.before;
    lines.forEach((ln, i) => {
      need(st.lead);
      y -= st.lead * 0.78;
      if (i === 0 && bullet) drawLine([{ t: bullet, bold: false }], M + indent - 14, st.size, st.color);
      drawLine(ln, M + indent, st.size, st.color);
      y -= st.lead * 0.22;
    });
    y -= st.after;
  };

  const rule = () => { need(14); y -= 7; ops().push(`0.8 0.8 0.82 RG 0.6 w ${M} ${y} m ${PAGE_W - M} ${y} l S`); y -= 7; };

  const table = (rows: string[][]) => {
    const cols = Math.max(...rows.map((r) => r.length));
    const cw = CONTENT_W / cols;
    rows.forEach((r, ri) => {
      const cells = Array.from({ length: cols }, (_, i) => wrap(words(r[i] ?? '', ri === 0), 9.5, cw - 10));
      const h = Math.max(...cells.map((c) => c.length), 1) * 13 + 8;
      need(h);
      const top = y;
      if (ri === 0) ops().push(`0.94 0.94 0.96 rg ${M} ${(top - h).toFixed(2)} ${CONTENT_W} ${h} re f`);
      cells.forEach((c, ci) => {
        let cy = top - 6;
        c.forEach((ln) => { cy -= 10.5; const save = y; y = cy; drawLine(ln, M + ci * cw + 5, 9.5, BODY.color); y = save; cy -= 2.5; });
      });
      ops().push(`0.82 0.82 0.85 RG 0.5 w ${M} ${(top - h).toFixed(2)} m ${PAGE_W - M} ${(top - h).toFixed(2)} l S`);
      y = top - h;
    });
    y -= 8;
  };

  const src = markdown.replace(/\r\n?/g, '\n').split('\n');
  let tbl: string[][] = [];
  const flush = () => { if (tbl.length) { table(tbl); tbl = []; } };
  let buf: string[] = [];
  const flushPara = () => { if (buf.length) { para(buf.join(' '), BODY); buf = []; } };

  for (const raw of src) {
    const line = raw.trimEnd();
    const t = line.trim();
    if (/^\|.*\|$/.test(t)) {
      flushPara();
      if (/^\|[\s:|-]+\|$/.test(t)) continue;
      tbl.push(t.slice(1, -1).split('|').map((c) => c.trim()));
      continue;
    }
    flush();
    if (!t) { flushPara(); continue; }
    let m: RegExpMatchArray | null;
    if (/^\\?(pagebreak|---page---)$/i.test(t)) { flushPara(); newPage(); }
    else if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) { flushPara(); rule(); }
    else if ((m = t.match(/^(#{1,6})\s+(.*)$/))) { flushPara(); para(m[2], m[1].length === 1 ? H1 : m[1].length === 2 ? H2 : H3); if (m[1].length === 1) rule(); }
    else if ((m = line.match(/^(\s*)[-*+•]\s+(.*)$/))) { flushPara(); para(m[2], { ...BODY, after: 3 }, 16 + Math.min(m[1].length, 8) * 5, '•'); }
    else if ((m = line.match(/^(\s*)(\d+)[.)]\s+(.*)$/))) { flushPara(); para(m[3], { ...BODY, after: 3 }, 20 + Math.min(m[1].length, 8) * 5, `${m[2]}.`); }
    else if ((m = t.match(/^>\s?(.*)$/))) { flushPara(); para(m[1], { ...BODY, color: '0.4 0.4 0.45' }, 14); }
    else buf.push(t);
  }
  flushPara(); flush();

  // Page footers.
  const footer = clean(opts.footer ?? '');
  const total = pages.length;
  pages.forEach((p, i) => {
    const label = `${footer ? footer + '   ·   ' : ''}Page ${i + 1} of ${total}`;
    const w = strW(label, false, 8);
    p.push(`BT 0.55 0.55 0.6 rg /F1 8 Tf 1 0 0 1 ${(PAGE_W - M - w).toFixed(2)} 30 Tm (${esc(label)}) Tj ET`);
  });

  // Assemble the file: 1 catalog, 2 page tree, 3-4 fonts, then (page, content) pairs.
  const objs: (string | Uint8Array)[] = [];
  const font = (name: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  const kids = pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ');
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  objs.push(font('Helvetica'), font('Helvetica-Bold'));
  pages.forEach((p, i) => {
    const stream = p.join('\n');
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`);
    objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  const info = clean(opts.title ?? '');
  objs.push(`<< /Title (${esc(info)}) /Producer (Authentic) >>`);

  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${objs.length} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  // Everything above is ASCII (non-ASCII text was written as octal escapes), so char codes are the bytes.
  const u8 = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) u8[i] = out.charCodeAt(i) & 0xff;
  return u8;
}
