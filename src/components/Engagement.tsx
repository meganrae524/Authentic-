// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Streak pill + progress ring for the Today tab, confetti on 3, 7 and 30 day streaks, and a soft green pulse
// when a mood is picked up. Flat matte green, no gloss. Everything stills when Reduce Motion is on.
import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/lib/theme';
import { NO_MOTOR, useReduceMotion, type Mood } from '@/lib/feel';
import { RING_STEPS, getEngagement, onEngagement, type Engagement } from '@/lib/engagement';

const PIECES = 26;

function Confetti({ run, color }: { run: number; color: string }) {
  const reduce = useReduceMotion();
  const [v] = useState(() => new Animated.Value(0));
  const [bits] = useState(() => Array.from({ length: PIECES }, (_, i) => ({ a: (i / PIECES) * Math.PI * 2 + Math.random() * 0.4, r: 50 + Math.random() * 70, s: 4 + Math.random() * 5, o: i % 3 })));
  useEffect(() => {
    if (!run || reduce) return;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 1300, useNativeDriver: true }).start();
  }, [run, reduce, v]);
  if (!run || reduce) return null;
  const tones = [color, '#C9D3B8', '#E9DDBF'];
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 14, left: 0, right: 0, alignItems: 'center' }}>
      {bits.map((b, i) => (
        <Animated.View key={i} style={{
          position: 'absolute', width: b.s, height: b.s, borderRadius: b.s / 3, backgroundColor: tones[b.o],
          opacity: v.interpolate({ inputRange: [0, 0.1, 0.8, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(b.a) * b.r] }) },
            { translateY: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, Math.sin(b.a) * b.r - 20, Math.sin(b.a) * b.r + 40] }) },
          ],
        }} />
      ))}
    </View>
  );
}

export function EngagementBar() {
  const { theme } = useTheme();
  const [e, setE] = useState<Engagement>(() => getEngagement());
  const [burst, setBurst] = useState(0);
  const [milestone, setMilestone] = useState<number | null>(null);
  useEffect(() => onEngagement((m) => {
    setE(getEngagement());
    if (m) { setMilestone(m); setBurst((n) => n + 1); }
  }), []);
  const size = 34, stroke = 4, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const frac = Math.min(1, e.steps / RING_STEPS);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}>
      <View accessible accessibilityLabel={`${e.steps} of ${RING_STEPS} steps today`} style={{ width: size, height: size }}>
        <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={theme.raised} strokeWidth={stroke} fill="none" />
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={theme.accent} strokeWidth={stroke} fill="none" strokeLinecap="round"
            strokeDasharray={`${c * frac} ${c}`} />
        </Svg>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>
          {e.streak > 0 ? `${e.streak}-day streak` : 'Start a streak today'}
        </Text>
        <Text style={{ color: theme.muted, fontSize: 12.5, marginTop: 1 }}>
          {milestone && burst ? `${milestone} days. Nice.` : e.steps >= RING_STEPS ? 'Ring closed. Well done.' : `${e.steps} of ${RING_STEPS} today. Message, finish an item, or check in.`}
        </Text>
      </View>
      <Confetti run={burst} color={theme.accent} />
    </View>
  );
}

/** One soft green pulse each time the mood read changes. A light haptic too, only where the device has a motor. */
export function MoodPulse({ mood }: { mood: Mood | null | undefined }) {
  const { theme } = useTheme();
  const reduce = useReduceMotion();
  const [v] = useState(() => new Animated.Value(0));
  const last = useRef<Mood | null | undefined>(mood);
  useEffect(() => {
    if (!mood || last.current === mood) { last.current = mood; return; }
    last.current = mood;
    if (!NO_MOTOR && Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (reduce) return;
    v.setValue(0.55);
    Animated.timing(v, { toValue: 0, duration: 1400, useNativeDriver: true }).start();
  }, [mood, reduce, v]);
  return (
    <Animated.View pointerEvents="none" style={{
      position: 'absolute', top: -60, left: '20%', right: '20%', height: 160, borderRadius: 80, backgroundColor: theme.accent, opacity: v,
      transform: [{ scaleX: v.interpolate({ inputRange: [0, 0.55], outputRange: [1.4, 1] }) }],
    }} />
  );
}
