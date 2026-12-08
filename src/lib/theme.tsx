// Authentic themes: same app for everyone, 3 choices.
//   classic = olive + baby pink   (starting look for women / anyone with no style set)
//   pick    = your still-to-decide combo (change PICK below)
//   amber   = olive + amber orange (starting look for men)
// Women vs men only sets the STARTING look. Every theme and every icon stays open to
// everyone, and a person's own choices win. Choices are saved to their profile and
// follow them to every device.

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { currentIcon, setIcon } from './appIcon';
import { prefs } from './localPrefs';

export const BASES = {
  olive:    { bg: '#2B3324', surface: '#353F2C', raised: '#3F4A35', text: '#F3EFE6', soft: '#E4E0D6', muted: '#9AA38E' },
  moss:     { bg: '#232B22', surface: '#2E382C', raised: '#38432F', text: '#F2EFE4', soft: '#E0DED2', muted: '#94A08D' },
  espresso: { bg: '#2A221D', surface: '#362C26', raised: '#41352E', text: '#F5EEE6', soft: '#E6DDD3', muted: '#A39385' },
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
  champagneGold: { c: '#D6BE8A', on: '#2E2410' },
  cream:         { c: '#EFE6D2', on: '#2B2618' },
  sand:          { c: '#CDB99A', on: '#2B2216' },
  sage:          { c: '#A9B79A', on: '#1E2618' },
  eucalyptus:    { c: '#8FA89B', on: '#15231C' },
  sageGray:      { c: '#A9AFA0', on: '#1F231A' },
  lavenderHaze:  { c: '#B9AEC9', on: '#231C2E' },
  blackCream:    { c: '#141612', on: '#F3EFE6', ring: 'rgba(243,239,230,0.45)' },
} as const;

type BaseKey = keyof typeof BASES;
type AccentKey = keyof typeof ACCENTS;

// ---- Option 2: change these when you decide ----
const PICK = { base: 'espresso' as BaseKey, accent: 'champagneGold' as AccentKey, label: 'Espresso + champagne gold' };

export const THEME_CHOICES = [
  { id: 'classic', label: 'Olive + baby pink', base: 'olive' as BaseKey, accent: 'babyPink' as AccentKey },
  { id: 'pick', label: PICK.label, base: PICK.base, accent: PICK.accent },
  { id: 'amber', label: 'Olive + amber orange', base: 'olive' as BaseKey, accent: 'amberOrange' as AccentKey },
] as const;

export type ThemeId = (typeof THEME_CHOICES)[number]['id'];

export interface Theme {
  id: ThemeId;
  bg: string; surface: string; raised: string;
  text: string; soft: string; muted: string;
  border: string;
  accent: string; onAccent: string; accentSoft: string; accentRing: string;
  /** The underline under the Authentic logo, matching the app icon. */
  logoLine: string;
}

// Underline colors from the app icons: nude under pink (31), caramel under amber (35).
const LOGO_LINE: Record<string, string> = { classic: '#C4A084', pick: '#A8865F', amber: '#B07D52' };

export function buildTheme(id: ThemeId): Theme {
  const t = THEME_CHOICES.find((x) => x.id === id) ?? THEME_CHOICES[0];
  const b = BASES[t.base];
  const a = ACCENTS[t.accent] as { c: string; on: string; ring?: string };
  return {
    id: t.id, ...b,
    border: 'rgba(243,239,230,0.10)',
    accent: a.c, onAccent: a.on,
    accentSoft: hexToRgba(a.c, 0.16),
    accentRing: a.ring ?? 'transparent',
    logoLine: LOGO_LINE[t.id] ?? '#C4A084',
  };
}

// Women vs men: picks the starting theme + icon. Nothing is locked to either.
export type Gender = 'women' | 'men';
export const GENDER_CHOICES = [
  { id: 'women' as Gender, label: 'Women', theme: 'classic' as ThemeId },
  { id: 'men' as Gender, label: 'Men', theme: 'amber' as ThemeId },
] as const;
export const defaultThemeFor = (g: Gender): ThemeId => (g === 'men' ? 'amber' : 'classic');

export function genderOf(user?: User | null): Gender {
  const g = String(user?.user_metadata?.gender ?? '').toLowerCase();
  return g === 'men' || g === 'male' || g === 'man' || g === 'm' ? 'men' : 'women';
}

export function autoTheme(user?: User | null): ThemeId {
  const chosen = user?.user_metadata?.theme;
  if (THEME_CHOICES.some((t) => t.id === chosen)) return chosen as ThemeId;
  return defaultThemeFor(genderOf(user));
}

const Ctx = createContext<{
  theme: Theme;
  setTheme: (id: ThemeId) => void;
  gender: Gender;
  setGender: (g: Gender) => void;
}>({
  theme: buildTheme('classic'),
  setTheme: () => {},
  gender: 'women',
  setGender: () => {},
});

export function ThemeProvider({ user, children }: { user: User | null; children: ReactNode }) {
  // A choice made on this device wins; otherwise use the profile's saved/automatic theme.
  // Reset the local choice when a different person signs in.
  const [chosen, setChosen] = useState<ThemeId | null>(null);
  const [gChosen, setGChosen] = useState<Gender | null>(null);
  const [forUser, setForUser] = useState(user?.id);
  if (forUser !== user?.id) {
    setForUser(user?.id);
    setChosen(null);
    setGChosen(null);
  }
  const id = chosen ?? autoTheme(user);
  const gender = gChosen ?? genderOf(user);

  // The app icon follows the theme (amber theme → amber icon; leaving amber → pink),
  // unless the person picked an icon themselves. Then their pick stays.
  useEffect(() => {
    if (prefs.iconPicked()) return;
    if (id === 'amber') setIcon('amber');
    else if (currentIcon() === 'amber') setIcon('default');
  }, [id]);

  const value = useMemo(() => ({
    theme: buildTheme(id),
    gender,
    setTheme: (next: ThemeId) => {
      setChosen(next);
      supabase.auth.updateUser({ data: { theme: next } }).catch(() => {});
    },
    // Switching Women/Men resets to that group's starting look (theme + icon).
    // They can still change either to anything afterwards.
    setGender: (g: Gender) => {
      const t = defaultThemeFor(g);
      setGChosen(g);
      setChosen(t);
      prefs.setIconPicked(false);
      supabase.auth.updateUser({ data: { gender: g, theme: t } }).catch(() => {});
    },
  }), [id, gender]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);

function hexToRgba(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
