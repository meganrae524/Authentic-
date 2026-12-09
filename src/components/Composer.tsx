// Chat box like Claude's: rounded card, attachments on top, text field, then the + menu,
// thinking depth and send (or Talk when the box is empty).
// The + menu is a bottom sheet: Camera / Photos / Files tiles, then Paste and Talk.
// On the web you can also paste a screenshot or drag and drop files right into the chat.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { Attachment, Effort, ModelKey } from '@/lib/ask';
import { fromWebFile, MAX_TOTAL_BASE64, pasteFromClipboard, pickFiles, pickPhotos, takePhoto } from '@/lib/attach';
import { useTheme } from '@/lib/theme';
import { ModelPicker } from './ModelPicker';
import { DepthDial } from './DepthDial';
import { CameraIcon, ChevronIcon, ClipboardIcon, FileIcon, MicIcon, PhotosIcon, PlusIcon } from './Icons';

// The model menu only makes sense when people pick between paid models; the free engine picks for them.
const SHOW_MODEL_PICKER = process.env.EXPO_PUBLIC_MODEL_PICKER === '1';
const MAX_FILES = 6;

type Action = 'camera' | 'photos' | 'files' | 'paste' | 'voice';

export function Composer(props: {
  busy: boolean;
  model: ModelKey;
  effort: Effort;
  onPick: (m: ModelKey, e: Effort) => void;
  onSend: (text: string, attachments: Attachment[]) => void;
  /** Opens voice mode (shown when the box is empty, like ChatGPT). */
  onVoice?: () => void;
}) {
  const { theme } = useTheme();
  const [text, setText] = useState('');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [menu, setMenu] = useState(false);
  const [note, setNote] = useState('');
  const [dragging, setDragging] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const hasContent = text.trim().length > 0 || files.length > 0;
  const canSend = hasContent && !props.busy;
  const showVoice = !!props.onVoice && !props.busy && !hasContent;

  const send = () => {
    if (!canSend) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    props.onSend(text.trim(), files);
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
        if (got.text) setText((t) => (t ? `${t}${t.endsWith(' ') || t.endsWith('\n') ? '' : ' '}${got.text}` : got.text));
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

  // Web: paste a screenshot / file into the box, or drag and drop files anywhere on the chat.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const take = async (list: FileList | File[] | null | undefined) => {
      const all = Array.from(list ?? []);
      if (!all.length) return false;
      setNote('');
      const got: Attachment[] = [];
      for (const f of all.slice(0, MAX_FILES)) {
        try {
          const a = await fromWebFile(f);
          if (a) got.push(a);
        } catch (e) {
          setNote(e instanceof Error ? e.message : 'Could not add that file.');
        }
      }
      addFiles(got);
      return true;
    };
    const onPaste = (e: ClipboardEvent) => {
      const items = Array.from(e.clipboardData?.items ?? []).filter((i) => i.kind === 'file');
      if (!items.length) return; // plain text pastes normally
      e.preventDefault();
      take(items.map((i) => i.getAsFile()).filter(Boolean) as File[]);
    };
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    const onOver = (e: DragEvent) => { if (hasFiles(e)) { e.preventDefault(); setDragging(true); } };
    const onLeave = (e: DragEvent) => { if (!e.relatedTarget) setDragging(false); };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDragging(false);
      take(e.dataTransfer?.files);
    };
    window.addEventListener('paste', onPaste);
    window.addEventListener('dragover', onOver);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDrop);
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
    <View
      style={{
        backgroundColor: theme.surface, borderRadius: 22, borderWidth: 1, borderColor: dragging ? theme.accent : theme.border,
        paddingTop: 12, paddingHorizontal: 14, paddingBottom: 8,
      }}
    >
      {dragging ? <Text style={{ color: theme.accent, fontSize: 13, marginBottom: 6 }}>Drop to attach</Text> : null}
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
      <TextInput
        ref={input}
        value={text}
        onChangeText={setText}
        placeholder={files.length ? 'Ask about this…' : 'Ask Authentic'}
        placeholderTextColor={theme.muted}
        multiline
        contextMenuHidden={false}
        style={[{ color: theme.text, fontSize: 16, maxHeight: 160, minHeight: 24, paddingVertical: 4 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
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
          {SHOW_MODEL_PICKER ? <ModelPicker model={props.model} effort={props.effort} onChange={props.onPick} /> : (
            <DepthDial value={props.effort} onChange={(e) => props.onPick(props.model, e)} />
          )}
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
          accessibilityLabel="Send"
          onPress={send}
          style={{
            width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
            backgroundColor: canSend || props.busy ? theme.accent : theme.raised,
            borderWidth: 1, borderColor: canSend ? theme.accentRing : 'transparent',
          }}
        >
          {props.busy ? (
            <ActivityIndicator size="small" color={theme.onAccent} />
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
            </Text>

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
          </Pressable>
        </Pressable>
      </Modal>
    </View>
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
