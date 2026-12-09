// Chat box like Claude's: rounded card, attachments on top, text field, then + menu, model picker
// and send (or Talk when the box is empty).
import { useState } from 'react';
import { ActivityIndicator, Image, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { Attachment, Effort, ModelKey } from '@/lib/ask';
import { pickFiles, pickPhotos, takePhoto } from '@/lib/attach';
import { useTheme } from '@/lib/theme';
import { ModelPicker } from './ModelPicker';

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

  const add = async (how: 'camera' | 'photos' | 'files') => {
    setMenu(false);
    setNote('');
    try {
      const got = how === 'camera' ? await takePhoto() : how === 'photos' ? await pickPhotos() : await pickFiles();
      if (got.length) setFiles((f) => [...f, ...got].slice(0, 6));
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not add that file.');
    }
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
        style={{ color: theme.text, fontSize: 16, maxHeight: 160, minHeight: 24, paddingVertical: 4 }}
        selectionColor={theme.accent}
        onSubmitEditing={send}
        submitBehavior="blurAndSubmit"
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: -4 }}>
          <Pressable
            onPress={() => { Haptics.selectionAsync().catch(() => {}); setMenu(true); }}
            accessibilityRole="button" accessibilityLabel="Add photos or files" hitSlop={6}
            style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border }}>
            <Text style={{ color: theme.text, fontSize: 20, marginTop: -2 }}>+</Text>
          </Pressable>
          <ModelPicker model={props.model} effort={props.effort} onChange={props.onPick} />
        </View>
        {showVoice ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Talk to Authentic"
            onPress={() => { Haptics.selectionAsync().catch(() => {}); props.onVoice?.(); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: theme.accent, borderWidth: 1, borderColor: theme.accentRing }}
          >
            <Text style={{ color: theme.onAccent, fontSize: 15, fontWeight: '700' }}>{'❘❙❘'}</Text>
            <Text style={{ color: theme.onAccent, fontSize: 14, fontWeight: '600' }}>Talk</Text>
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
      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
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
