// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// The "Authentic" logo, drawn the same way as the app icon:
// spaced-out serif capitals in the accent color with a short rounded line underneath.
// The letters are ALWAYS the theme's accent (pink on Olive + baby pink), never white or cream,
// and lit by the Glow setting (Settings → Glow).
import { useId } from 'react';
import { Platform, Text, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { useTheme } from '@/lib/theme';

const SERIF = Platform.select({
  web: 'PlayfairDisplay_700Bold, "Playfair Display", Didot, "Bodoni 72", Georgia, serif',
  default: 'PlayfairDisplay_700Bold',
});

export function Wordmark({ size = 26, center = false }: { size?: number; center?: boolean }) {
  const { theme, glow } = useTheme();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const letters = size * 0.72;
  const up = glow === 'glowUp';
  const w = letters * 12, h = letters * 4.4;
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', alignSelf: center ? 'center' : 'flex-start' }}>
      {glow !== 'off' ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: '50%', width: w, height: h, marginLeft: -w / 2, marginTop: -h / 2 }}>
          <Svg width={w} height={h}>
            <Defs>
              <RadialGradient id={`wm${id}`} cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={theme.accent} stopOpacity={up ? 0.26 : 0.16} />
                <Stop offset="0.5" stopColor={theme.accent} stopOpacity={up ? 0.13 : 0.06} />
                <Stop offset="1" stopColor={theme.accent} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill={`url(#wm${id})`} />
          </Svg>
        </View>
      ) : null}
      <Text
        accessibilityRole="header"
        accessibilityLabel="Authentic"
        style={{
          color: theme.accent,
          fontFamily: SERIF,
          fontSize: letters,
          lineHeight: letters * 1.2,
          letterSpacing: letters * 0.16,
          // letterSpacing adds space after the last letter too; this keeps it visually centered.
          marginRight: -letters * 0.16,
          ...(glow !== 'off' ? {
            textShadowColor: theme.accent + (up ? 'D9' : '80'),
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: letters * (up ? 0.8 : 0.5),
          } : null),
        }}>
        AUTHENTIC
      </Text>
      <View
        style={{
          marginTop: letters * 0.28,
          width: letters * 2.9,
          height: Math.max(2, letters * 0.1),
          borderRadius: 999,
          backgroundColor: theme.logoLine,
        }}
      />
    </View>
  );
}
