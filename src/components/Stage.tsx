// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// The contextual screen: the tool that slides in next to the chat when an ask calls for it.
//   Editor    : the code from the answer, live while it's written, editable, copy or send it back
//   Your week : a 7 day calendar of your Today items, add something by typing "Dinner 7pm"
//   Checklist : the steps from the answer, tick them off or add them all to Today
// Phones: it slides up from the bottom and the chat shrinks above it.
// Wide screens: it slides in from the right and the chat narrows beside it.
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/theme';
import { copyText } from '@/lib/copy';
import { addItem, listRange, setDone, type Item } from '@/lib/items';
import type { SpaceKey } from '@/lib/spaces';
import { STAGE_TITLE, checklist, codeBlocks, timeIn, type StageAction, type StageState, type TakeoverMode, type Tool } from '@/lib/stage';

const MONO = Platform.select({ ios: 'Menlo', web: 'ui-monospace, SFMono-Regular, Menlo, monospace', default: 'monospace' });
const WIDE = 900;
const ICON: Record<Tool, string> = { code: '</>', calendar: '▦', list: '☑', canvas: '✎' };
const MODES: { mode: TakeoverMode; glyph: string; label: string }[] = [
  { mode: 'floating', glyph: '◳', label: 'Small floating card' },
  { mode: 'half', glyph: '◧', label: 'Share the screen' },
  { mode: 'full', glyph: '⛶', label: 'Take over the screen' },
];

export const useWide = () => useWindowDimensions().width >= WIDE;

/** Edits and ticks survive switching size (the panel remounts its content in a new spot). */
type Memo = Map<string, unknown>;

type Props = {
  state: StageState;
  dispatch: (a: StageAction) => void;
  /** The latest answer (it streams in, so the tool fills as it's written). */
  answer: string;
  answerId: string;
  streaming: boolean;
  /** Changes after each answer, so the calendar picks up anything new. */
  refreshKey: number;
  space: SpaceKey;
  tint: string;
  /** Deep Focus hides it. */
  hidden?: boolean;
  /** Phones: the height free above the composer, so a takeover never pushes the composer off screen. */
  room?: number;
  onAsk: (text: string) => void;
};
type ToolProps = Props & { memo: Memo };

/**
 * Inline part of the layout. Phones: sits between the messages and the composer, and grows up.
 * Wide screens: sits right of the chat, and grows left. Floating mode renders <StageFloat> instead.
 */
export function StagePanel(p: Props) {
  const { width, height } = useWindowDimensions();
  const wide = width >= WIDE;
  const tool = p.state.currentView === 'chat' ? null : p.state.currentView;
  const [shown, setShown] = useState<Tool | null>(tool);
  if (tool && tool !== shown) setShown(tool); // keep the last one drawn while it slides away
  const mode = p.state.takeoverMode;
  const inline = !!tool && !p.hidden && mode !== 'floating';
  const target = !inline ? 0 : wide
    ? (mode === 'full' ? Math.max(420, width - 400) : Math.min(640, Math.max(380, width * 0.44)))
    : Math.round(phoneSize(p.room || height * 0.6, mode, shown));
  const [size] = useState(() => new Animated.Value(0));
  const [memo] = useState<Memo>(() => new Map());
  // Drawn only while open or sliding away, so a put-away tool isn't sitting hidden in the page.
  const [alive, setAlive] = useState(inline);
  if (inline && !alive) setAlive(true);
  useEffect(() => {
    Animated.spring(size, { toValue: target, useNativeDriver: false, damping: 24, stiffness: 180, mass: 0.9 })
      .start(({ finished }) => { if (finished && !target) setAlive(false); });
  }, [target, size]);
  useEffect(() => {
    if (inline && Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, [inline, tool]);

  if (!shown || !alive) return null;
  return (
    <Animated.View pointerEvents={inline ? 'auto' : 'none'}
      style={wide
        ? { width: size, overflow: 'hidden', paddingVertical: 10 }
        : { height: size, overflow: 'hidden', paddingHorizontal: 12 }}>
      {/* Content keeps its full size and gets revealed, so nothing squashes while it slides */}
      <View style={wide ? { width: Math.max(target, 380) - 14, flex: 1 } : { height: Math.max(target, 200) - 6 }}>
        <Card {...p} tool={shown} wide={wide} memo={memo} />
      </View>
    </Animated.View>
  );
}

/** Full leaves a strip of chat on top; half shares the room. */
const phoneSize = (room: number, mode: TakeoverMode, tool: Tool | null) =>
  mode === 'full' ? Math.max(240, room - 64) : Math.max(220, room * (tool === 'code' || tool === 'canvas' ? 0.62 : 0.56));

/** Floating mode: a small card over the chat (bottom right, above the composer). */
export function StageFloat(p: Props) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tool = p.state.currentView === 'chat' ? null : p.state.currentView;
  const on = !!tool && !p.hidden && p.state.takeoverMode === 'floating';
  const [shown, setShown] = useState<Tool | null>(tool);
  if (tool && tool !== shown) setShown(tool);
  const [pop] = useState(() => new Animated.Value(0));
  const [memo] = useState<Memo>(() => new Map());
  const [alive, setAlive] = useState(on);
  if (on && !alive) setAlive(true);
  useEffect(() => {
    Animated.spring(pop, { toValue: on ? 1 : 0, useNativeDriver: Platform.OS !== 'web', damping: 18, stiffness: 200 })
      .start(({ finished }) => { if (finished && !on) setAlive(false); });
  }, [on, pop]);
  if (!shown || !alive) return null;
  const w = Math.min(360, width - 24 - insets.left - insets.right);
  return (
    <Animated.View pointerEvents={on ? 'auto' : 'none'}
      style={{
        position: 'absolute', right: 12 + insets.right, bottom: 10, width: w, height: 300, zIndex: 20, borderRadius: 20,
        opacity: pop,
        transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }, { translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
        shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 12,
      }}>
      <Card {...p} tool={shown} wide={false} memo={memo} floating />
    </Animated.View>
  );
}

function Card(p: ToolProps & { tool: Tool; wide: boolean; floating?: boolean }) {
  const { theme } = useTheme();
  const { tool, wide } = p;
  const mode = p.state.takeoverMode;
  const order: TakeoverMode[] = ['half', 'full', 'floating'];
  const next = MODES.find((m) => m.mode === order[(order.indexOf(mode) + 1) % order.length]) ?? MODES[1];
  // Lifted card with an accent edge, so it pops off the background instead of blending in.
  const edge = /^#[0-9a-f]{6}$/i.test(p.tint) ? `${p.tint}66` : theme.border;
  return (
    <View style={{
      flex: 1, backgroundColor: theme.raised, borderRadius: 20, borderWidth: 1, borderColor: edge, overflow: 'hidden',
      marginRight: wide ? 14 : 0,
      shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8,
    }}>
      <View style={{ height: 3, backgroundColor: p.tint }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: theme.border, gap: 6 }}>
        <Text style={{ color: p.tint, fontSize: 14, fontWeight: '800', fontFamily: tool === 'code' ? MONO : undefined }}>{ICON[tool]}</Text>
        <Text style={{ color: theme.text, fontSize: 15, fontWeight: '700', flex: 1 }} numberOfLines={1}>{STAGE_TITLE[tool]}</Text>
        {/* One size button instead of three: each tap moves to the next size (share → full → small card). */}
        <Pressable onPress={() => p.dispatch({ type: 'mode', mode: next.mode })} hitSlop={6}
          accessibilityRole="button" accessibilityLabel={next.label}
          style={({ pressed }) => ({ width: 30, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? theme.raised : 'transparent' })}>
          <Text style={{ color: theme.soft, fontSize: 15 }}>{next.glyph}</Text>
        </Pressable>
        <Pressable onPress={() => p.dispatch({ type: 'close', answerId: p.answerId })} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Close ${STAGE_TITLE[tool]}`}
          style={({ pressed }) => ({ width: 30, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? theme.raised : 'transparent' })}>
          <Text style={{ color: theme.muted, fontSize: 15 }}>✕</Text>
        </Pressable>
      </View>
      <View style={{ flex: 1 }}>
        {tool === 'code' ? <CodeStage key={p.answerId} {...p} /> : null}
        {tool === 'calendar' ? <CalendarStage {...p} /> : null}
        {tool === 'list' ? <ListStage key={p.answerId} {...p} /> : null}
        {tool === 'canvas' ? <CanvasStage key={p.answerId} {...p} /> : null}
      </View>
    </View>
  );
}

/** When the tool is put away, a small pill brings it back. */
export function StageChip({ kind, onPress, tint }: { kind: Tool; onPress: () => void; tint: string }) {
  const { theme } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Show ${STAGE_TITLE[kind]}`}
      style={({ pressed }) => ({ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: pressed ? theme.raised : theme.surface, marginBottom: 6 })}>
      <Text style={{ color: tint, fontSize: 12, fontWeight: '800', fontFamily: kind === 'code' ? MONO : undefined }}>{ICON[kind]}</Text>
      <Text style={{ color: theme.soft, fontSize: 12.5, fontWeight: '600' }}>Open {STAGE_TITLE[kind].toLowerCase()}</Text>
    </Pressable>
  );
}

// ---------- Editor ----------

function CodeStage({ answer, answerId, streaming, onAsk, tint, memo }: ToolProps) {
  const { theme } = useTheme();
  const blocks = useMemo(() => codeBlocks(answer), [answer]);
  const [tab, setTab] = useState<number | null>(null);
  const key = `code:${answerId}`;
  const [edits, setEditsRaw] = useState<Record<number, string>>(() => (memo.get(key) as Record<number, string>) ?? {});
  const setEdits = (f: (e: Record<number, string>) => Record<number, string>) => setEditsRaw((e) => { const n = f(e); memo.set(key, n); return n; });
  const [copied, setCopied] = useState(false);
  const i = Math.min(tab ?? blocks.length - 1, blocks.length - 1);
  const block = blocks[i];

  if (!block) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, gap: 10 }}>
        {streaming ? <ActivityIndicator color={tint} /> : null}
        <Text style={{ color: theme.muted, fontSize: 13.5, textAlign: 'center' }}>
          {streaming ? 'The code will show up here as it’s written.' : 'No code in this answer yet. Ask for it and it lands here.'}
        </Text>
      </View>
    );
  }
  const live = streaming && block.open;
  const text = edits[i] ?? block.code;
  const edited = edits[i] !== undefined && edits[i] !== block.code;
  const lines = text.split('\n').length;
  const LH = 19;

  return (
    <View style={{ flex: 1 }}>
      {blocks.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 12, paddingTop: 8 }}>
          {blocks.map((b, j) => (
            <Pressable key={j} onPress={() => setTab(j)}
              style={{ paddingVertical: 4, paddingHorizontal: 10, borderRadius: 8, backgroundColor: j === i ? theme.raised : 'transparent', borderWidth: 1, borderColor: j === i ? tint : theme.border }}>
              <Text style={{ color: j === i ? theme.text : theme.muted, fontSize: 12, fontFamily: MONO }}>{`${j + 1} · ${b.lang}`}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <ScrollView style={{ flex: 1, margin: 10, marginBottom: 0, borderRadius: 12, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border }}
        contentContainerStyle={{ flexDirection: 'row', paddingVertical: 10 }} keyboardShouldPersistTaps="handled">
        <Text selectable={false} style={{ color: theme.muted, opacity: 0.6, fontFamily: MONO, fontSize: 12.5, lineHeight: LH, textAlign: 'right', paddingHorizontal: 8, minWidth: 34 }}>
          {Array.from({ length: lines }, (_, n) => n + 1).join('\n')}
        </Text>
        <ScrollView horizontal style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingRight: 12 }} keyboardShouldPersistTaps="handled">
          <TextInput
            value={text}
            onChangeText={(t) => setEdits((e) => ({ ...e, [i]: t }))}
            editable={!live}
            multiline
            scrollEnabled={false}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            accessibilityLabel="Code editor"
            style={[{
              color: theme.text, fontFamily: MONO, fontSize: 12.5, lineHeight: LH, padding: 0, margin: 0, minWidth: 260,
              height: lines * LH + 4, textAlignVertical: 'top',
            }, Platform.OS === 'web' ? ({ outlineStyle: 'none', whiteSpace: 'pre', overflow: 'hidden', resize: 'none', width: Math.max(260, longest(text) * 7.7 + 20) } as object) : null]}
          />
        </ScrollView>
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 }}>
        <Text style={{ color: theme.muted, fontSize: 12, flex: 1, fontFamily: MONO }} numberOfLines={1}>
          {live ? 'writing…' : `${block.lang} · ${lines} line${lines === 1 ? '' : 's'}${edited ? ' · edited' : ''}`}
        </Text>
        {edited ? <Btn label="Undo edits" onPress={() => setEdits((e) => { const n = { ...e }; delete n[i]; return n; })} /> : null}
        <Btn label={copied ? 'Copied ✓' : 'Copy'} onPress={async () => { if (await copyText(text).catch(() => false)) { setCopied(true); setTimeout(() => setCopied(false), 1500); } }} />
        <Btn label={edited ? 'Check my edits' : 'Explain this'} solid tint={tint} disabled={streaming}
          onPress={() => onAsk(edited
            ? `Here's my edited version. Check it, fix anything that's broken, and tell me what you changed:\n\n\`\`\`${block.lang}\n${text}\n\`\`\``
            : `Walk me through this code line by line, simply:\n\n\`\`\`${block.lang}\n${text}\n\`\`\``)} />
      </View>
    </View>
  );
}

const longest = (t: string) => t.split('\n').reduce((n, l) => Math.max(n, l.length), 0);

// ---------- Your week ----------

const DAY = 86_400_000;
const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

function CalendarStage({ refreshKey, space, tint }: ToolProps) {
  const { theme } = useTheme();
  const start = useMemo(() => startOfDay(new Date()), []);
  const days = useMemo(() => Array.from({ length: 7 }, (_, n) => new Date(start.getTime() + n * DAY)), [start]);
  const [sel, setSel] = useState(0);
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const load = () => listRange(start, new Date(start.getTime() + 7 * DAY))
    .then((r) => { setItems(r); setErr(null); })
    .catch((e) => setErr(e instanceof Error ? e.message : String(e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [refreshKey]);

  const day = days[sel];
  const onDay = (items ?? []).filter((it) => it.starts_at && startOfDay(new Date(it.starts_at)).getTime() === day.getTime());
  const count = (d: Date) => (items ?? []).filter((it) => it.starts_at && startOfDay(new Date(it.starts_at)).getTime() === d.getTime()).length;

  const add = async () => {
    const title = draft.trim();
    if (!title || saving) return;
    setSaving(true);
    const at = timeIn(title, day) ?? (() => { const d = new Date(day); d.setHours(9, 0, 0, 0); return d; })();
    try {
      await addItem({ space: space === 'all' ? 'personal' : space, kind: 'task', title, detail: null, starts_at: at.toISOString() });
      setDraft('');
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setSaving(false);
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', paddingHorizontal: 8, paddingTop: 10, gap: 4 }}>
        {days.map((d, n) => {
          const on = n === sel;
          const c = count(d);
          return (
            <Pressable key={n} onPress={() => setSel(n)} accessibilityRole="button" accessibilityLabel={d.toDateString()}
              style={{ flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 12, backgroundColor: on ? tint : 'transparent' }}>
              <Text style={{ color: on ? theme.onAccent : theme.muted, fontSize: 11, fontWeight: '700' }}>{n === 0 ? 'Today' : d.toLocaleDateString([], { weekday: 'short' })}</Text>
              <Text style={{ color: on ? theme.onAccent : theme.text, fontSize: 17, fontWeight: '700', marginTop: 2 }}>{d.getDate()}</Text>
              <View style={{ flexDirection: 'row', gap: 2, height: 5, marginTop: 3 }}>
                {Array.from({ length: Math.min(c, 3) }, (_, k) => <View key={k} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: on ? theme.onAccent : tint }} />)}
              </View>
            </Pressable>
          );
        })}
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 6 }} keyboardShouldPersistTaps="handled">
        {err ? <Text style={{ color: theme.muted, fontSize: 13 }}>Couldn’t load your calendar. {err}</Text> : null}
        {!items && !err ? <ActivityIndicator color={tint} style={{ marginTop: 16 }} /> : null}
        {items && !onDay.length ? (
          <Text style={{ color: theme.muted, fontSize: 13.5, paddingVertical: 10, textAlign: 'center' }}>
            {sel === 0 ? 'Nothing on today. Wide open.' : `Nothing on ${day.toLocaleDateString([], { weekday: 'long' })} yet.`}
          </Text>
        ) : null}
        {onDay.map((it) => {
          const done = it.status === 'done';
          return (
            <Pressable key={it.id}
              onPress={() => { setItems((all) => (all ?? []).map((x) => (x.id === it.id ? { ...x, status: done ? 'open' : 'done' } : x))); setDone(it.id, !done).catch(() => load()); }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12, backgroundColor: pressed ? theme.raised : theme.bg, borderLeftWidth: 3, borderLeftColor: tint })}>
              <Text style={{ color: theme.muted, fontSize: 12.5, width: 62, fontVariant: ['tabular-nums'] }}>
                {new Date(it.starts_at!).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
              </Text>
              <Text style={{ color: done ? theme.muted : theme.text, fontSize: 14, flex: 1, textDecorationLine: done ? 'line-through' : 'none' }} numberOfLines={2}>{it.title}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: theme.border }}>
        <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={add} returnKeyType="done"
          placeholder={`Add to ${sel === 0 ? 'today' : day.toLocaleDateString([], { weekday: 'long' })}, like “Client 2pm”`}
          placeholderTextColor={theme.muted}
          style={[{ flex: 1, color: theme.text, fontSize: 14, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]} />
        <Btn label={saving ? 'Adding…' : 'Add'} solid tint={tint} onPress={add} disabled={!draft.trim() || saving} />
      </View>
    </View>
  );
}

// ---------- Checklist ----------

function ListStage({ answer, answerId, streaming, space, tint, memo }: ToolProps) {
  const { theme } = useTheme();
  const items = useMemo(() => checklist(answer), [answer]);
  const key = `list:${answerId}`;
  const [checked, setCheckedRaw] = useState<Set<number>>(() => (memo.get(key) as Set<number>) ?? new Set());
  const setChecked = (f: (s: Set<number>) => Set<number>) => setCheckedRaw((s) => { const n = f(s); memo.set(key, n); return n; });
  const [saved, setSaved] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');
  const left = items.filter((_, i) => !checked.has(i));

  const saveAll = async () => {
    setSaved('saving');
    try {
      for (const title of left) await addItem({ space: space === 'all' ? 'personal' : space, kind: 'task', title: title.slice(0, 200), detail: null, starts_at: null });
      setSaved('done');
    } catch { setSaved('error'); }
  };

  if (!items.length) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, gap: 10 }}>
        {streaming ? <ActivityIndicator color={tint} /> : null}
        <Text style={{ color: theme.muted, fontSize: 13.5, textAlign: 'center' }}>{streaming ? 'Your list is coming…' : 'No list in this answer.'}</Text>
      </View>
    );
  }
  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: 4, marginHorizontal: 14, marginTop: 10, borderRadius: 2, backgroundColor: theme.raised, overflow: 'hidden' }}>
        <View style={{ height: 4, width: `${(checked.size / items.length) * 100}%`, backgroundColor: tint }} />
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 10, gap: 4 }}>
        {items.map((t, i) => {
          const on = checked.has(i);
          return (
            <Pressable key={i} onPress={() => setChecked((s) => { const n = new Set(s); if (on) n.delete(i); else n.add(i); return n; })}
              accessibilityRole="checkbox" accessibilityState={{ checked: on }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8, paddingHorizontal: 8, borderRadius: 10, backgroundColor: pressed ? theme.raised : 'transparent' })}>
              <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: on ? tint : theme.muted, backgroundColor: on ? tint : 'transparent', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
                {on ? <Text style={{ color: theme.onAccent, fontSize: 12, fontWeight: '900' }}>✓</Text> : null}
              </View>
              <Text style={{ color: on ? theme.muted : theme.text, fontSize: 14.5, lineHeight: 21, flex: 1, textDecorationLine: on ? 'line-through' : 'none' }}>{t}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: theme.border }}>
        <Text style={{ color: theme.muted, fontSize: 12.5, flex: 1 }}>{checked.size} of {items.length} done</Text>
        <Btn solid tint={tint} disabled={streaming || !left.length || saved === 'saving' || saved === 'done'} onPress={saveAll}
          label={saved === 'done' ? 'Added to Today ✓' : saved === 'saving' ? 'Adding…' : saved === 'error' ? 'Try again' : `Add ${left.length} to Today`} />
      </View>
    </View>
  );
}

// ---------- Canvas (deep work) ----------

const plain = (t: string) => t
  .replace(/^#{1,6}\s+/gm, '')
  .replace(/\*\*|__/g, '')
  .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

function CanvasStage({ answer, answerId, streaming, onAsk, tint, memo, state }: ToolProps) {
  const { theme } = useTheme();
  const key = `canvas:${answerId}`;
  const [draft, setDraftRaw] = useState<string | null>(() => (memo.get(key) as string | undefined) ?? null);
  const setDraft = (t: string) => { memo.set(key, t); setDraftRaw(t); };
  const [copied, setCopied] = useState(false);
  const text = draft ?? plain(answer);
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const full = state.takeoverMode === 'full';
  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: full ? 28 : 16, paddingVertical: 18, maxWidth: 720, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        {!text && streaming ? <ActivityIndicator color={tint} style={{ marginTop: 20 }} /> : null}
        <TextInput
          value={text}
          onChangeText={setDraft}
          editable={!streaming}
          multiline
          scrollEnabled={false}
          placeholder="Your draft lands here."
          placeholderTextColor={theme.muted}
          accessibilityLabel="Canvas"
          style={[{ color: theme.text, fontSize: full ? 18 : 16, lineHeight: full ? 30 : 26, padding: 0, textAlignVertical: 'top', minHeight: 200 },
            Platform.OS === 'web' ? ({ outlineStyle: 'none', fieldSizing: 'content', resize: 'none' } as object) : null]}
        />
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: theme.border }}>
        <Text style={{ color: theme.muted, fontSize: 12.5, flex: 1 }}>{streaming ? 'writing…' : `${words} word${words === 1 ? '' : 's'}${draft !== null ? ' · edited' : ''}`}</Text>
        <Btn label={copied ? 'Copied ✓' : 'Copy'} onPress={async () => { if (await copyText(text).catch(() => false)) { setCopied(true); setTimeout(() => setCopied(false), 1500); } }} />
        <Btn label="Polish it" solid tint={tint} disabled={streaming || !text.trim()}
          onPress={() => onAsk(`Polish this draft. Keep my voice and what I'm saying, tighten it, and fix anything awkward:\n\n${text}`)} />
      </View>
    </View>
  );
}

function Btn({ label, onPress, solid, tint, disabled }: { label: string; onPress: () => void; solid?: boolean; tint?: string; disabled?: boolean }) {
  const { theme } = useTheme();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={({ pressed }) => ({
        paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
        backgroundColor: solid ? tint ?? theme.accent : 'transparent', borderWidth: solid ? 0 : 1, borderColor: theme.border,
      })}>
      <Text style={{ color: solid ? theme.onAccent : theme.soft, fontSize: 12.5, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}
