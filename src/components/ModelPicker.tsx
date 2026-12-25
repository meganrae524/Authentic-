// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Model picker: tap the model name in the chat box → sheet slides up
// with models (Quick, Smart, Deep, Deepest) and thinking depth (Deep, Deeper, Max).
import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { EFFORT_OPTIONS, MODEL_OPTIONS, type Effort, type ModelKey } from '@/lib/ask';
import { savePick } from '@/lib/pickStore';
import { useTheme } from '@/lib/theme';

export function ModelPicker(props: { model: ModelKey; effort: Effort; onChange: (m: ModelKey, e: Effort) => void }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const current = MODEL_OPTIONS.find((m) => m.key === props.model) ?? MODEL_OPTIONS[1];
  const depth = EFFORT_OPTIONS.find((e) => e.key === props.effort) ?? EFFORT_OPTIONS[0];

  const pick = (m: ModelKey, e: Effort) => {
    Haptics.selectionAsync().catch(() => {});
    savePick(m, e);
    props.onChange(m, e);
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Model: ${current.name}, thinking ${depth.name}`}
        onPress={() => setOpen(true)}
        hitSlop={8}
        style={({ pressed }) => ({
          flexDirection: 'row', alignItems: 'center', gap: 4,
          paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999,
          backgroundColor: pressed ? theme.raised : 'transparent',
        })}
      >
        <Text style={{ color: theme.soft, fontSize: 14, fontWeight: '500' }}>{current.name}</Text>
        {depth.key !== 'high' && (
          <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '600' }}>{depth.name}</Text>
        )}
        <Text style={{ color: theme.muted, fontSize: 11 }}>▾</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }} onPress={() => setOpen(false)} />
        <View
          style={{
            backgroundColor: theme.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
            paddingTop: 10, paddingHorizontal: 16, paddingBottom: insets.bottom + 16,
            borderTopWidth: 1, borderColor: theme.border,
          }}
        >
          <View style={{ alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: theme.muted, opacity: 0.5, marginBottom: 14 }} />
          <Text style={{ color: theme.muted, fontSize: 13, marginBottom: 8, marginLeft: 4 }}>Model</Text>

          {MODEL_OPTIONS.map((m) => {
            const on = m.key === props.model;
            return (
              <Pressable
                key={m.key}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => pick(m.key, props.effort)}
                style={({ pressed }) => ({
                  flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 14, marginBottom: 6,
                  backgroundColor: on ? theme.accentSoft : pressed ? theme.raised : 'transparent',
                })}
              >
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>{m.name}</Text>
                    {m.badge && (
                      <View style={{ backgroundColor: theme.accent, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, borderWidth: 1, borderColor: theme.accentRing }}>
                        <Text style={{ color: theme.onAccent, fontSize: 11, fontWeight: '700' }}>{m.badge}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={{ color: theme.muted, fontSize: 13, marginTop: 2 }}>{m.desc}</Text>
                </View>
                {on && <Text style={{ color: theme.accent, fontSize: 18, fontWeight: '700' }}>✓</Text>}
              </Pressable>
            );
          })}

          <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 12 }} />
          <Text style={{ color: theme.muted, fontSize: 13, marginBottom: 8, marginLeft: 4 }}>Thinking</Text>
          <View style={{ flexDirection: 'row', backgroundColor: theme.bg, borderRadius: 12, padding: 4, gap: 4 }}>
            {EFFORT_OPTIONS.map((e) => {
              const on = e.key === props.effort;
              return (
                <Pressable
                  key={e.key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => pick(props.model, e.key)}
                  style={{
                    flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center',
                    backgroundColor: on ? theme.accent : 'transparent',
                    borderWidth: on ? 1 : 0, borderColor: theme.accentRing,
                  }}
                >
                  <Text style={{ color: on ? theme.onAccent : theme.soft, fontWeight: '600', fontSize: 14 }}>{e.name}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={{ color: theme.muted, fontSize: 13, marginTop: 8, marginLeft: 4 }}>{depth.desc}</Text>
          <Text style={{ color: theme.muted, fontSize: 12, marginTop: 12, marginLeft: 4, lineHeight: 17 }}>
            If your plan doesn&apos;t include a pick, Authentic answers with the best one it does, so you&apos;re never stuck.
          </Text>
        </View>
      </Modal>
    </>
  );
}
