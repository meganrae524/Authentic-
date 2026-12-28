// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Chat box like Claude's: rounded card, attachments on top, text field, then the + menu,
// thinking depth and send (or Talk when the box is empty).
// The + menu is a bottom sheet: Camera / Photos / Files tiles, then Paste and Talk.
// On the web you can also paste a screenshot or drag and drop files right into the chat.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ActivityIndicator, Animated, Image, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { Attachment, Effort, ModelKey } from '@/lib/ask';
import { fromWebFile, looksLikeLocalPath, MAX_TOTAL_BASE64, pasteFromClipboard, pickFiles, pickPhotos, takePhoto } from '@/lib/attach';
import { useTheme } from '@/lib/theme';
import { ModelPicker } from './ModelPicker';
import { AddBuildSheet } from './AddBuildSheet';
import { DepthDial } from './DepthDial';
import { Breathing, PulseRing, Ripple } from './Feel';
import { FEEL, NO_MOTOR, VOICE_STYLES, typeTick, type VoiceStyle } from '@/lib/feel';
import { SANS } from '@/lib/type';
import { MODEL_PICKER_ENABLED as SHOW_MODEL_PICKER } from '@/lib/flags';
import { cleanChange, cleanPaste } from '@/lib/cleanPaste';
import type { ReplyQuote } from '@/lib/replyQuote';
import { CameraIcon, ChevronIcon, ClipboardIcon, FileIcon, MicIcon, PhotosIcon, PlusIcon } from './Icons';

// The model menu: on the web and Android now. Off in the iPhone app until a build turns it on (flags.ts).
const MAX_FILES = 6;

type Action = 'camera' | 'photos' | 'files' | 'paste' | 'voice';

export function Composer(props: {
  busy: boolean;
  /** Stop the answer that's streaming in. */
  onStop?: () => void;
  model: ModelKey;
  effort: Effort;
  onPick: (m: ModelKey, e: Effort) => void;
  onSend: (text: string, attachments: Attachment[]) => void;
  /** Opens voice mode (shown when the box is empty, like ChatGPT). */
  onVoice?: () => void;
  /** The accent, nudged toward their mood (emotional layer). */
  tint?: string;
  /** Deep Focus: the box fades back until you tap into it. */
  focus?: boolean;
  /** Auto / Sweet / Straight talk. */
  voiceStyle?: VoiceStyle;
  onVoiceStyle?: (v: VoiceStyle) => void;
  /** The message they're replying to (shown above the text box), and how to cancel it. */
  replyTo?: ReplyQuote | null;
  onCancelReply?: () => void;
  /** Search toggle: look across the web and every connected platform. */
  searchAll?: boolean;
  onToggleSearch?: () => void;
  /** "Do it for me" toggle: the next message runs as a task (Authentic does it itself, step by step). */
  doIt?: boolean;
  onToggleDoIt?: () => void;
  /** Make the last answer into a clean PDF document. */
  onMakeDoc?: () => void;
}) {
  const { theme } = useTheme();
  const [text, setText] = useState('');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [menu, setMenu] = useState(false);
  const [addingBuild, setAddingBuild] = useState(false);
  const [note, setNote] = useState('');
  const [dragging, setDragging] = useState(false);
  const [adding, setAdding] = useState(0); // files being read after a drop or paste (web)
  const [focused, setFocused] = useState(false);
  const tint = props.tint ?? theme.accent;
  // Deep Focus: fade to 10% until they tap in to write.
  const [fade] = useState(() => new Animated.Value(1));
  const faded = !!props.focus && !focused && !text;
  useEffect(() => {
    Animated.timing(fade, { toValue: faded ? 0.1 : 1, duration: 700, useNativeDriver: true }).start();
  }, [faded, fade]);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  // Tapping Reply on a message puts the cursor straight in the box.
  useEffect(() => {
    if (props.replyTo) setTimeout(() => input.current?.focus(), 60);
  }, [props.replyTo]);

  // Pasted text comes in plain: strip **bold** / <b> markup from whatever was just pasted.
  // iPhone can also carry bold *styling* over from Notes or Safari; re-setting the text from here
  // (one invisible character, then back) makes the box redraw it in its own plain font.
  const onChangeText = (raw: string) => {
    // Ordinary typing (spaces included) goes straight in, untouched. Only text that arrives with
    // bold markup in it gets cleaned.
    if (FEEL && raw.length > text.length) typeTick();
    if (Platform.OS !== 'ios' && !/[*_<]/.test(raw)) { setText(raw); return; }
    const prev = text.replace(/\u200B/g, '');
    const { text: clean, pasted } = cleanChange(prev, raw.replace(/\u200B/g, ''));
    const big = pasted && (clean.length - prev.length >= 12 || /\n/.test(clean.slice(prev.length)));
    if (Platform.OS === 'ios' && big) {
      setText(`${clean}\u200B`);
      requestAnimationFrame(() => setText((cur) => cur.replace(/\u200B/g, '')));
    } else {
      setText(clean);
    }
  };
  const hasContent = text.trim().length > 0 || files.length > 0;
  const canSend = hasContent && !props.busy;
  const showVoice = !!props.onVoice && !props.busy && !hasContent;

  const send = () => {
    if (!canSend) return;
    // A bare file path can't be opened from here: open the file picker instead of sending it.
    if (!files.length && looksLikeLocalPath(text)) {
      setText('');
      run('files');
      setNote('I can\'t open a path from here, but I can read the file itself. Pick it and I\'ll read it.');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    props.onSend(text.replace(/\u200B/g, '').trim(), files);
    setText('');
    setFiles([]);
  };

  const addFiles = (got: Attachment[]) => {
    if (!got.length) return;
    setFiles((f) => {
      const next = [...f, ...got].slice(0, MAX_FILES);
      let total = 0;
      const fit = next.filter((a) => (total += a.data.length) <= MAX_TOTAL_BASE64);
      if (fit.length < next.length) setNote('That\'s too much at once (about 20 MB max per message). Send some, then add the rest.');
      else if (f.length + got.length > MAX_FILES) setNote(`Up to ${MAX_FILES} files per message.`);
      return fit;
    });
  };

  const run = async (how: Action) => {
    setNote('');
    try {
      if (how === 'voice') { props.onVoice?.(); return; }
      if (how === 'paste') {
        const got = await pasteFromClipboard();
        addFiles(got.files);
        const pastedText = got.text ? cleanPaste(got.text) : '';
        if (pastedText) setText((t) => (t ? `${t}${t.endsWith(' ') || t.endsWith('\n') ? '' : ' '}${pastedText}` : pastedText));
        setTimeout(() => input.current?.focus(), 50);
        return;
      }
      addFiles(how === 'camera' ? await takePhoto() : how === 'photos' ? await pickPhotos() : await pickFiles());
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not add that.');
    }
  };

  // iOS can't open the camera, a picker or another sheet while this sheet is still closing, so wait until it has closed.
  const pending = useRef<Action | null>(null);
  const choose = (how: Action) => {
    Haptics.selectionAsync().catch(() => {});
    pending.current = how;
    setMenu(false);
    // Backup in case the close event doesn't arrive (runs once either way).
    setTimeout(menuClosed, Platform.OS === 'ios' ? 700 : 250);
  };
  const menuClosed = () => {
    const how = pending.current;
    pending.current = null;
    if (how) run(how);
  };

  // Only listen while the chat is the screen in front (not under Setup, Settings or another page).
  const onScreen = useRef(false);
  useFocusEffect(useCallback(() => { onScreen.current = true; return () => { onScreen.current = false; }; }, []));

  // Web: paste a screenshot / file into the box, or drag and drop files anywhere on the chat.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const take = async (list: FileList | File[] | null | undefined) => {
      const all = Array.from(list ?? []);
      if (!all.length) return false;
      setNote('');
      const some = all.slice(0, MAX_FILES);
      setAdding(some.length);
      const got: Attachment[] = [];
      const problems: string[] = [];
      for (const f of some) {
        try {
          const a = await fromWebFile(f);
          if (a) got.push(a);
        } catch (e) {
          problems.push(e instanceof Error ? e.message : `Could not add ${f.name || 'that file'}.`);
        }
      }
      setAdding(0);
      if (all.length > MAX_FILES) problems.push(`Up to ${MAX_FILES} files per message, so the first ${MAX_FILES} were added.`);
      addFiles(got);
      if (problems.length) setNote(problems.join(' '));
      return true;
    };
    const onPaste = (e: ClipboardEvent) => {
      if (!onScreen.current) return;
      const items = Array.from(e.clipboardData?.items ?? []).filter((i) => i.kind === 'file');
      if (!items.length) return; // plain text pastes normally
      e.preventDefault();
      take(items.map((i) => i.getAsFile()).filter(Boolean) as File[]);
    };
    // Count enters and leaves: the browser fires a leave for every child the drag passes over,
    // so a plain "leave" would make the drop zone flicker.
    let depth = 0;
    const carriesFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    const hasFiles = (e: DragEvent) => onScreen.current && carriesFiles(e);
    const reset = () => { depth = 0; setDragging(false); };
    const onEnter = (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; setDragging(true); };
    const onOver = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      // Always stop the browser from opening a dropped file in place of the app.
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = onScreen.current ? 'copy' : 'none';
    };
    const onLeave = (e: DragEvent) => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) setDragging(false); };
    const onDrop = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      e.preventDefault();
      reset();
      if (onScreen.current) take(e.dataTransfer?.files);
    };
    window.addEventListener('paste', onPaste);
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragover', onOver);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDrop);
    window.addEventListener('dragend', reset);
    window.addEventListener('blur', reset);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('dragend', reset);
      window.removeEventListener('blur', reset);
    };
  }, []);

  const tiles: { key: Action; label: string; Icon: typeof CameraIcon }[] = [
    { key: 'camera', label: 'Camera', Icon: CameraIcon },
    { key: 'photos', label: 'Photos', Icon: PhotosIcon },
    { key: 'files', label: 'Files', Icon: FileIcon },
  ];
  const rows: { key: Action; label: string; sub: string; Icon: typeof CameraIcon }[] = [
    { key: 'paste', label: 'Paste', sub: 'A screenshot, photo or text you copied', Icon: ClipboardIcon },
    ...(props.onVoice ? [{ key: 'voice' as const, label: 'Talk it out', sub: 'Say it out loud and hear the answer', Icon: MicIcon }] : []),
  ];

  return (
    <Animated.View style={{ opacity: fade }}>
    <Breathing active={FEEL && (focused || text.length > 0) && !props.busy}>
    <View
      style={{
        backgroundColor: theme.surface, borderRadius: 26, borderWidth: 1,
        shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 4,
        borderColor: dragging ? theme.accent : FEEL && focused ? `${tint}66` : theme.border,
        paddingTop: 12, paddingHorizontal: 14, paddingBottom: 8,
      }}
    >
      {FEEL && NO_MOTOR ? <PulseRing color={tint} /> : null}
      {dragging ? <DropZone /> : null}
      {adding ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <ActivityIndicator size="small" color={theme.accent} />
          <Text style={{ color: theme.muted, fontSize: 13, fontFamily: SANS }}>Adding {adding === 1 ? 'your file' : `${adding} files`}…</Text>
        </View>
      ) : null}
      {files.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 10 }}>
          {files.map((f, i) => (
            <View key={`${f.name}${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.raised, borderRadius: 14, padding: 6, paddingRight: 10, borderWidth: 1, borderColor: theme.border }}>
              {f.type.startsWith('image/') && f.uri ? (
                <Image source={{ uri: f.uri }} style={{ width: 40, height: 40, borderRadius: 9 }} />
              ) : (
                <View style={{ width: 40, height: 40, borderRadius: 9, backgroundColor: theme.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <FileIcon size={22} color={theme.accent} />
                </View>
              )}
              <View style={{ maxWidth: 120 }}>
                <Text numberOfLines={1} style={{ color: theme.text, fontSize: 13, fontWeight: '600' }}>{f.name}</Text>
                <Text numberOfLines={1} style={{ color: theme.muted, fontSize: 11, marginTop: 1 }}>{kind(f)}</Text>
              </View>
              <Pressable onPress={() => setFiles((all) => all.filter((_, j) => j !== i))} hitSlop={10} accessibilityLabel={`Remove ${f.name}`}
                style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: theme.soft, fontSize: 11, fontWeight: '700' }}>✕</Text>
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : null}
      {note ? <Text style={{ color: '#F0A3A3', fontSize: 13, marginBottom: 6 }}>{note}</Text> : null}
      {props.replyTo ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 8, paddingLeft: 10, borderLeftWidth: 3, borderLeftColor: tint }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: tint, fontSize: 12.5, fontWeight: '700', fontFamily: SANS }}>↳ Replying to {props.replyTo.who}</Text>
            <Text numberOfLines={2} style={{ color: theme.soft, fontSize: 13.5, lineHeight: 18, marginTop: 2, fontFamily: SANS }}>{props.replyTo.text}</Text>
          </View>
          <Pressable onPress={props.onCancelReply} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cancel reply"
            style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: theme.raised, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: theme.soft, fontSize: 11, fontWeight: '700' }}>✕</Text>
          </Pressable>
        </View>
      ) : null}
      <TextInput
        ref={input}
        value={text}
        onChangeText={onChangeText}
        placeholder={props.doIt ? 'Tell me what to do…' : props.replyTo ? 'Reply…' : files.length ? 'Ask about this…' : FEEL && props.voiceStyle && props.voiceStyle !== 'auto' ? `Ask Authentic · ${VOICE_STYLES.find((v) => v.key === props.voiceStyle)?.label}` : 'Ask Authentic'}
        placeholderTextColor={theme.muted}
        multiline
        contextMenuHidden={false}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[{ color: theme.text, fontSize: 16, maxHeight: 160, minHeight: 24, paddingVertical: 4, fontFamily: SANS }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
        selectionColor={theme.accent}
        // Enter sends (Shift+Enter for a new line on a keyboard). iPhone: the return key says Send.
        onSubmitEditing={send}
        submitBehavior="blurAndSubmit"
        returnKeyType="send"
        enterKeyHint="send"
        onKeyPress={Platform.OS === 'web' ? (e) => {
          const ev = e.nativeEvent as unknown as { key: string; shiftKey?: boolean; isComposing?: boolean };
          if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
            (e as unknown as { preventDefault: () => void }).preventDefault();
            send();
          }
        } : undefined}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: -2 }}>
          <Pressable
            onPress={() => { Haptics.selectionAsync().catch(() => {}); setMenu(true); }}
            accessibilityRole="button" accessibilityLabel="Add photos, files or paste" hitSlop={6}
            style={({ pressed }) => ({
              width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
              backgroundColor: pressed || menu ? theme.accentSoft : theme.raised,
            })}>
            <PlusIcon size={20} color={menu ? theme.accent : theme.text} />
          </Pressable>
          {props.onToggleSearch ? (
            <Pressable
              onPress={() => { Haptics.selectionAsync().catch(() => {}); props.onToggleSearch?.(); }}
              accessibilityRole="button" accessibilityState={{ selected: !!props.searchAll }}
              accessibilityLabel={props.searchAll ? 'Search is on: web and all platforms' : 'Turn on search: web and all platforms'} hitSlop={6}
              style={{ height: 36, paddingHorizontal: 12, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1,
                borderColor: props.searchAll ? theme.accent : theme.border, backgroundColor: props.searchAll ? theme.accentSoft : theme.raised }}>
              <Text style={{ fontSize: 14 }}>🔎</Text>
              <Text style={{ color: props.searchAll ? theme.accent : theme.soft, fontSize: 13, fontWeight: '600' }}>Search</Text>
            </Pressable>
          ) : null}
          {props.onToggleDoIt ? (
            <Pressable
              onPress={() => { Haptics.selectionAsync().catch(() => {}); props.onToggleDoIt?.(); }}
              accessibilityRole="button" accessibilityState={{ selected: !!props.doIt }}
              accessibilityLabel={props.doIt ? 'Do it for me is on: your next message runs as a task' : 'Turn on Do it for me: Authentic does the task itself'} hitSlop={6}
              style={{ height: 36, paddingHorizontal: 12, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1,
                borderColor: props.doIt ? theme.accent : theme.border, backgroundColor: props.doIt ? theme.accentSoft : theme.raised }}>
              <Text style={{ fontSize: 14 }}>⚡</Text>
              <Text style={{ color: props.doIt ? theme.accent : theme.soft, fontSize: 13, fontWeight: '600' }}>Do it</Text>
            </Pressable>
          ) : null}
          {SHOW_MODEL_PICKER ? <ModelPicker model={props.model} effort={props.effort} onChange={props.onPick} /> : (
            <DepthDial value={props.effort} onChange={(e) => props.onPick(props.model, e)} />
          )}
          {props.onMakeDoc ? (
            <Pressable
              onPress={props.onMakeDoc}
              accessibilityRole="button"
              accessibilityLabel="Turn last answer into a PDF"
              hitSlop={6}
              style={({ pressed }) => ({
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: pressed ? theme.raised : theme.surface,
                borderWidth: 1,
                borderColor: theme.border,
              })}>
              <Text style={{ color: theme.accent, fontSize: 13, fontWeight: '600' }}>PDF</Text>
            </Pressable>
          ) : null}
        </View>
        {showVoice ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Talk to Authentic"
            onPress={() => { Haptics.selectionAsync().catch(() => {}); props.onVoice?.(); }}
            style={{ alignItems: 'center', justifyContent: 'center', width: 40, height: 36, borderRadius: 18, backgroundColor: theme.accent, borderWidth: 1, borderColor: theme.accentRing }}
          >
            <Text style={{ color: theme.onAccent, fontSize: 15, fontWeight: '700' }}>{'❘❙❘'}</Text>
          </Pressable>
        ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={props.busy && props.onStop ? 'Stop' : 'Send'}
          onPress={props.busy && props.onStop ? props.onStop : send}
          style={{
            width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
            backgroundColor: canSend || props.busy ? theme.accent : theme.raised,
            borderWidth: 1, borderColor: canSend ? theme.accentRing : 'transparent',
          }}
        >
          {props.busy && props.onStop ? (
            <Text style={{ color: theme.onAccent, fontSize: 15, fontWeight: '700' }}>■</Text>
          ) : props.busy ? (
            FEEL ? <Ripple size={26} color={theme.onAccent} /> : <ActivityIndicator size="small" color={theme.onAccent} />
          ) : (
            <Text style={{ color: canSend ? theme.onAccent : theme.muted, fontSize: 18, fontWeight: '700', marginTop: -2 }}>↑</Text>
          )}
        </Pressable>
        )}
      </View>

      {/* + menu: a bottom sheet, like Claude's */}
      <Modal visible={menu} transparent animationType="slide" onRequestClose={() => setMenu(false)} onDismiss={menuClosed}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }} onPress={() => setMenu(false)}>
          <Pressable
            accessibilityViewIsModal
            style={{
              backgroundColor: theme.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 34,
              borderWidth: 1, borderBottomWidth: 0, borderColor: theme.border, width: '100%', maxWidth: 560, alignSelf: 'center',
            }}>
            <View style={{ alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: theme.raised, marginBottom: 16 }} />
            <Text style={{ color: theme.text, fontSize: 17, fontWeight: '700', marginLeft: 4, marginBottom: 14 }}>Add to your message</Text>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              {tiles.map(({ key, label, Icon }) => (
                <Pressable key={key} onPress={() => choose(key)} accessibilityRole="button" accessibilityLabel={label}
                  style={({ pressed }) => ({
                    flex: 1, aspectRatio: 1.15, borderRadius: 20, alignItems: 'center', justifyContent: 'center', gap: 10,
                    backgroundColor: pressed ? theme.raised : theme.surface, borderWidth: 1, borderColor: theme.border,
                  })}>
                  <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: theme.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon size={24} color={theme.accent} />
                  </View>
                  <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={{ color: theme.muted, fontSize: 12, marginTop: 10, marginLeft: 4 }}>
              Photos, PDFs, Word, Excel, PowerPoint and text · up to {MAX_FILES}
              {Platform.OS === 'web' ? '. On a computer you can also drag files onto the chat.' : ''}
            </Text>

            {FEEL && props.onVoiceStyle ? (
              <View style={{ marginTop: 16 }}>
                <Text style={{ color: theme.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase', marginLeft: 4, marginBottom: 8, fontFamily: SANS }}>How it talks to you</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {VOICE_STYLES.map((v) => {
                    const on = (props.voiceStyle ?? 'auto') === v.key;
                    return (
                      <Pressable key={v.key} onPress={() => { Haptics.selectionAsync().catch(() => {}); props.onVoiceStyle?.(v.key); setMenu(false); }}
                        accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${v.label}: ${v.hint}`}
                        style={({ pressed }) => ({ flex: 1, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1, borderColor: on ? theme.accent : theme.border, backgroundColor: pressed ? theme.raised : on ? theme.accentSoft : theme.surface })}>
                        <Text style={{ color: on ? theme.accent : theme.text, fontSize: 14, fontWeight: '600', fontFamily: SANS }}>{v.label}</Text>
                        <Text style={{ color: theme.muted, fontSize: 11.5, fontFamily: SANS, marginTop: 2 }}>{v.hint}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <View style={{ marginTop: 14, backgroundColor: theme.surface, borderRadius: 20, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' }}>
              {rows.map(({ key, label, sub, Icon }, i) => (
                <Pressable key={key} onPress={() => choose(key)} accessibilityRole="button" accessibilityLabel={label}
                  style={({ pressed }) => ({
                    flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16,
                    backgroundColor: pressed ? theme.raised : 'transparent',
                    borderTopWidth: i ? 1 : 0, borderTopColor: theme.border,
                  })}>
                  <Icon size={22} color={theme.soft} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.text, fontSize: 16, fontWeight: '500' }}>{label}</Text>
                    <Text style={{ color: theme.muted, fontSize: 13, marginTop: 1 }}>{sub}</Text>
                  </View>
                  <ChevronIcon color={theme.muted} />
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => { Haptics.selectionAsync().catch(() => {}); setMenu(false); setTimeout(() => setAddingBuild(true), Platform.OS === 'ios' ? 700 : 250); }}
              accessibilityRole="button" accessibilityLabel="Add to build list"
              style={({ pressed }) => ({ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, borderColor: theme.border, backgroundColor: pressed ? theme.raised : theme.surface })}>
              <Text style={{ color: theme.soft, fontSize: 20, width: 22, textAlign: 'center' }}>✚</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontSize: 16, fontWeight: '500' }}>Add to build list</Text>
                <Text style={{ color: theme.muted, fontSize: 13, marginTop: 1 }}>Ask for a change to Authentic</Text>
              </View>
              <ChevronIcon color={theme.muted} />
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
      <AddBuildSheet visible={addingBuild} onClose={() => setAddingBuild(false)} />
    </View>
    </Breathing>
    </Animated.View>
  );
}

// Web only: while files are dragged over the window, the whole chat becomes a drop target.
function DropZone() {
  const { theme } = useTheme();
  return (
    // A Modal so it covers the whole window (the chat box sits inside a moving, scaled view).
    <Modal visible transparent animationType="none">
    <View pointerEvents="none" accessibilityLiveRegion="polite"
      style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <View style={{
        width: '100%', maxWidth: 520, paddingVertical: 44, paddingHorizontal: 24, borderRadius: 28,
        borderWidth: 2, borderStyle: 'dashed', borderColor: theme.accent, backgroundColor: theme.bg,
        alignItems: 'center', gap: 12,
      }}>
        <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: theme.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <FileIcon size={30} color={theme.accent} />
        </View>
        <Text style={{ color: theme.text, fontSize: 19, fontWeight: '700', fontFamily: SANS }}>Drop to add to your message</Text>
        <Text style={{ color: theme.muted, fontSize: 13.5, textAlign: 'center', fontFamily: SANS }}>
          Photos, PDFs, Word, Excel, PowerPoint and text · up to {MAX_FILES} · 10 MB each
        </Text>
      </View>
    </View>
    </Modal>
  );
}

function kind(f: Attachment) {
  const n = f.name.toLowerCase();
  if (f.type.startsWith('image/')) return 'Photo';
  if (n.endsWith('.pdf')) return 'PDF';
  if (n.endsWith('.docx')) return 'Word';
  if (n.endsWith('.xlsx')) return 'Excel';
  if (n.endsWith('.pptx')) return 'PowerPoint';
  if (n.endsWith('.csv')) return 'Spreadsheet';
  return 'File';
}
