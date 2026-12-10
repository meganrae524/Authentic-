// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Shared pieces for Authentic's calm screens: no boxes, small accent labels, quiet rows.
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { SANS } from '@/lib/type';

/** Small gold section label, like the headings in answers. */
export function Label({ children, right, onRight }: { children: string; right?: string; onRight?: () => void }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
      <Text style={{ color: theme.accent, fontFamily: SANS, fontSize: 12, fontWeight: '700', letterSpacing: 1.4, textTransform: 'uppercase' }}>{children}</Text>
      {right ? (
        onRight ? (
          <Pressable onPress={onRight} hitSlop={10}><Text style={{ color: theme.accent, fontSize: 14, fontWeight: '600' }}>{right}</Text></Pressable>
        ) : (
          <Text style={{ color: theme.muted, fontSize: 13 }}>{right}</Text>
        )
      ) : null}
    </View>
  );
}

export function Hairline() {
  const { theme } = useTheme();
  return <View style={{ height: 1, backgroundColor: theme.border }} />;
}

/** A quiet "+ Add …" line that opens a form when tapped. */
export function AddLine({ label, onPress }: { label: string; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: theme.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: theme.accent, fontSize: 15, lineHeight: 17, fontWeight: '600' }}>+</Text>
      </View>
      <Text style={{ color: theme.muted, fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

/** "Are you sure?" that works on iPhone and the web. */
export function confirm(title: string, action: string, go: () => void) {
  if (Platform.OS === 'web') { if (globalThis.confirm?.(title)) go(); return; }
  Alert.alert(title, undefined, [{ text: 'Cancel', style: 'cancel' }, { text: action, style: 'destructive', onPress: go }]);
}
