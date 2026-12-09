// Chat box like Claude's: rounded card, text field on top, model picker + send button below.
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { Effort, ModelKey } from '@/lib/ask';
import { useTheme } from '@/lib/theme';
import { ModelPicker } from './ModelPicker';

export function Composer(props: {
  busy: boolean;
  model: ModelKey;
  effort: Effort;
  onPick: (m: ModelKey, e: Effort) => void;
  onSend: (text: string) => void;
  /** Opens voice mode (shown when the box is empty, like ChatGPT). */
  onVoice?: () => void;
}) {
  const { theme } = useTheme();
  const [text, setText] = useState('');
  const canSend = text.trim().length > 0 && !props.busy;
  const showVoice = !!props.onVoice && !props.busy && text.trim().length === 0;

  const send = () => {
    if (!canSend) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    props.onSend(text.trim());
    setText('');
  };

  return (
    <View
      style={{
        backgroundColor: theme.surface, borderRadius: 22, borderWidth: 1, borderColor: theme.border,
        paddingTop: 12, paddingHorizontal: 14, paddingBottom: 8,
      }}
    >
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Ask Authentic"
        placeholderTextColor={theme.muted}
        multiline
        style={{ color: theme.text, fontSize: 16, maxHeight: 160, minHeight: 24, paddingVertical: 4 }}
        selectionColor={theme.accent}
        onSubmitEditing={send}
        submitBehavior="blurAndSubmit"
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
        <View style={{ marginLeft: -10 }}>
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
    </View>
  );
}
