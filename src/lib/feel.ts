// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Authentic's emotional layer ("feel"): reads the mood of each message on the device,
// shapes motion, type and haptics around it, and learns which tone lands.
//
// Private by design:
//   - The mood read runs on this device. Only a one-word label (calm / stressed / excited / low)
//     and a 1-3 strength ever leave it, never the words that led to it.
//   - Settings → "Read my mood" turns all of it off; "Clear mood history" deletes it.
//
// iPhone: the App Store build is mid-review, so on iOS this whole layer stays off unless the
// build sets EXPO_PUBLIC_FEEL_IOS=1. Web (and Android) get it now.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import 'expo-sqlite/localStorage/install';

/** iPad: no Taptic Engine (expo-haptics does nothing), and the feel layer is on here even when the build flag is off. */
export const IS_PAD = Platform.OS === 'ios' && Platform.isPad === true;
export const FEEL = Platform.OS !== 'ios' || IS_PAD || process.env.EXPO_PUBLIC_FEEL_IOS === '1';

// ---------- Settings (on this device) ----------
function read<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw == null ? fallback : (JSON.parse(raw) as T); } catch { return fallback; }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}

export const feelPrefs = {
  /** Read the mood of each message and adapt to it (on by default, one tap to turn off). */
  moodRead: () => FEEL && read<boolean>('authentic.feel.mood', true),
  setMoodRead: (on: boolean) => write('authentic.feel.mood', on),
  /** Mood-ring header: the chat's top bar softly takes on the mood (on by default). */
  moodRing: () => FEEL && read<boolean>('authentic.feel.ring', true),
  setMoodRing: (on: boolean) => write('authentic.feel.ring', on),
  /** Soft haptics on replies (iPhone). */
  haptics: () => FEEL && read<boolean>('authentic.feel.haptics', true),
  setHaptics: (on: boolean) => write('authentic.feel.haptics', on),
  /** Web only: a soft tick sound with each keystroke and reply cue (off by default; desktops have no haptics). */
  sound: () => FEEL && read<boolean>('authentic.feel.sound', false),
  setSound: (on: boolean) => write('authentic.feel.sound', on),
  /** How it talks to you: Auto (reads you), Sweet, or Straight talk. */
  voiceStyle: () => read<VoiceStyle>('authentic.feel.voice', 'auto'),
  setVoiceStyle: (v: VoiceStyle) => write('authentic.feel.voice', v),
};

export type VoiceStyle = 'auto' | 'sweet' | 'straight';
export const VOICE_STYLES: { key: VoiceStyle; label: string; hint: string }[] = [
  { key: 'auto', label: 'Auto', hint: 'Reads you and picks' },
  { key: 'sweet', label: 'Sweet', hint: 'Warm, gentle, encouraging' },
  { key: 'straight', label: 'Straight talk', hint: 'Direct, no cushioning' },
];

// ---------- Mood read ----------
export type Mood = 'calm' | 'stressed' | 'excited' | 'low';
export type MoodRead = { mood: Mood; strength: 1 | 2 | 3 };

const WORDS: Record<Exclude<Mood, 'calm'>, RegExp[]> = {
  stressed: [
    /\b(stress(ed|ful)?|anxious|anxiety|panic(king)?|overwhelm(ed|ing)?|freak(ing)? out|on edge|can'?t (breathe|sleep|deal|handle|keep up)|too much|deadline|behind on|so much to do|pressure|worried|worry|scared|nervous|tense|losing my mind|spiral(ing)?|burn(ed|t)? out|exhausted|drowning)\b/i,
    /\b(fuck(ing)?|shit|wtf|ugh+|omg)\b/i,
    /\b(angry|pissed|furious|mad at|fed up|frustrat(ed|ing)|annoyed|hate (this|that|it|when))\b/i,
  ],
  low: [
    /\b(sad|down|depressed|lonely|alone|empty|numb|hopeless|worthless|tired of|give up|crying|cried|hurt(s|ing)?|heartbroken|miss (him|her|them)|lost|grief|griev(e|ing)|disappointed|not enough|failure|failing|stuck|unmotivated|what'?s the point)\b/i,
    /\b(i can'?t do this|nothing (works|matters)|no one (cares|gets it))\b/i,
  ],
  excited: [
    /\b(excited|amazing|awesome|incredible|so happy|love (this|it)|can'?t wait|let'?s go|hell yes|yay|finally|we did it|i did it|nailed|killed it|crushed it|thrilled|stoked|pumped|obsessed|great news|got the (job|offer|deal))\b/i,
  ],
};

/** A small, on-device read of how a message feels. Never leaves the device as text. */
export function readMood(text: string): MoodRead {
  const t = (text || '').trim();
  if (!t) return { mood: 'calm', strength: 1 };
  const count = (list: RegExp[]) => list.reduce((n, re) => n + (t.match(new RegExp(re.source, 'gi'))?.length ?? 0), 0);
  const score = { stressed: count(WORDS.stressed), low: count(WORDS.low), excited: count(WORDS.excited) };
  // How it's written says a lot too: shouting, stacked punctuation, run-on venting.
  const letters = t.replace(/[^a-z]/gi, '');
  const caps = letters.length > 12 ? letters.replace(/[^A-Z]/g, '').length / letters.length : 0;
  const bangs = (t.match(/!/g) ?? []).length;
  const qs = (t.match(/\?{2,}/g) ?? []).length;
  if (caps > 0.6) score.stressed += 1.5;
  if (qs) score.stressed += 0.5;
  if (bangs >= 2 && score.excited >= score.stressed) score.excited += 1;
  if (t.length > 400 && score.stressed + score.low > 0) score.stressed += 0.5; // a long vent
  if (/(\.\.\.|…)\s*$/.test(t) || /:\(|😢|😭|💔/.test(t)) score.low += 1;
  if (/🎉|🔥|🥳|😍|🙌/.test(t)) score.excited += 1;
  if (/😩|😤|😡|🤯|😰/.test(t)) score.stressed += 1;

  const [mood, value] = (Object.entries(score) as [Exclude<Mood, 'calm'>, number][]).sort((a, b) => b[1] - a[1])[0];
  if (value < 1) return { mood: 'calm', strength: 1 };
  return { mood, strength: value >= 3 ? 3 : value >= 2 ? 2 : 1 };
}

// ---------- Tone memory: smooth over the last 3 reads so the tone never flips abruptly ----------
const WEIGHTS = [0.55, 0.28, 0.17]; // this message, the one before, the one before that
type Stamped = { r: MoodRead; t: number };

/** Blends this read with the last two, so one calm line in the middle of a hard day doesn't snap it back. */
export function smoothMood(now: MoodRead): MoodRead {
  // Older than 2 hours doesn't count: that's a new moment.
  const kept = read<Stamped[]>('authentic.feel.recent', []).filter((x) => Date.now() - x.t < 2 * 3600_000);
  const list: Stamped[] = [{ r: now, t: Date.now() }, ...kept].slice(0, 3);
  write('authentic.feel.recent', list);
  const recent = list.map((x) => x.r);
  const score: Record<Mood, number> = { calm: 0, stressed: 0, excited: 0, low: 0 };
  recent.forEach((r, i) => { score[r.mood] += WEIGHTS[i] * (r.mood === 'calm' ? 1.5 : r.strength); });
  const [mood] = (Object.entries(score) as [Mood, number][]).sort((a, b) => b[1] - a[1])[0];
  if (mood === now.mood) return now;
  // Easing out of a mood: keep it, but softer.
  return { mood, strength: 1 };
}

// ---------- Mood colors: a quiet tint inside the active theme, never a new palette ----------
// Slate (grounding) for stress, soft gold when excited, dusk for low. Calm keeps the theme exactly.
const MOOD_HUE: Record<Mood, string | null> = { calm: null, stressed: '#7E93A8', excited: '#D9C08A', low: '#9C93AE' };
export const MOOD_DOT: Record<Mood, string> = { calm: '#A9B79A', stressed: '#7E93A8', excited: '#D9C08A', low: '#9C93AE' };
export const MOOD_WORD: Record<Mood, string> = { calm: 'Calm', stressed: 'Stressed', excited: 'Lit up', low: 'Low' };

/** The theme's accent, nudged a little toward the mood (about a quarter of the way). */
export function moodTint(accent: string, mood: Mood | null | undefined, amount = 0.25): string {
  const hue = mood ? MOOD_HUE[mood] : null;
  if (!hue || !/^#[0-9a-f]{6}$/i.test(accent)) return accent;
  const a = parseInt(accent.slice(1), 16), b = parseInt(hue.slice(1), 16);
  const mix = (sh: number) => Math.round(((a >> sh) & 255) * (1 - amount) + ((b >> sh) & 255) * amount);
  return `#${((mix(16) << 16) | (mix(8) << 8) | mix(0)).toString(16).padStart(6, '0')}`;
}

// ---------- Haptics: the "touch" of a reply ----------
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isWeb = Platform.OS === 'web';
/** Devices with no haptic motor (web, iPad) get the visual pulse cue instead. */
export const NO_MOTOR = isWeb || IS_PAD;
const can = () => !NO_MOTOR && feelPrefs.haptics();

// Desktop web has no haptic motor, so the same moments get a visual pulse on the composer
// (and, if turned on in Settings, a soft sound). Phones with a vibration motor in the browser buzz too.
export type Cue = 'tick' | 'nod' | 'grip' | 'exhale';
const cueListeners = new Set<(c: Cue) => void>();
export function onCue(fn: (c: Cue) => void) { cueListeners.add(fn); return () => { cueListeners.delete(fn); }; }

let audio: AudioContext | null = null;
function blip(freq: number, ms: number, vol: number) {
  try {
    const g = globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const AC = g.AudioContext ?? g.webkitAudioContext;
    if (!AC) return;
    audio = audio ?? new AC();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const o = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime;
    o.type = 'sine'; o.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    o.connect(gain); gain.connect(audio.destination);
    o.start(t); o.stop(t + ms / 1000);
  } catch { /* ignore */ }
}
const CUE_TONE: Record<Cue, [number, number, number]> = { tick: [1100, 22, 0.015], nod: [660, 120, 0.03], grip: [440, 140, 0.04], exhale: [330, 500, 0.025] };
function webCue(c: Cue) {
  if (!NO_MOTOR || !FEEL || !feelPrefs.haptics()) return;
  cueListeners.forEach((l) => l(c));
  if (feelPrefs.sound()) { const [f, ms, v] = CUE_TONE[c]; blip(f, ms, v); }
  try {
    const nav = (globalThis as { navigator?: { vibrate?: (p: number | number[]) => boolean } }).navigator;
    nav?.vibrate?.(c === 'tick' ? 6 : c === 'nod' ? 12 : c === 'grip' ? [18, 60, 18] : [20, 40, 14, 60, 8]);
  } catch { /* ignore */ }
}

let lastTick = 0;
/** A tiny tick while you type: haptic on phones, a composer pulse (and optional sound) on the web. */
export function typeTick() {
  const now = Date.now();
  if (now - lastTick < 70) return;
  lastTick = now;
  if (NO_MOTOR) { webCue('tick'); return; }
  if (can()) Haptics.selectionAsync().catch(() => {});
}

export const touch = {
  /** A gentle nod: one soft tick when it meets you where you are. */
  nod: () => { if (NO_MOTOR) webCue('nod'); else if (can()) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {}); },
  /** A firmer double-tap: this part matters. */
  grip: async () => {
    if (NO_MOTOR) { webCue('grip'); return; }
    if (!can()) return;
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid).catch(() => {});
    await wait(140);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid).catch(() => {});
  },
  /** A slow exhale: soft taps that fade out over about a second. */
  exhale: async () => {
    if (NO_MOTOR) { webCue('exhale'); return; }
    if (!can()) return;
    const steps = [Haptics.ImpactFeedbackStyle.Medium, Haptics.ImpactFeedbackStyle.Soft, Haptics.ImpactFeedbackStyle.Soft, Haptics.ImpactFeedbackStyle.Light, Haptics.ImpactFeedbackStyle.Light];
    for (const [i, s] of steps.entries()) { await Haptics.impactAsync(s).catch(() => {}); await wait(120 + i * 60); }
  },
};

const VALIDATES = /^(\W{0,3})(that (sounds|is|'s)|that's|ugh|oof|i hear you|i get (it|that)|makes (total )?sense|of course you|no wonder|you're not (crazy|wrong|alone)|that (would|must)|honestly,? that)/i;
const HARD_TRUTH = /\b(hard truth|real talk|i('m| am) going to be (straight|honest|real)|i have to be honest|to be straight with you|you deserve to be paid|that'?s a boundary|hold (the|that) boundary|you need to (stop|say no|ask)|don'?t (let|give in))\b/i;

/** Picks the haptic that fits a finished reply, from how they came in and how it answered. */
export function touchFor(reply: string, read: MoodRead | null, userText: string) {
  if (!NO_MOTOR && !can()) return;
  if (HARD_TRUTH.test(reply.slice(0, 1200))) { touch.grip(); return; }
  const heavy = read && (read.mood === 'stressed' || read.mood === 'low');
  if (heavy && userText.length > 280) { touch.exhale(); return; }
  if (VALIDATES.test(reply.trim())) { touch.nod(); return; }
}

// ---------- Motion respects the system "Reduce Motion" setting ----------
export function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}
