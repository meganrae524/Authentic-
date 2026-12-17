// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// How deep Authentic thinks: Deep · Deeper · Max, right in the chat box (only the chosen one shows its name).
// Each level really changes the answer (more reasoning, more thorough), and glows brighter as you go deeper.
import { Pressable, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { Effort } from '@/lib/ask';
import { useTheme } from '@/lib/theme';

export const DEPTHS: { key: Effort; name: string; hint: string }[] = [
  { key: 'high', name: 'Deep', hint: 'Thinks it through' },
  { key: 'xhigh', name: 'Deeper', hint: 'Sees more angles' },
  { key: 'max', name: 'Max', hint: "Everything it's got" },
];
export const depthLevel = (e: Effort) => Math.max(0, DEPTHS.findIndex((d) => d.key === e));

export function DepthDial({ value, onChange, disabled }: { value: Effort; onChange: (e: Effort) => void; disabled?: boolean }) {
  const { theme } = useTheme();
  const current = depthLevel(value);
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="How deep Authentic thinks"
      style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.raised, borderRadius: 18, padding: 3 }}
    >
      {DEPTHS.map((d, i) => {
        const on = i === current;
        return (
          <Pressable
            key={d.key}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${d.name}: ${d.hint}`}
            onPress={() => {
              if (on) return;
              Haptics.impactAsync(i === 2 ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              onChange(d.key);
            }}
            hitSlop={4}
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 5,
              paddingVertical: 6, paddingHorizontal: on ? 11 : 9, borderRadius: 15,
              backgroundColor: on ? theme.accent : 'transparent',
              // Deeper levels glow more.
              shadowColor: theme.accent, shadowOpacity: on ? 0.35 + i * 0.2 : 0, shadowRadius: on ? 6 + i * 5 : 0, shadowOffset: { width: 0, height: 0 },
            }}
          >
            {/* Depth marks: one, two or three */}
            <View style={{ flexDirection: 'row', gap: 2 }}>
              {[0, 1, 2].map((n) => (
                <View key={n} style={{
                  width: 4, height: 4 + n * 3, borderRadius: 2, alignSelf: 'flex-end',
                  backgroundColor: on ? theme.onAccent : theme.muted, opacity: n <= i ? 1 : 0.25,
                }} />
              ))}
            </View>
            {/* Only the chosen level spells out its name; the others are just their marks. */}
            {on ? <Text style={{ color: theme.onAccent, fontSize: 13, fontWeight: '700' }}>{d.name}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
