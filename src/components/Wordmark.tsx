// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// The "Authentic" logo, drawn the same way as the app icon:
// spaced-out serif capitals in the accent color with a short rounded line underneath.
import { Platform, Text, View } from 'react-native';
import { useTheme } from '@/lib/theme';

const SERIF = Platform.select({
  web: 'PlayfairDisplay_700Bold, "Playfair Display", Didot, "Bodoni 72", Georgia, serif',
  default: 'PlayfairDisplay_700Bold',
});

export function Wordmark({ size = 26, center = false, color, line }: { size?: number; center?: boolean; color?: string; line?: string }) {
  const { theme } = useTheme();
  const letters = size * 0.72;
  return (
    <View style={{ alignItems: 'center', alignSelf: center ? 'center' : 'flex-start' }}>
      {/* Flat matte mark: no gradient, no shadow, no gloss */}
      <View
        style={{
          width: letters * 1.5, height: letters * 1.5, borderRadius: letters * 0.42,
          backgroundColor: color ?? theme.accent,
          alignItems: 'center', justifyContent: 'center', marginBottom: letters * 0.3,
        }}>
        <Text style={{ color: theme.bg, fontFamily: SERIF, fontSize: letters * 0.95, lineHeight: letters * 1.2 }}>A</Text>
      </View>
      <Text
        accessibilityRole="header"
        accessibilityLabel="Authentic"
        style={{
          color: color ?? theme.accent,
          fontFamily: SERIF,
          fontSize: letters,
          lineHeight: letters * 1.2,
          letterSpacing: letters * 0.16,
          // letterSpacing adds space after the last letter too; this keeps it visually centered.
          marginRight: -letters * 0.16,
        }}>
        AUTHENTIC
      </Text>
      <View
        style={{
          marginTop: letters * 0.28,
          width: letters * 2.9,
          height: Math.max(2, letters * 0.1),
          borderRadius: 999,
          backgroundColor: line ?? theme.logoLine,
        }}
      />
    </View>
  );
}
