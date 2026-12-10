// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Authentic's "aura": a soft, living glow in the accent color.
// It breathes slowly at rest, and faster and brighter the deeper Authentic is thinking.
import { useEffect, useId, useState } from 'react';
import { Animated, Easing, View, type ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Stop, Circle } from 'react-native-svg';
import { useTheme } from '@/lib/theme';

export function Aura({ size = 240, level = 0, active = false, style }: {
  size?: number;
  /** 0 = Deep, 1 = Deeper, 2 = Max */
  level?: number;
  /** True while it's thinking or writing. */
  active?: boolean;
  style?: ViewStyle;
}) {
  const { theme } = useTheme();
  // Unique gradient ids, so several auras on one screen don't share colors by accident.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [breath] = useState(() => new Animated.Value(0));
  const [spin] = useState(() => new Animated.Value(0));

  // Slower and calmer at rest; quicker, bigger pulses when it's working harder.
  const period = active ? 1400 - level * 250 : 4200 - level * 700;
  useEffect(() => {
    breath.setValue(0);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breath, { toValue: 1, duration: period, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(breath, { toValue: 0, duration: period, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [breath, period]);
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: active ? 6000 : 18000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin, active]);

  const strength = 0.42 + level * 0.16 + (active ? 0.12 : 0);
  const scale = breath.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1 + level * 0.05 + (active ? 0.08 : 0)] });
  const opacity = breath.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const r = size / 2;

  return (
    <View pointerEvents="none" style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
      {/* Outer glow */}
      <Animated.View style={{ position: 'absolute', width: size, height: size, opacity, transform: [{ scale }] }}>
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id={`glow${uid}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={theme.accent} stopOpacity={strength} />
              <Stop offset="0.55" stopColor={theme.accent} stopOpacity={strength * 0.35} />
              <Stop offset="1" stopColor={theme.accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={r} cy={r} r={r} fill={`url(#glow${uid})`} />
        </Svg>
      </Animated.View>
      {/* A slowly orbiting second light, so it feels alive instead of flat */}
      <Animated.View style={{ position: 'absolute', width: size * 0.7, height: size * 0.7, transform: [{ rotate }] }}>
        <Svg width={size * 0.7} height={size * 0.7}>
          <Defs>
            <RadialGradient id={`orbit${uid}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={theme.text} stopOpacity={0.10 + level * 0.05} />
              <Stop offset="1" stopColor={theme.text} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={size * 0.48} cy={size * 0.2} r={size * 0.16} fill={`url(#orbit${uid})`} />
        </Svg>
      </Animated.View>
      {/* Core */}
      <Animated.View style={{ position: 'absolute', width: size * 0.22, height: size * 0.22, opacity, transform: [{ scale }] }}>
        <Svg width={size * 0.22} height={size * 0.22}>
          <Defs>
            <RadialGradient id={`core${uid}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={theme.accent} stopOpacity={0.55 + level * 0.15} />
              <Stop offset="1" stopColor={theme.accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={size * 0.11} cy={size * 0.11} r={size * 0.11} fill={`url(#core${uid})`} />
        </Svg>
      </Animated.View>
    </View>
  );
}
