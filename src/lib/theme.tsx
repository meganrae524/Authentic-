// Authentic themes: 3 choices.
//   espresso = rich espresso brown + champagne gold (the look everyone starts on)
//   classic  = olive + baby pink
//   olive    = olive green + champagne
// A person's own choice wins. Choices are saved to their profile and follow them to every device.

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase, DEMO } from './supabase';
import { currentIcon, setIcon } from './appIcon';
import { prefs } from './localPrefs';

export const BASES = {
  olive:    { bg: '#2B3324', surface: '#353F2C', raised: '#3F4A35', text: '#F3EFE6', soft: '#E4E0D6', muted: '#9AA38E' },
  moss:     { bg: '#232B22', surface: '#2E382C', raised: '#38432F', text: '#F2EFE4', soft: '#E0DED2', muted: '#94A08D' },
  espresso: { bg: '#1E1612', surface: '#2B201B', raised: '#382A23', text: '#F8F1E7', soft: '#EADFD1', muted: '#B39F8B' },
  deepOlive: { bg: '#1E2518', surface: '#273020', raised: '#303A28', text: '#F2EFE4', soft: '#E0DED2', muted: '#98A08A' },
  oliveStone: { bg: '#2C3325', surface: '#363E2E', raised: '#414A38', text: '#E9E9E4', soft: '#D6D7D0', muted: '#A2A69A' },
  forestSilver: { bg: '#1C2217', surface: '#262D20', raised: '#30392A', text: '#E4E6E1', soft: '#CDD0C9', muted: '#959B8E' },
  mossFog: { bg: '#384030', surface: '#434C3A', raised: '#4E5844', text: '#EEEEEA', soft: '#DCDCD6', muted: '#AEB2A6' },
  oliveAuburn: { bg: '#2A3022', surface: '#343C2B', raised: '#3F4835', text: '#F1ECE2', soft: '#E0D9CC', muted: '#A9A893' },
  tulum: { bg: '#2B241C', surface: '#362E25', raised: '#42382D', text: '#F2E8D8', soft: '#E3D6C2', muted: '#B3A38B' },
  tulumOlive: { bg: '#2A2B1F', surface: '#353628', raised: '#404132', text: '#F1E7D6', soft: '#E1D5C1', muted: '#ADA58C' },
  charcoal: { bg: '#262824', surface: '#30332E', raised: '#3A3D37', text: '#F1EFEA', soft: '#DFDDD7', muted: '#999B92' },
} as const;

export const ACCENTS = {
  babyPink:      { c: '#F4B6C2', on: '#3A1F27' },
  blush:         { c: '#E8C4BC', on: '#3A2420' },
  dustyRose:     { c: '#C98B8B', on: '#2E1414' },
  mauve:         { c: '#B88A9E', on: '#2B1520' },
  terracotta:    { c: '#C66B4E', on: '#FFF1EA' },
  clay:          { c: '#B8765A', on: '#FFF1EA' },
  amberOrange:   { c: '#D9762B', on: '#2E1704' },
  burntOrange:   { c: '#C2602A', on: '#FFF3E8' },
  honey:         { c: '#D9A441', on: '#2E1F04' },
  champagneGold: { c: '#DCC28C', on: '#2A1D0C' },
  cream:         { c: '#EFE6D2', on: '#2B2618' },
  sand:          { c: '#CDB99A', on: '#2B2216' },
  sage:          { c: '#A9B79A', on: '#1E2618' },
  eucalyptus:    { c: '#8FA89B', on: '#15231C' },
  latteBrown:    { c: '#B8916B', on: '#21170E' },
  oliveGreen:    { c: '#8E9566', on: '#1A1D10' },
  cocoaBrown:    { c: '#9C6A44', on: '#FFF4EA' },
  sageGray:      { c: '#A9AFA0', on: '#1F231A' },
  lavenderHaze:  { c: '#B9AEC9', on: '#231C2E' },
  stoneGrey:     { c: '#C9CBC3', on: '#1F231A' },
  silver:        { c: '#B8BDB3', on: '#161B12' },
  fogGrey:       { c: '#DAD9D3', on: '#2A3024' },
  auburn:        { c: '#B4532F', on: '#FFF2EA' },
  redOrange:     { c: '#D0583A', on: '#FFF3EC' },
  tulumClay:     { c: '#C9774F', on: '#FFF4EA' },
  blackCream:    { c: '#141612', on: '#F3EFE6', ring: 'rgba(243,239,230,0.45)' },
} as const;

type BaseKey = keyof typeof BASES;
type AccentKey = keyof typeof ACCENTS;

export const THEME_CHOICES = [
  { id: 'espresso', label: 'Espresso + champagne gold', base: 'espresso' as BaseKey, accent: 'champagneGold' as AccentKey },
  { id: 'classic', label: 'Olive + baby pink', base: 'olive' as BaseKey, accent: 'babyPink' as AccentKey },
  { id: 'olive', label: 'Olive + champagne', base: 'olive' as BaseKey, accent: 'champagneGold' as AccentKey },
  { id: 'oliveStone', label: 'Olive + stone grey', base: 'oliveStone' as BaseKey, accent: 'stoneGrey' as AccentKey },
  { id: 'forestSilver', label: 'Deep olive + silver', base: 'forestSilver' as BaseKey, accent: 'silver' as AccentKey },
  { id: 'mossFog', label: 'Soft moss + fog grey', base: 'mossFog' as BaseKey, accent: 'fogGrey' as AccentKey },
  { id: 'oliveAuburn', label: 'Olive + auburn', base: 'oliveAuburn' as BaseKey, accent: 'auburn' as AccentKey },
  { id: 'forestEmber', label: 'Deep olive + red-orange', base: 'forestSilver' as BaseKey, accent: 'redOrange' as AccentKey },
  { id: 'tulum', label: 'Tulum: clay + sand', base: 'tulum' as BaseKey, accent: 'tulumClay' as AccentKey },
  { id: 'tulumOlive', label: 'Tulum: palm olive + terracotta', base: 'tulumOlive' as BaseKey, accent: 'tulumClay' as AccentKey },
] as const;

export const DEFAULT_THEME = 'espresso';
// Bumped when the default look changes: looks saved before this go to the new default,
// so everyone lands on espresso once. A look picked after that sticks.
const THEME_VERSION = 2;
// Older saved choices that no longer exist land on today's equivalents.
const RENAMED: Record<string, string> = { pick: 'olive', amber: 'olive', earth: 'olive', forest: 'olive' };

export type ThemeId = (typeof THEME_CHOICES)[number]['id'];

export interface Theme {
  id: ThemeId;
  bg: string; surface: string; raised: string;
  text: string; soft: string; muted: string;
  border: string;
  accent: string; onAccent: string; accentSoft: string; accentRing: string;
  /** The underline under the Authentic logo, matching the app icon. */
  logoLine: string;
  /** Screen backdrop: a soft warm glow at the top fading into a deeper base. */
  glow: string; deep: string;
  /** Lighter and deeper ends of the accent, for gradient buttons. */
  accentHi: string; accentLo: string;
  /** Thin accent-tinted edge for cards and fields. */
  edge: string;
}

// Per-theme backdrop colors (glow at the top, deeper at the bottom).
const BACKDROP: Record<string, { glow: string; deep: string }> = {
  espresso: { glow: '#4A3426', deep: '#140E0B' },
  classic: { glow: '#3F4A33', deep: '#1D2318' },
  olive: { glow: '#3F4A33', deep: '#1D2318' },
  oliveStone: { glow: '#465138', deep: '#1E2419' },
  forestSilver: { glow: '#34402B', deep: '#12160E' },
  mossFog: { glow: '#56614A', deep: '#262C20' },
  oliveAuburn: { glow: '#4A4A30', deep: '#1B2016' },
  forestEmber: { glow: '#3E3A26', deep: '#12160E' },
  tulum: { glow: '#5A3E2A', deep: '#1A1510' },
  tulumOlive: { glow: '#4D4A30', deep: '#1A1B12' },
};

// Underline under the Authentic logo, per theme.
const LOGO_LINE: Record<string, string> = { oliveStone: '#8F9486', forestSilver: '#7F8578', mossFog: '#9A9E90', oliveAuburn: '#8C5A3C', forestEmber: '#9A4F36', tulum: '#B89A72', tulumOlive: '#B89A72', olive: '#A8865F', classic: '#C4A084', espresso: '#B08A5E', earth: '#6E7A44', forest: '#7A5236' };

export function buildTheme(id: ThemeId): Theme {
  const t = THEME_CHOICES.find((x) => x.id === id) ?? THEME_CHOICES[0];
  const b = BASES[t.base];
  const a = ACCENTS[t.accent] as { c: string; on: string; ring?: string };
  return {
    id: t.id, ...b,
    border: hexToRgba(a.c, 0.14),
    accent: a.c, onAccent: a.on,
    accentSoft: hexToRgba(a.c, 0.16),
    accentRing: a.ring ?? 'transparent',
    logoLine: LOGO_LINE[t.id] ?? '#C4A084',
    ...(BACKDROP[t.id] ?? { glow: b.raised, deep: b.bg }),
    accentHi: mix(a.c, '#FFFFFF', 0.22),
    accentLo: mix(a.c, '#000000', 0.18),
    edge: hexToRgba(a.c, 0.18),
  };
}

export function autoTheme(user?: User | null): ThemeId {
  if (Number(user?.user_metadata?.theme_v ?? 0) < THEME_VERSION) return DEFAULT_THEME;
  const saved = String(user?.user_metadata?.theme ?? '');
  const chosen = RENAMED[saved] ?? saved;
  if (THEME_CHOICES.some((t) => t.id === chosen)) return chosen as ThemeId;
  return DEFAULT_THEME;
}

const Ctx = createContext<{
  theme: Theme;
  setTheme: (id: ThemeId) => void;
}>({
  theme: buildTheme(DEFAULT_THEME),
  setTheme: () => {},
});

export function ThemeProvider({ user, children }: { user: User | null; children: ReactNode }) {
  // A choice made on this device wins; otherwise use the profile's saved/automatic theme.
  // Reset the local choice when a different person signs in.
  const [chosen, setChosen] = useState<ThemeId | null>(null);
  const [forUser, setForUser] = useState(user?.id);
  if (forUser !== user?.id) {
    setForUser(user?.id);
    setChosen(null);
  }
  const [fresh, setFresh] = useState<User | null>(null);
  useEffect(() => {
    if (!user?.id) return;
    supabase.auth.getUser().then(({ data }) => { if (data.user?.id === user.id) setFresh(data.user); }).catch(() => {});
  }, [user?.id]);
  const id = chosen ?? previewTheme() ?? autoTheme(fresh?.id === user?.id ? fresh : user);

  // The orange icon is retired: anyone still on it goes back to the standard icon,
  // unless they picked an icon themselves.
  useEffect(() => {
    if (!prefs.iconPicked() && currentIcon() === 'amber') setIcon('default');
  }, []);

  const value = useMemo(() => ({
    theme: buildTheme(id),
    setTheme: (next: ThemeId) => {
      setChosen(next);
      supabase.auth.updateUser({ data: { theme: next, theme_v: THEME_VERSION } }).catch(() => {});
    },
  }), [id]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);

function hexToRgba(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function mix(hex: string, with_: string, amt: number) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(with_.slice(1), 16);
  const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - amt) + ((b >> sh) & 255) * amt);
  return '#' + [16, 8, 0].map((sh) => ch(sh).toString(16).padStart(2, '0')).join('');
}

// Preview builds only (screenshots): ?theme=<id> in the web address shows that look.
function previewTheme(): ThemeId | null {
  if (!DEMO || typeof window === 'undefined' || !window.location) return null;
  const q = new URLSearchParams(window.location.search).get('theme');
  return THEME_CHOICES.some((t) => t.id === q) ? (q as ThemeId) : null;
}
