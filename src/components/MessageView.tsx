// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// One message. Yours: accent bubble on the right (with any photos/files you attached).
// Authentic's: open text on the left (like Claude), streaming in as it's written,
// with Copy / Select text, a small label and tappable sources underneath.
// Press and hold any message (yours or Authentic's) to copy it or select part of it.
import { FileViewer, type ViewerItem } from '@/components/FileViewer';
import { useEffect, useState } from 'react';
import { Image, Linking, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { knowledgeLabel, type AuthenticReply } from '@/lib/ask';
import { router } from 'expo-router';
import { DOCS_ENABLED } from '@/lib/flags';
import { copyText, plainText } from '@/lib/copy';
import { useTheme } from '@/lib/theme';
import { REPORT_REASONS, reportAnswer, type ReportReason } from '@/lib/reports';
import { Markdown } from './Markdown';
import { openFileUrl } from '@/lib/attach';
import { Aura } from './Aura';
import { FlowLine, LandCheck, MemoryChips, Ripple } from './Feel';
import { FEEL } from '@/lib/feel';
import { SANS } from '@/lib/type';
import { splitQuote } from '@/lib/replyQuote';
import { CheckIcon, CopyIcon, FlagIcon, PlusIcon, SelectIcon } from './Icons';
import { addBuild } from '@/lib/buildList';
import type { Task } from '@/lib/agentChat';
import { AgentRun } from './AgentRun';

/** uri: a local preview (this session). path: where it's saved in their private Files, so it opens again later. */
export type MessageFile = { name: string; type: string; uri?: string; path?: string | null };

export type Message =
  | { id: string; role: 'user'; content: string; files?: MessageFile[] }
  | { id: string; role: 'assistant'; content: string; reply?: AuthenticReply; error?: boolean; streaming?: boolean; status?: string; depth?: number; agent?: Task; threads?: Task[]; suggestions?: string[] };

export function MessageView({ m, latest = false, focus = false, tint, onReply, onQuotePress, onAgentApprove, onAgentSkip, onRegenerate, onEdit, onSuggest }: {
  m: Message;
  /** The newest answer gets "Did that land?". */
  latest?: boolean;
  /** Deep Focus: only the words remain. */
  focus?: boolean;
  /** The accent, nudged toward their mood. */
  tint?: string;
  /** Reply to this specific message. */
  onReply?: () => void;
  /** Tapping the quote on a reply jumps back to the message it answers. */
  onQuotePress?: (quote: string) => void;
  /** Agent mode: tap Approve / Skip on steps that wait for you. */
  onAgentApprove?: (taskId: string, ids?: string[]) => void;
  onAgentSkip?: (taskId: string, ids: string[]) => void;
  /** Regenerate this assistant reply. */
  onRegenerate?: (messageId: string) => void;
  /** Edit this message of yours and send it again. */
  onEdit?: (messageId: string, text: string) => void;
  /** Tap a follow-up suggestion. */
  onSuggest?: (text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const { theme } = useTheme();
  const [sheet, setSheet] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState('');
  const { quote, body } = m.role === 'user' ? splitQuote(m.content) : { quote: null, body: m.content };
  const text = m.role === 'assistant' ? plainText(m.content) : body;
  const accent = tint ?? theme.accent;

  const doCopy = async () => {
    const ok = await copyText(text);
    if (!ok) { setSelecting(true); return; } // clipboard blocked → let them select and copy by hand
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  const doAddBuild = async () => {
    try {
      await addBuild(text);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setNote('Added to build list');
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't add that.");
    }
    setTimeout(() => setNote(''), 2400);
  };
  const hold = () => {
    if (!m.content || (m.role === 'assistant' && m.streaming)) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setSheet(true);
  };

  const menus = (
    <>
      <HoldMenu visible={sheet} onClose={() => setSheet(false)}
        onCopy={() => { setSheet(false); doCopy(); }}
        onSelect={() => { setSheet(false); setSelecting(true); }}
        onAddBuild={() => { setSheet(false); doAddBuild(); }}
        onReply={onReply ? () => { setSheet(false); onReply(); } : undefined}
        onReport={m.role === 'assistant' ? () => { setSheet(false); setReporting(true); } : undefined} />
      <SelectText visible={selecting} text={text} onClose={() => setSelecting(false)} />
      <ReportSheet visible={reporting} text={text} onClose={() => setReporting(false)} />
    </>
  );

  if (m.role === 'user') {
    // Your bubble: the theme's own raised tone with a touch of the accent, never a bright slab of it.
    const bubbleBg = blend(theme.raised, theme.accent, 0.22);
    return (
      <View style={{ alignItems: 'flex-end', marginVertical: 8, gap: 6 }}>
        {m.files?.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end', maxWidth: '85%' }}>
            {m.files.map((f, i) => <SentFile key={`${f.name}${i}`} f={f} />)}
          </View>
        ) : null}
        {quote ? (
          <Pressable onPress={() => onQuotePress?.(quote.text)} accessibilityRole="button" accessibilityLabel={`Reply to ${quote.who}: ${quote.text}`}
            style={{ maxWidth: '80%', paddingLeft: 10, paddingVertical: 2, borderLeftWidth: 3, borderLeftColor: accent, marginBottom: -2 }}>
            <Text style={{ color: accent, fontSize: 12, fontWeight: '700', fontFamily: SANS }}>↳ {quote.who}</Text>
            <Text numberOfLines={2} style={{ color: theme.muted, fontSize: 13, lineHeight: 18, fontFamily: SANS }}>{quote.text}</Text>
          </Pressable>
        ) : null}
        {editing ? (
          <View style={{ width: '85%', gap: 8 }}>
            <TextInput value={draft} onChangeText={setDraft} multiline autoFocus
              style={{ color: theme.text, fontSize: 16, lineHeight: 22, fontFamily: SANS, backgroundColor: theme.surface, borderRadius: 16, borderWidth: 1, borderColor: accent, paddingHorizontal: 14, paddingVertical: 10, minHeight: 48 }} />
            <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
              <ActionChip label="Cancel" onPress={() => setEditing(false)} icon={<Text style={{ color: theme.soft, fontSize: 13 }}>✕</Text>} />
              <ActionChip label="Send again" active onPress={() => { const t = draft.trim(); if (!t) return; setEditing(false); onEdit?.(m.id, t); }} icon={<Text style={{ color: theme.accent, fontSize: 13 }}>↑</Text>} />
            </View>
          </View>
        ) : body ? (
          <Pressable onLongPress={hold} delayLongPress={350} accessibilityHint="Press and hold to copy or reply"
            style={{
              backgroundColor: bubbleBg, borderRadius: 20, borderBottomRightRadius: 6,
              paddingHorizontal: 14, paddingVertical: 10, maxWidth: '85%',
              borderWidth: 1, borderColor: theme.accentRing === 'transparent' ? `${accent}55` : theme.accentRing,
            }}
          >
            <Text selectable={Platform.OS === 'web'} style={{ color: theme.text, fontSize: 16, lineHeight: 22, fontFamily: SANS }}>{body}</Text>
          </Pressable>
        ) : null}
        {onEdit && body && !editing ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Edit and send again" hitSlop={8} onPress={() => { setDraft(body); setEditing(true); }}>
            <Text style={{ color: theme.muted, fontSize: 12, fontWeight: '600' }}>✎ Edit</Text>
          </Pressable>
        ) : null}
        {copied ? <Text style={{ color: theme.muted, fontSize: 12 }}>Copied</Text> : null}
        {note ? <Text style={{ color: theme.muted, fontSize: 12 }}>{note}</Text> : null}
        {menus}
      </View>
    );
  }

  const r = m.reply;
  const done = !m.streaming && !m.error && !!m.content;
  return (
    <View style={{ marginVertical: 10, paddingRight: 8 }}>
      {m.error ? (
        <Text style={{ color: '#F0A3A3', fontSize: 15 }}>{m.content}</Text>
      ) : m.content ? (
        // On the web you can drag to select like any page; on iPhone, press and hold for Copy / Select text.
        <Pressable onLongPress={hold} delayLongPress={400} disabled={!done || Platform.OS === 'web'}>
          {FEEL && done && r?.memories?.length && !focus ? <MemoryChips items={r.memories} /> : null}
          <Markdown text={m.content + (m.streaming && !FEEL ? ' ▍' : '')} serif={FEEL} />
          {FEEL && m.streaming ? <FlowLine color={tint} /> : null}
        </Pressable>
      ) : FEEL ? (
        // While it thinks: a sonar ripple, like a thought forming in water.
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: -4 }}>
          <Ripple size={40} color={tint} />
          <Text style={{ color: theme.soft, fontSize: 15, fontFamily: SANS }}>{m.status || 'Thinking…'}</Text>
        </View>
      ) : (
        // While it thinks: a living glow that pulses harder the deeper it's going.
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -10 }}>
          <Aura size={48} level={m.depth ?? 0} active={!!m.streaming} />
          <Text style={{ color: theme.soft, fontSize: 15 }}>{m.status || 'Thinking…'}</Text>
        </View>
      )}
      {m.agent ? (
        <AgentRun task={m.agent} threads={m.threads} disabled={!!m.streaming}
          onApprove={(taskId, ids) => onAgentApprove?.(taskId, ids)} onSkip={(taskId, ids) => onAgentSkip?.(taskId, ids)} />
      ) : null}
      {m.streaming && m.content && m.status && m.status !== 'Thinking…' ? (
        <Text style={{ color: theme.muted, fontSize: 12, marginTop: 6 }}>{m.status}</Text>
      ) : null}
      {note ? <Text style={{ color: theme.muted, fontSize: 12, marginTop: 6 }}>{note}</Text> : null}
      {done && !focus && (
        <View style={{ marginTop: 12, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <ActionChip label={copied ? 'Copied' : 'Copy'} onPress={doCopy}
              icon={copied ? <CheckIcon color={theme.accent} /> : <CopyIcon color={theme.soft} />} active={copied} />
            {onReply ? <ActionChip label="Reply" onPress={onReply} icon={<Text style={{ color: theme.soft, fontSize: 14, fontWeight: '700', marginTop: -1 }}>↩</Text>} /> : null}
            {DOCS_ENABLED && m.content.length > 80 ? <ActionChip label="PDF" onPress={() => router.push({ pathname: '/docs', params: { text: m.content } })} icon={<Text style={{ color: theme.soft, fontSize: 13 }}>▤</Text>} /> : null}
            <ActionChip label="Select text" onPress={() => setSelecting(true)} icon={<SelectIcon color={theme.soft} />} />
            <ActionChip label="Report" onPress={() => setReporting(true)} icon={<FlagIcon color={theme.soft} />} />
            {onRegenerate && (
              <ActionChip 
                label="Regenerate" 
                onPress={() => onRegenerate(m.id)} 
                icon={<Text style={{ color: theme.soft, fontSize: 14, fontWeight: '700' }}>⟳</Text>} 
              />
            )}
            {r ? <Text style={{ color: theme.muted, fontSize: 12, flexShrink: 1 }}>{knowledgeLabel(r)}</Text> : null}
          </View>
          {latest && onSuggest && m.suggestions?.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {m.suggestions.map((q) => (
                <Pressable key={q} accessibilityRole="button" onPress={() => onSuggest(q)}
                  style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: theme.accentSoft, borderWidth: 1, borderColor: theme.border }}>
                  <Text style={{ color: theme.accent, fontSize: 13, fontWeight: '600' }}>{q}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {r?.found?.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {r.found.map((f) => (
                <View key={f.source} style={{ paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: theme.accentSoft, borderWidth: 1, borderColor: theme.border }}>
                  <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '600' }}>{f.source} · {f.count}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {r?.sources.filter((s) => s.cited).slice(0, 4).map((s) => (
            <Pressable key={s.url} onPress={() => Linking.openURL(s.url)}>
              <Text numberOfLines={1} style={{ color: theme.accent, fontSize: 13, textDecorationLine: 'underline' }}>
                {s.title}
              </Text>
            </Pressable>
          ))}
          {FEEL && latest ? <LandCheck key={m.id} tone={r?.tone} /> : null}
        </View>
      )}
      {menus}
    </View>
  );
}

function ActionChip({ label, icon, onPress, active }: { label: string; icon: React.ReactNode; onPress: () => void; active?: boolean }) {
  const { theme } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 11, borderRadius: 999,
        backgroundColor: pressed ? theme.raised : theme.surface, borderWidth: 1, borderColor: active ? theme.accent : theme.border,
      })}>
      {icon}
      <Text style={{ color: active ? theme.accent : theme.soft, fontSize: 13, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

function MenuRow({ label, icon, onPress }: { label: string; icon: React.ReactNode; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, paddingHorizontal: 20, backgroundColor: pressed ? theme.surface : 'transparent' })}>
      {icon}
      <Text style={{ color: theme.text, fontSize: 17 }}>{label}</Text>
    </Pressable>
  );
}

// Press-and-hold menu (iPhone/iPad).
function HoldMenu({ visible, onClose, onCopy, onSelect, onAddBuild, onReport, onReply }: { visible: boolean; onClose: () => void; onCopy: () => void; onSelect: () => void; onAddBuild: () => void; onReport?: () => void; onReply?: () => void }) {
  const { theme } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable style={{ margin: 12, marginBottom: 34, backgroundColor: theme.raised, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: theme.border }}>
          {onReply ? (
            <>
              <MenuRow label="Reply" icon={<Text style={{ color: theme.text, fontSize: 20, width: 20, textAlign: 'center' }}>↩</Text>} onPress={onReply} />
              <View style={{ height: 1, backgroundColor: theme.border, marginLeft: 54 }} />
            </>
          ) : null}
          <MenuRow label="Copy" icon={<CopyIcon size={20} color={theme.text} />} onPress={onCopy} />
          <View style={{ height: 1, backgroundColor: theme.border, marginLeft: 54 }} />
          <MenuRow label="Select text" icon={<SelectIcon size={20} color={theme.text} />} onPress={onSelect} />
          <View style={{ height: 1, backgroundColor: theme.border, marginLeft: 54 }} />
          <MenuRow label="Add to build" icon={<PlusIcon size={20} color={theme.text} />} onPress={onAddBuild} />
          {onReport ? (
            <>
              <View style={{ height: 1, backgroundColor: theme.border, marginLeft: 54 }} />
              <MenuRow label="Report this answer" icon={<FlagIcon size={20} color={theme.text} />} onPress={onReport} />
            </>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// Report an Authentic answer (wrong, harmful, offensive…). Needed for App Store Guideline 1.2.
function ReportSheet({ visible, text, onClose }: { visible: boolean; text: string; onClose: () => void }) {
  const { theme } = useTheme();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const close = () => { onClose(); setTimeout(() => { setReason(null); setNote(''); setSent(false); setBusy(false); }, 250); };
  const submit = async () => {
    if (!reason || busy) return;
    setBusy(true);
    await reportAnswer(text, reason, note);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setSent(true);
    setBusy(false);
    setTimeout(close, 1400);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }} onPress={close}>
        <Pressable style={{ backgroundColor: theme.raised, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 36, borderWidth: 1, borderColor: theme.border, gap: 14 }}>
          {sent ? (
            <View style={{ alignItems: 'center', paddingVertical: 20, gap: 10 }}>
              <CheckIcon size={28} color={theme.accent} />
              <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>Thank you — report sent</Text>
              <Text style={{ color: theme.muted, fontSize: 14, textAlign: 'center' }}>We review flagged answers and use them to make Authentic better.</Text>
            </View>
          ) : (
            <>
              <Text style={{ color: theme.text, fontSize: 18, fontWeight: '700' }}>Report this answer</Text>
              <Text style={{ color: theme.muted, fontSize: 14 }}>What was wrong with it?</Text>
              <View style={{ gap: 8 }}>
                {REPORT_REASONS.map((o) => (
                  <Pressable key={o.key} onPress={() => setReason(o.key)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: reason === o.key ? theme.accent : theme.border, backgroundColor: reason === o.key ? theme.surface : 'transparent' }}>
                    <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: reason === o.key ? theme.accent : theme.border, alignItems: 'center', justifyContent: 'center' }}>
                      {reason === o.key ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: theme.accent }} /> : null}
                    </View>
                    <Text style={{ color: theme.text, fontSize: 15, flexShrink: 1 }}>{o.label}</Text>
                  </Pressable>
                ))}
              </View>
              <TextInput value={note} onChangeText={setNote} placeholder="Add a detail (optional)" placeholderTextColor={theme.muted} multiline
                style={{ color: theme.text, fontSize: 15, minHeight: 56, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 12, textAlignVertical: 'top' }} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable onPress={close} style={{ flex: 1, alignItems: 'center', paddingVertical: 14, borderRadius: 999, borderWidth: 1, borderColor: theme.border }}>
                  <Text style={{ color: theme.soft, fontSize: 15, fontWeight: '600' }}>Cancel</Text>
                </Pressable>
                <Pressable onPress={submit} disabled={!reason || busy} style={{ flex: 1, alignItems: 'center', paddingVertical: 14, borderRadius: 999, backgroundColor: reason && !busy ? theme.accent : theme.surface }}>
                  <Text style={{ color: reason && !busy ? theme.onAccent : theme.muted, fontSize: 15, fontWeight: '700' }}>{busy ? 'Sending…' : 'Send report'}</Text>
                </Pressable>
              </View>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// Full-screen view of the message where any part can be selected and copied.
function SelectText({ visible, text, onClose }: { visible: boolean; text: string; onClose: () => void }) {
  const { theme } = useTheme();
  const [copied, setCopied] = useState(false);
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 14 }}>
          <Pressable hitSlop={10} onPress={async () => {
            if (await copyText(text)) { setCopied(true); setTimeout(() => setCopied(false), 1500); }
          }}>
            <Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>{copied ? 'Copied' : 'Copy all'}</Text>
          </Pressable>
          <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>Select text</Text>
          <Pressable hitSlop={10} onPress={onClose}>
            <Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>Done</Text>
          </Pressable>
        </View>
        <Text style={{ color: theme.muted, fontSize: 13, paddingHorizontal: 18, marginBottom: 6 }}>
          Press and hold a word, drag the handles, then tap Copy.
        </Text>
        <TextInput
          value={text}
          editable={false}
          multiline
          scrollEnabled
          contextMenuHidden={false}
          style={[{ flex: 1, color: theme.text, fontSize: 17, lineHeight: 25, paddingHorizontal: 18, paddingTop: 6, textAlignVertical: 'top' },
            Platform.OS === 'web' ? ({ outlineStyle: 'none', userSelect: 'text' } as object) : null]}
          selectionColor={theme.accent}
        />
      </SafeAreaView>
    </Modal>
  );
}

// A photo or file you sent. Tap to open it full size (from your private Files, so it still works
// when you come back to the chat later).
function SentFile({ f }: { f: MessageFile }) {
  const { theme } = useTheme();
  const image = f.type.startsWith('image/');
  const [src, setSrc] = useState(f.uri ?? '');
  useEffect(() => {
    if (!image || f.uri || !f.path) return;
    let on = true;
    openFileUrl(f.path).then((u) => { if (on) setSrc(u); }).catch(() => {});
    return () => { on = false; };
  }, [image, f.uri, f.path]);

  const [viewing, setViewing] = useState<ViewerItem | null>(null);
  const open = async () => {
    try {
      // A saved copy opens anywhere; a local preview only opens if the browser/phone can show it directly.
      const url = f.path ? await openFileUrl(f.path) : src && !src.startsWith('data:') ? src : '';
      if (url) setViewing({ name: f.name, type: f.type, url });
    } catch {}
  };
  const canOpen = !!f.path || (!!src && !src.startsWith('data:'));

  if (image && src) {
    return (
      <Pressable onPress={open} disabled={!canOpen} accessibilityRole={canOpen ? 'button' : 'image'} accessibilityLabel={canOpen ? `Open ${f.name}` : f.name}>
        <Image source={{ uri: src }} style={{ width: 120, height: 120, borderRadius: 14 }} />
        <FileViewer item={viewing} onClose={() => setViewing(null)} />
      </Pressable>
    );
  }
  return (
    <Pressable onPress={open} disabled={!canOpen} accessibilityRole={canOpen ? 'button' : 'text'} accessibilityLabel={canOpen ? `Open ${f.name}` : f.name}
      style={({ pressed }) => ({ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: pressed ? theme.raised : theme.surface, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10, borderWidth: 1, borderColor: theme.border })}>
      <Text style={{ fontSize: 16 }}>{image ? '🖼️' : '📄'}</Text>
      <Text numberOfLines={1} style={{ color: theme.text, fontSize: 13, maxWidth: 160 }}>{f.name}</Text>
      <FileViewer item={viewing} onClose={() => setViewing(null)} />
    </Pressable>
  );
}

/** Mixes two #rrggbb colors; t is how much of b to take. */
function blend(a: string, b: string, t: number) {
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return a;
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  const mix = (sh: number) => Math.round(((x >> sh) & 255) * (1 - t) + ((y >> sh) & 255) * t);
  return `#${((mix(16) << 16) | (mix(8) << 8) | mix(0)).toString(16).padStart(6, '0')}`;
}
