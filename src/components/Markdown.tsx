// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Answers, beautifully: turns the AI's markdown into calm, readable typography.
// Paragraphs, editorial headings, accent bullets and numbers, quotes, tables as cards,
// code in rounded panels. Nothing raw (no **, |, ---, ``` ever shows).
import { useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { SANS } from '@/lib/type';
import { ContactText } from './Contactable';

const SERIF = Platform.select({
  web: 'PlayfairDisplay_700Bold, "Playfair Display", Didot, Georgia, serif',
  default: 'PlayfairDisplay_700Bold',
});
// Authentic's own voice: a warm, literary serif for its answers (yours stay in the clean sans).
export const READING_SERIF = Platform.select({
  web: 'Lora_400Regular, Lora, Georgia, "Times New Roman", serif',
  default: 'Lora_400Regular',
});
const MONO = Platform.select({ ios: 'Menlo', web: 'ui-monospace, SFMono-Regular, Menlo, monospace', default: 'monospace' });

// Drag-to-select on the web. On iPhone/iPad, press and hold the answer for Copy / Select text
// (the system's per-paragraph text menu would block that menu).
const SELECTABLE = Platform.OS === 'web';

const BODY = 16.5;
const LINE = 26;

// ---------- Inline: ***bold italic***, **bold**, *italic*, `code`, [links](url), bare links, ~~strike~~ ----------
const INLINE = /(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|https?:\/\/[^\s)]+|(?<![\w*])\*[^*\s][^*]*\*(?!\w)|(?<![\w_])_[^_\s][^_]*_(?![\w_]))/g;

function Inline({ text, color, size = BODY }: { text: string; color: string; size?: number }) {
  const { theme } = useTheme();
  const parts = text.split(INLINE).filter((p) => p !== undefined && p !== '');
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('***') && p.endsWith('***') && p.length > 6)
          return <Text key={i} style={{ fontWeight: '700', fontStyle: 'italic', color: theme.text }}>{p.slice(3, -3)}</Text>;
        if ((p.startsWith('**') && p.endsWith('**')) || (p.startsWith('__') && p.endsWith('__'))) {
          // Bold is for a few key words. A whole bolded sentence reads heavy, so it gets a softer emphasis.
          const inner = p.slice(2, -2);
          return <Text key={i} style={{ fontWeight: inner.length > 60 ? '500' : '700', color: theme.text }}>{inner}</Text>;
        }
        if (p.startsWith('~~') && p.endsWith('~~')) return <Text key={i} style={{ textDecorationLine: 'line-through' }}>{p.slice(2, -2)}</Text>;
        if (p.startsWith('`') && p.endsWith('`') && p.length > 2)
          return (
            <Text key={i} style={{ fontFamily: MONO, fontSize: size - 2, color: theme.text, backgroundColor: theme.raised }}>
              {` ${p.slice(1, -1)} `}
            </Text>
          );
        const link = p.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
        if (link || /^https?:\/\//.test(p)) {
          const url = link ? link[2] : p;
          const label = link ? link[1] : p.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
          return (
            <Text key={i} style={{ color: theme.accent, fontWeight: '500' }} onPress={() => Linking.openURL(url)}>
              {label}
            </Text>
          );
        }
        if ((p.startsWith('*') && p.endsWith('*') && p.length > 2) || (p.startsWith('_') && p.endsWith('_') && p.length > 2))
          return <Text key={i} style={{ fontStyle: 'italic' }}>{p.slice(1, -1)}</Text>;
        return <ContactText key={i} text={p} color={color} />;
      })}
    </>
  );
}

// ---------- Blocks ----------
type Block =
  | { k: 'p'; lines: string[] }
  | { k: 'h'; level: number; text: string }
  | { k: 'label'; text: string }
  | { k: 'li'; ordered: boolean; n: string; depth: number; text: string }
  | { k: 'quote'; lines: string[] }
  | { k: 'code'; text: string }
  | { k: 'table'; head: string[]; rows: string[][] }
  | { k: 'img'; alt: string; url: string }
  | { k: 'hr' };

const cells = (row: string) => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const isTableSep = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);

function clean(t: string) {
  return t
    .replace(/[‐‑‒]/g, '-') // odd hyphens some models use
    .replace(/[  ]/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n');
}

function parse(src: string): Block[] {
  const lines = clean(src).split('\n');
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trimEnd();
    if (!line.trim()) { i++; continue; }

    // Image: ![alt](https://…)
    const im = line.match(/^\s*!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)\s*$/);
    if (im) { out.push({ k: 'img', alt: im[1], url: im[2] }); i++; continue; }

    // Code fence
    if (/^\s*```/.test(line)) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) body.push(lines[i++]);
      i++;
      out.push({ k: 'code', text: body.join('\n') });
      continue;
    }
    // Table (header row + separator row)
    if (line.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]));
      out.push({ k: 'table', head, rows });
      continue;
    }
    // Divider
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { out.push({ k: 'hr' }); i++; continue; }
    // Heading
    const h = line.match(/^\s*(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (h) { out.push({ k: 'h', level: h[1].length, text: h[2].replace(/^\*\*(.*)\*\*$/, '$1') }); i++; continue; }
    // A line that is only bold ("**Quick take:**") reads as a small heading
    const bold = line.match(/^\s*\*\*([^*]{1,80})\*\*\s*:?\s*$/);
    if (bold) { out.push({ k: 'label', text: bold[1].replace(/:$/, '') }); i++; continue; }
    // Quote
    if (/^\s*>/.test(line)) {
      const q: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''));
      out.push({ k: 'quote', lines: q });
      continue;
    }
    // List item
    const li = line.match(/^(\s*)([-*•+]|\d+[.)])\s+(.*)$/);
    if (li) {
      const ordered = /\d/.test(li[2]);
      out.push({ k: 'li', ordered, n: ordered ? li[2].replace(/[.)]/, '') : '', depth: Math.min(3, Math.floor(li[1].replace(/\t/g, '  ').length / 2)), text: li[3] });
      i++;
      continue;
    }
    // Paragraph: keep going until a blank line or a new block starts
    const para: string[] = [line.trim()];
    i++;
    while (i < lines.length) {
      const nx = lines[i].trimEnd();
      if (!nx.trim() || /^\s*(```|#{1,6}\s|>|([-*•+]|\d+[.)])\s)/.test(nx) || (nx.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1]))) break;
      para.push(nx.trim());
      i++;
    }
    out.push({ k: 'p', lines: para });
  }
  return out;
}

export function Markdown({ text, serif = false }: { text: string; serif?: boolean }) {
  const { theme } = useTheme();
  const blocks = parse(text);
  const body = serif
    ? ({ color: theme.text, fontSize: BODY + 0.5, lineHeight: LINE + 2, fontFamily: READING_SERIF } as const)
    : ({ color: theme.soft, fontSize: BODY, lineHeight: LINE, fontFamily: SANS } as const);

  return (
    <View style={{ gap: 12 }}>
      {blocks.map((b, i) => {
        const first = i === 0;
        switch (b.k) {
          case 'h':
            return b.level <= 2 ? (
              <Text key={i} selectable={SELECTABLE} style={{ color: theme.text, fontFamily: SERIF, fontSize: b.level === 1 ? 23 : 20, lineHeight: b.level === 1 ? 30 : 27, marginTop: first ? 0 : 10 }}>
                {b.text.replace(/\*\*/g, '')}
              </Text>
            ) : (
              <Text key={i} selectable={SELECTABLE} style={{ color: theme.accent, fontFamily: SANS, fontSize: 12.5, fontWeight: '700', letterSpacing: 1.4, textTransform: 'uppercase', marginTop: first ? 0 : 10 }}>
                {b.text.replace(/\*\*/g, '')}
              </Text>
            );
          case 'label':
            return (
              <Text key={i} selectable={SELECTABLE} style={{ color: theme.text, fontFamily: SANS, fontSize: 17, fontWeight: '700', marginTop: first ? 0 : 6 }}>
                {b.text}
              </Text>
            );
          case 'p':
            return (
              <Text key={i} selectable={SELECTABLE} style={body}>
                {b.lines.map((l, j) => (
                  <Text key={j}>
                    {j ? '\n' : ''}
                    <Inline text={l} color={theme.soft} />
                  </Text>
                ))}
              </Text>
            );
          case 'li': {
            const prev = blocks[i - 1];
            const tight = prev?.k === 'li';
            return (
              <View key={i} style={{ flexDirection: 'row', gap: 12, paddingLeft: 2 + b.depth * 20, marginTop: tight ? -4 : 0 }}>
                {b.ordered ? (
                  <Text style={{ color: theme.accent, fontFamily: SANS, fontSize: 15, fontWeight: '700', lineHeight: LINE, minWidth: 18, textAlign: 'right' }}>{b.n}</Text>
                ) : (
                  <View style={{ width: 18, height: LINE, alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ width: b.depth ? 5 : 6, height: b.depth ? 5 : 6, borderRadius: 3, backgroundColor: b.depth ? theme.muted : theme.accent }} />
                  </View>
                )}
                <Text selectable={SELECTABLE} style={[body, { flex: 1 }]}>
                  <Inline text={b.text} color={theme.soft} />
                </Text>
              </View>
            );
          }
          case 'quote':
            return (
              <View key={i} style={{ borderLeftWidth: 3, borderLeftColor: theme.accent, paddingLeft: 14, paddingVertical: 2 }}>
                <Text selectable={SELECTABLE} style={[body, { fontStyle: 'italic', color: theme.text }]}>
                  {b.lines.map((l, j) => (
                    <Text key={j}>{j ? '\n' : ''}<Inline text={l} color={theme.text} /></Text>
                  ))}
                </Text>
              </View>
            );
          case 'code':
            return (
              <View key={i} style={{ backgroundColor: theme.raised, borderRadius: 14, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 14 }}>
                  <Text selectable={SELECTABLE} style={{ color: theme.text, fontFamily: MONO, fontSize: 13.5, lineHeight: 20 }}>{b.text}</Text>
                </ScrollView>
              </View>
            );
          case 'table':
            return <Table key={i} head={b.head} rows={b.rows} />;
          case 'img':
            return <GeneratedImage key={i} alt={b.alt} url={b.url} />;
          case 'hr':
            return <View key={i} style={{ height: 1, backgroundColor: theme.border, marginVertical: 6 }} />;
        }
      })}
    </View>
  );
}

// A real picture (generated or linked), with a calm loading state and a friendly retry.
function GeneratedImage({ alt, url }: { alt: string; url: string }) {
  const { theme } = useTheme();
  const [tries, setTries] = useState(0);
  const [state, setState] = useState<'loading' | 'ok' | 'failed'>('loading');
  const [big, setBig] = useState(false);
  const src = tries ? `${url}${url.includes('?') ? '&' : '?'}retry=${tries}` : url;
  return (
    <View style={{ gap: 8 }}>
      <Pressable onPress={() => state === 'ok' && setBig(true)} accessibilityRole="imagebutton" accessibilityLabel={alt || 'Image'}
        style={{ width: '100%', maxWidth: 420, aspectRatio: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: theme.raised, borderWidth: 1, borderColor: theme.border, alignItems: 'center', justifyContent: 'center' }}>
        {state !== 'failed' ? (
          <Image source={{ uri: src }} accessibilityLabel={alt} resizeMode="cover" style={{ width: '100%', height: '100%', position: 'absolute' }}
            onLoad={() => setState('ok')} onError={() => setState('failed')} />
        ) : null}
        {state === 'loading' ? (
          <View style={{ alignItems: 'center', gap: 10 }}>
            <ActivityIndicator color={theme.accent} />
            <Text style={{ color: theme.soft, fontSize: 14, fontFamily: SANS }}>Painting your image…</Text>
          </View>
        ) : null}
        {state === 'failed' ? (
          <View style={{ alignItems: 'center', gap: 10, padding: 20 }}>
            <Text style={{ color: theme.soft, fontSize: 14, lineHeight: 20, textAlign: 'center', fontFamily: SANS }}>
              The image didn&apos;t come through. The free engine is sometimes busy.
            </Text>
            <Pressable onPress={() => { setState('loading'); setTries((n) => n + 1); }} accessibilityRole="button"
              style={{ backgroundColor: theme.accent, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 9 }}>
              <Text style={{ color: theme.onAccent, fontWeight: '700', fontFamily: SANS }}>Try again</Text>
            </Pressable>
          </View>
        ) : null}
      </Pressable>
      {/* Opens the picture inside the app, never out to another page. */}
      <Modal visible={big} transparent animationType="fade" onRequestClose={() => setBig(false)}>
        <Pressable onPress={() => setBig(false)} accessibilityRole="button" accessibilityLabel="Close picture"
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
          <Image source={{ uri: src }} accessibilityLabel={alt} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
        </Pressable>
      </Modal>
    </View>
  );
}

// Tables become cards: the first column is the title, the rest are labeled lines.
// Reads cleanly on a phone instead of a squeezed grid.
function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  const { theme } = useTheme();
  if (!rows.length) return null;
  return (
    <View style={{ gap: 10 }}>
      {rows.map((r, i) => (
        <View key={i} style={{ backgroundColor: theme.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.border, paddingVertical: 12, paddingHorizontal: 14, gap: 6 }}>
          <Text selectable={SELECTABLE} style={{ color: theme.text, fontFamily: SANS, fontSize: 16, fontWeight: '700', lineHeight: 22 }}>
            <Inline text={r[0] ?? ''} color={theme.text} size={16} />
          </Text>
          {r.slice(1).map((c, j) => (c ? (
            <Text key={j} selectable={SELECTABLE} style={{ color: theme.soft, fontFamily: SANS, fontSize: 15, lineHeight: 22 }}>
              {head[j + 1] ? <Text style={{ color: theme.muted, fontWeight: '600' }}>{head[j + 1].replace(/\*\*/g, '')}  </Text> : null}
              <Inline text={c} color={theme.soft} size={15} />
            </Text>
          ) : null))}
        </View>
      ))}
    </View>
  );
}
