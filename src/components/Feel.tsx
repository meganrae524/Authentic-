// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// The emotional layer's visuals: motion that feels alive, memory chips, "Did that land?",
// and a soft 7-day mood wave. Every color comes from the active theme; mood only tints it a little.
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, Text, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/lib/theme';
import { MISS_REASONS, sendFeedback, type MissReason, type MoodDay, type Tone } from '@/lib/moodData';
import { MOOD_DOT, MOOD_WORD, onCue, useReduceMotion, type Cue } from '@/lib/feel';
import { SANS } from '@/lib/type';

const loop = (v: Animated.Value, ms: number, delay = 0) => Animated.loop(Animated.sequence([
  Animated.delay(delay),
  Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.out(Easing.quad), useNativeDriver: true }),
  Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true }),
]));

/** "Listening": a slow breath (1.0 → 1.02, about a resting heart's pace) around whatever it wraps. */
export function Breathing({ active, children, style }: { active: boolean; children: ReactNode; style?: ViewStyle }) {
  const reduce = useReduceMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active || reduce) { Animated.timing(v, { toValue: 0, duration: 400, useNativeDriver: true }).start(); return; }
    const l = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    l.start();
    return () => l.stop();
  }, [active, reduce, v]);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.02] });
  return <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>;
}

/** "Thinking": a sonar ripple, like a thought forming in water. No spinner. */
export function Ripple({ size = 44, color }: { size?: number; color?: string }) {
  const { theme } = useTheme();
  const c = color ?? theme.accent;
  const reduce = useReduceMotion();
  const [rings] = useState(() => [new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)]);
  const [soft] = useState(() => new Animated.Value(0.25));
  useEffect(() => {
    // Reduce Motion: no expanding rings, but still a slow fade in place so "thinking" is visible.
    if (reduce) {
      const l = Animated.loop(Animated.sequence([
        Animated.timing(soft, { toValue: 0.8, duration: 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(soft, { toValue: 0.25, duration: 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]));
      l.start();
      return () => l.stop();
    }
    const ls = rings.map((r, i) => loop(r, 2400, i * 800));
    ls.forEach((l) => l.start());
    return () => ls.forEach((l) => l.stop());
  }, [rings, reduce, soft]);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
      {rings.map((r, i) => (
        <Animated.View key={i} style={{
          position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: c,
          backgroundColor: i === 0 ? `${c}14` : 'transparent',
          opacity: reduce ? (i === 0 ? soft : 0) : r.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.7, 0] }),
          transform: [{ scale: reduce ? 0.7 : r.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] }) }],
        }} />
      ))}
      <Animated.View style={{ width: size * 0.16, height: size * 0.16, borderRadius: size, backgroundColor: c, opacity: reduce ? soft : 0.85 }} />
    </View>
  );
}

/** Web stand-in for haptics: a soft ring that lights up around the composer on each keystroke and reply cue. */
export function PulseRing({ color, radius = 26 }: { color: string; radius?: number }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => onCue((c: Cue) => {
    v.stopAnimation();
    const hit = (to: number, ms: number) => Animated.timing(v, { toValue: to, duration: ms, useNativeDriver: true });
    if (c === 'tick') { v.setValue(0.5); hit(0, 220).start(); }
    else if (c === 'nod') { v.setValue(0.9); hit(0, 520).start(); }
    else if (c === 'grip') { v.setValue(1); Animated.sequence([hit(0.1, 140), hit(1, 1), hit(0, 420)]).start(); }
    else { v.setValue(1); hit(0, 1300).start(); }
  }), [v]);
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -2, left: -2, right: -2, bottom: -2, borderRadius: radius + 2, borderWidth: 2, borderColor: color, opacity: v }} />;
}

/** "Writing": a soft gradient that flows left to right, a stream of thought (instead of bouncing dots). */
export function FlowLine({ width = 72, color }: { width?: number; color?: string }) {
  const { theme } = useTheme();
  const c = color ?? theme.accent;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduce = useReduceMotion();
  const [x] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) return;
    const l = Animated.loop(Animated.timing(x, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }));
    l.start();
    return () => l.stop();
  }, [x, reduce]);
  const tx = x.interpolate({ inputRange: [0, 1], outputRange: [-width, width] });
  return (
    <View accessibilityLabel="Authentic is writing" style={{ width, height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: theme.raised, marginTop: 10 }}>
      <Animated.View style={{ width, height: 4, transform: [{ translateX: tx }] }}>
        <Svg width={width} height={4}>
          <Defs>
            <LinearGradient id={`flow${uid}`} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={c} stopOpacity={0} />
              <Stop offset="0.5" stopColor={c} stopOpacity={0.95} />
              <Stop offset="1" stopColor={c} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={4} fill={`url(#flow${uid})`} />
        </Svg>
      </Animated.View>
    </View>
  );
}

// ---------- Memory chips ----------
function MemoryGlyph({ category, color }: { category: string | null; color: string }) {
  const p = { stroke: color, strokeWidth: 1.6, fill: 'none' as const, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24">
      {category === 'emotional' || category === 'personality' ? (
        <Path {...p} d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
      ) : category === 'values' || category === 'build' ? (
        <Path {...p} d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />
      ) : category === 'communication' ? (
        <Path {...p} d="M5 5h14v10H9l-4 4z" />
      ) : (
        <Path {...p} d="M5 4.5h9a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3zM17 7.5h2V20" />
      )}
    </Svg>
  );
}

function ago(at: string | null) {
  if (!at) return '';
  const d = Math.round((Date.now() - new Date(at).getTime()) / 86400_000);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 7) return `${d} days ago`;
  if (d < 14) return 'last week';
  return new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Small see-through cards: "it actually remembers me". */
export function MemoryChips({ items }: { items: { text: string; category: string | null; at: string | null }[] }) {
  const { theme } = useTheme();
  if (!items?.length) return null;
  return (
    <View style={{ gap: 6, marginBottom: 10 }}>
      {items.map((m, i) => (
        <View key={i} accessibilityLabel={`Remembered: ${m.text}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', maxWidth: '92%', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 12, backgroundColor: theme.accentSoft, borderWidth: 1, borderColor: theme.border }}>
          <MemoryGlyph category={m.category} color={theme.accent} />
          <Text numberOfLines={1} style={{ color: theme.soft, fontFamily: SANS, fontSize: 12.5, flexShrink: 1 }}>{m.text}</Text>
          {m.at ? <Text numberOfLines={1} style={{ color: theme.muted, fontFamily: SANS, fontSize: 11.5, flexShrink: 0 }}>· {ago(m.at)}</Text> : null}
        </View>
      ))}
    </View>
  );
}

// ---------- "Did that land?" ----------
export function LandCheck({ tone }: { tone?: Tone }) {
  const { theme } = useTheme();
  const [step, setStep] = useState<'ask' | 'why' | 'done'>('ask');
  const pill = (label: string, onPress: () => void) => (
    <Pressable key={label} onPress={onPress} accessibilityRole="button" hitSlop={6}
      style={({ pressed }) => ({ paddingVertical: 5, paddingHorizontal: 11, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: pressed ? theme.raised : 'transparent' })}>
      <Text style={{ color: theme.soft, fontFamily: SANS, fontSize: 12.5 }}>{label}</Text>
    </Pressable>
  );
  if (step === 'done') return <Text style={{ color: theme.muted, fontFamily: SANS, fontSize: 12.5, marginTop: 4 }}>{"Got it. I'll remember what works for you."}</Text>;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
      <Text style={{ color: theme.muted, fontFamily: SANS, fontSize: 12.5, marginRight: 2 }}>{step === 'ask' ? 'Did that land?' : 'What was off?'}</Text>
      {step === 'ask' ? (
        <>
          {pill('Yes', () => { sendFeedback(tone, true); setStep('done'); })}
          {pill('Not quite', () => setStep('why'))}
        </>
      ) : MISS_REASONS.map((r) => pill(r.label, () => { sendFeedback(tone, false, r.key as MissReason); setStep('done'); }))}
    </View>
  );
}

// ---------- 7-day mood wave ----------
/** A watercolor-soft wave of the last week. Not a clinical chart: just your inner weather, made visible. */
export function MoodWave({ days, width = 320 }: { days: MoodDay[]; width?: number }) {
  const { theme } = useTheme();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const known = days.filter((d) => d.score != null);
  if (known.length < 2) return null;
  const h = 64, pad = 10;
  const step = (width - pad * 2) / (days.length - 1);
  // Fill gaps by carrying the nearest known day, so the line stays a gentle wave.
  const filled: number[] = [];
  for (const d of days) filled.push(d.score ?? filled[filled.length - 1] ?? known[0].score!);
  const ys = filled.map((v) => pad + (1 - (v + 1) / 2) * (h - pad * 2));
  const xs = days.map((_, i) => pad + i * step);
  let line = `M ${xs[0]} ${ys[0]}`;
  for (let i = 1; i < xs.length; i++) {
    const cx = (xs[i - 1] + xs[i]) / 2;
    line += ` C ${cx} ${ys[i - 1]}, ${cx} ${ys[i]}, ${xs[i]} ${ys[i]}`;
  }
  const area = `${line} L ${xs[xs.length - 1]} ${h} L ${xs[0]} ${h} Z`;
  const latest = [...days].reverse().find((d) => d.mood);
  return (
    <View style={{ alignItems: 'center', marginTop: 18 }} accessibilityLabel={`Your week's mood. Lately: ${latest?.mood ? MOOD_WORD[latest.mood] : 'calm'}`}>
      <Svg width={width} height={h}>
        <Defs>
          <LinearGradient id={`wash${uid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={theme.accent} stopOpacity={0.28} />
            <Stop offset="1" stopColor={theme.accent} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Path d={area} fill={`url(#wash${uid})`} />
        <Path d={line} stroke={theme.accent} strokeOpacity={0.55} strokeWidth={2} fill="none" strokeLinecap="round" />
        {days.map((d, i) => d.mood ? <Circle key={i} cx={xs[i]} cy={ys[i]} r={3.2} fill={MOOD_DOT[d.mood]} opacity={0.9} /> : null)}
      </Svg>
      <View style={{ flexDirection: 'row', width, justifyContent: 'space-between', paddingHorizontal: pad - 4 }}>
        {days.map((d, i) => <Text key={i} style={{ color: theme.muted, fontFamily: SANS, fontSize: 10.5, width: 10, textAlign: 'center' }}>{d.day}</Text>)}
      </View>
      <Text style={{ color: theme.muted, fontFamily: SANS, fontSize: 11.5, marginTop: 6 }}>
        Your week{latest?.mood ? ` · lately ${MOOD_WORD[latest.mood].toLowerCase()}` : ''}
      </Text>
    </View>
  );
}
