// The warm backdrop behind every screen: a soft glow at the top that fades into a deeper base,
// so screens feel lit and layered instead of flat. Purely decorative, never catches touches.
import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/lib/theme';

// Gradient ids must be unique on the page (on the web, a hidden screen's gradient with the
// same id would otherwise be used and draw nothing).
const useSvgId = () => useId().replace(/[^a-zA-Z0-9_-]/g, '');

export function Backdrop() {
  const { theme } = useTheme();
  const id = useSvgId();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`bd-base${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={theme.bg} />
            <Stop offset="1" stopColor={theme.deep} />
          </LinearGradient>
          <RadialGradient id={`bd-glow${id}`} cx="50%" cy="0%" rx="85%" ry="55%" fx="50%" fy="0%">
            <Stop offset="0" stopColor={theme.glow} stopOpacity="0.95" />
            <Stop offset="1" stopColor={theme.glow} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={`bd-gold${id}`} cx="100%" cy="100%" rx="70%" ry="40%" fx="100%" fy="100%">
            <Stop offset="0" stopColor={theme.accent} stopOpacity="0.07" />
            <Stop offset="1" stopColor={theme.accent} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#bd-base${id})`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#bd-glow${id})`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#bd-gold${id})`} />
      </Svg>
    </View>
  );
}

/** A gradient fill for primary buttons: lighter accent at the top, deeper at the bottom. */
export function AccentFill({ radius = 14 }: { radius?: number }) {
  const { theme } = useTheme();
  const id = useSvgId();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`af${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={theme.accentHi} />
            <Stop offset="1" stopColor={theme.accentLo} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#af${id})`} />
      </Svg>
    </View>
  );
}
