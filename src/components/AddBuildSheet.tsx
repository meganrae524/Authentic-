// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// "Add to build list" (addbuild): type what you want changed in Authentic, tap Submit, and it lands on
// the build list. A short "Build request queued" confirmation shows, then the sheet closes itself.
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { addBuild } from '@/lib/buildList';
import { useTheme } from '@/lib/theme';
import { SANS } from '@/lib/type';
import { CheckIcon } from './Icons';

export function AddBuildSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { theme } = useTheme();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [queued, setQueued] = useState(false);

  const close = () => { onClose(); setTimeout(() => { setText(''); setError(''); setQueued(false); setBusy(false); }, 250); };
  const submit = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      await addBuild(text);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setQueued(true);
      setTimeout(close, 1400);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't add that.");
      setBusy(false);
    }
  };
  const ready = !!text.trim() && !busy;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }} onPress={close}>
          <Pressable style={{ backgroundColor: theme.raised, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 34, borderWidth: 1, borderColor: theme.border, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
            {queued ? (
              <View style={{ alignItems: 'center', paddingVertical: 22, gap: 10 }}>
                <CheckIcon size={28} color={theme.accent} />
                <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600', fontFamily: SANS }}>Build request queued</Text>
              </View>
            ) : (
              <>
                <Text style={{ color: theme.text, fontSize: 18, fontWeight: '700', fontFamily: SANS }}>Add to build list</Text>
                <Text style={{ color: theme.muted, fontSize: 14, fontFamily: SANS }}>What should change in Authentic? One thing per request works best.</Text>
                <TextInput value={text} onChangeText={setText} autoFocus multiline placeholder="e.g. Make the send button bigger"
                  placeholderTextColor={theme.muted} selectionColor={theme.accent}
                  style={[{ color: theme.text, fontSize: 16, minHeight: 90, maxHeight: 200, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 12, textAlignVertical: 'top', fontFamily: SANS, backgroundColor: theme.surface },
                    Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]} />
                {error ? <Text style={{ color: '#F0A3A3', fontSize: 13 }}>{error}</Text> : null}
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable onPress={close} accessibilityRole="button" style={{ flex: 1, alignItems: 'center', paddingVertical: 14, borderRadius: 999, borderWidth: 1, borderColor: theme.border }}>
                    <Text style={{ color: theme.soft, fontSize: 15, fontWeight: '600' }}>Cancel</Text>
                  </Pressable>
                  <Pressable onPress={submit} disabled={!ready} accessibilityRole="button" style={{ flex: 1, alignItems: 'center', paddingVertical: 14, borderRadius: 999, backgroundColor: ready ? theme.accent : theme.surface }}>
                    <Text style={{ color: ready ? theme.onAccent : theme.muted, fontSize: 15, fontWeight: '700' }}>{busy ? 'Adding…' : 'Submit'}</Text>
                  </Pressable>
                </View>
                <Text style={{ color: theme.muted, fontSize: 12, fontFamily: SANS }}>Tip: in any chat you can also type /addbuild and what you want.</Text>
              </>
            )}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
