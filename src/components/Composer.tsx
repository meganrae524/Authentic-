// Chat box like Claude's: rounded card, attachments on top, text field, then + menu, model picker
// and send (or Talk when the box is empty).
import { useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { Attachment, Effort, ModelKey } from '@/lib/ask';
import { MAX_TOTAL_BASE64, pickFiles, pickPhotos, takePhoto } from '@/lib/attach';
import { useTheme } from '@/lib/theme';
import { ModelPicker } from './ModelPicker';
import { DepthDial } from './DepthDial';

// The model menu only makes sense when people pick between paid models; the free engine picks for them.
const SHOW_MODEL_PICKER = process.env.EXPO_PUBLIC_MODEL_PICKER === '1';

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

  type How = 'camera' | 'photos' | 'files';
  const pending = useRef<How | null>(null);
  const launch = async (how: How) => {
    setNote('');
    try {
      const got = how === 'camera' ? await takePhoto() : how === 'photos' ? await pickPhotos() : await pickFiles();
      if (!got.length) return;
      setFiles((f) => {
        const next = [...f, ...got].slice(0, 6);
        let total = 0;
        const fit = next.filter((a) => (total += a.data.length) <= MAX_TOTAL_BASE64);
        if (fit.length < next.length) setNote('That\'s too much at once (about 20 MB max per message). Send some, then add the rest.');
        return fit;
      });
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not add that file.');
    }
  };
  // iOS can't open the camera or a picker while the menu is still closing, so wait until it has closed.
  const add = (how: How) => {
    pending.current = how;
    setMenu(false);
    // Backup in case the close event doesn't arrive (runs once either way).
    setTimeout(menuClosed, Platform.OS === 'ios' ? 900 : 300);
  };
  const menuClosed = () => {
    const how = pending.current;
    pending.current = null;
    if (how) launch(how);
  };

  const options: { key: 'camera' | 'photos' | 'files'; icon: string; label: string }[] = [
    ...(Platform.OS === 'web' ? [] : [{ key: 'camera' as const, icon: '📷', label: 'Camera' }]),
    { key: 'photos', icon: '🖼', label: 'Photos' },
    { key: 'files', icon: '📄', label: 'Files' },
  ];

  return (
    <View
      style={{
        backgroundColor: theme.surface, borderRadius: 22, borderWidth: 1, borderColor: theme.border,
        paddingTop: 12, paddingHorizontal: 14, paddingBottom: 8,
      }}
    >
      {files.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 8 }}>
          {files.map((f, i) => (
            <View key={`${f.name}${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: theme.raised, borderRadius: 12, padding: 6, paddingRight: 8, borderWidth: 1, borderColor: theme.border }}>
              {f.type.startsWith('image/') && f.uri ? (
                <Image source={{ uri: f.uri }} style={{ width: 34, height: 34, borderRadius: 8 }} />
              ) : (
                <Text style={{ fontSize: 20 }}>📄</Text>
              )}
              <Text numberOfLines={1} style={{ color: theme.text, fontSize: 13, maxWidth: 120 }}>{f.name}</Text>
              <Pressable onPress={() => setFiles((all) => all.filter((_, j) => j !== i))} hitSlop={8} accessibilityLabel={`Remove ${f.name}`}>
                <Text style={{ color: theme.muted, fontSize: 15 }}>✕</Text>
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : null}
      {note ? <Text style={{ color: '#F0A3A3', fontSize: 13, marginBottom: 6 }}>{note}</Text> : null}
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={files.length ? 'Ask about this…' : 'Ask Authentic'}
        placeholderTextColor={theme.muted}
        multiline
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
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: -4 }}>
          <Pressable
            onPress={() => { Haptics.selectionAsync().catch(() => {}); setMenu(true); }}
            accessibilityRole="button" accessibilityLabel="Add photos or files" hitSlop={6}
            style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border }}>
            <Text style={{ color: theme.text, fontSize: 20, marginTop: -2 }}>+</Text>
          </Pressable>
          {SHOW_MODEL_PICKER ? <ModelPicker model={props.model} effort={props.effort} onChange={props.onPick} /> : (
            <View style={{ marginLeft: 6 }}><DepthDial value={props.effort} onChange={(e) => props.onPick(props.model, e)} /></View>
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

      {/* + menu, like Claude's */}
      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)} onDismiss={menuClosed}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' }} onPress={() => setMenu(false)}>
          <View style={{ margin: 16, marginBottom: 110, alignSelf: 'flex-start', minWidth: 240, backgroundColor: theme.raised, borderRadius: 22, paddingVertical: 8, borderWidth: 1, borderColor: theme.border }}>
            {options.map((o) => (
              <Pressable key={o.key} onPress={() => add(o.key)} accessibilityRole="button"
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 20, backgroundColor: pressed ? theme.surface : 'transparent' })}>
                <Text style={{ fontSize: 20 }}>{o.icon}</Text>
                <Text style={{ color: theme.text, fontSize: 17 }}>{o.label}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}
