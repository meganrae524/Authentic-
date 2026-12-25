// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Mood-ring header: the top bar of the chat gently takes on the mood the feel layer already reads
// (src/lib/feel.ts). No second detector. Three states, all quiet tints inside the active theme.
//
//   calm     soft theme-accent tint (baby pink in the default theme). Shown when the read is
//            stressed or low: the bar softens and soothes instead of mirroring the stress.
//   focused  the plain olive surface (steady, the default; also a calm / neutral read).
//   excited  a warmer, golden tint.
//
// Tints stay dark enough that the logo keeps its own accent color (pink) in every mood.
//
// Text on the bar is always checked against WCAG AA (4.5:1) and flips light/dark if it must.
import type { Mood } from '@/lib/feel';
import type { Theme } from '@/lib/theme';

export type RingState = 'calm' | 'focused' | 'excited';
export const RING_ORDER: RingState[] = ['calm', 'focused', 'excited'];
export const RING_MS = 300;

/** Maps the existing smoothed mood read onto the three bar states. */
export function ringState(mood: Mood | null | undefined): RingState {
  if (mood === 'excited') return 'excited';
  if (mood === 'stressed' || mood === 'low') return 'calm';
  return 'focused';
}

const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return toHex(x.map((v, i) => v * (1 - t) + y[i] * t)); };

/** WCAG relative luminance and contrast ratio. */
export function contrast(a: string, b: string): number {
  const lum = (h: string) => {
    const [r, g, bl] = rgb(h).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

const DARK = '#1E2518';
const LIGHT = '#F3EFE6';
const hexOk = (c: string) => /^#[0-9a-f]{6}$/i.test(c);

/** Best-contrast ink for a background; prefers the theme's own color when it already passes AA. */
function ink(bg: string, preferred: string): string {
  if (hexOk(preferred) && contrast(bg, preferred) >= 4.5) return preferred;
  return contrast(bg, LIGHT) >= contrast(bg, DARK) ? LIGHT : DARK;
}

export type RingLook = { bg: string; text: string; muted: string };

export function ringLooks(theme: Theme): Record<RingState, RingLook> {
  const base = hexOk(theme.surface) ? theme.surface : '#353F2C';
  const accent = hexOk(theme.accent) ? theme.accent : '#F4B6C2';
  const bgs: Record<RingState, string> = {
    calm: mix(base, accent, 0.16),
    focused: base,
    excited: mix(base, mix(accent, '#E8C77A', 0.7), 0.2),
  };
  const out = {} as Record<RingState, RingLook>;
  for (const s of RING_ORDER) {
    // Mid-tones can't hold AA text either way, so if neither ink passes, lighten the tint until dark ink does.
    let bg = bgs[s];
    for (let i = 0; i < 12 && Math.max(contrast(bg, LIGHT), contrast(bg, DARK)) < 4.6; i++) bg = mix(bg, '#FFFFFF', 0.08);
    const text = ink(bg, theme.text);
    const soft = mix(text, bg, 0.2);
    out[s] = { bg, text, muted: contrast(bg, soft) >= 4.5 ? soft : text };
  }
  return out;
}
