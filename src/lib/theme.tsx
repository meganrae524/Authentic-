// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Authentic themes: 4 choices.
//   classic      = olive + baby pink (the look for everyone, Megan's signature)
//   espresso     = espresso brown + champagne gold
//   sageSky      = sage olive + sky blue (the one blue option)
//   charcoalSage = charcoal olive + sage (guys' look)
// A person's own choice wins. Choices are saved to their profile and follow them to every device.

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase, DEMO } from './supabase';
import { currentIcon, setIcon } from './appIcon';
import { prefs } from './localPrefs';

export const BASES = {
  olive:    { bg: '#2B3324', surface: '#353F2C', raised: '#3F4A35', text: '#F3EFE6', soft: '#E4E0D6', muted: '#9AA38E' },
  moss:     { bg: '#232B22', surface: '#2E382C', raised: '#38432F', text: '#F2EFE4', soft: '#E0DED2', muted: '#94A08D' },
  espresso: { bg: '#2A221D', surface: '#362C26', raised: '#41352E', text: '#F5EEE6', soft: '#E6DDD3', muted: '#A39385' },
  deepOlive: { bg: '#1E2518', surface: '#273020', raised: '#303A28', text: '#F2EFE4', soft: '#E0DED2', muted: '#98A08A' },
  greyOlive: { bg: '#2D3128', surface: '#373B31', raised: '#41463A', text: '#F0EFEA', soft: '#DEDDD7', muted: '#9EA196' },
  sageOlive: { bg: '#343C2C', surface: '#3E4735', raised: '#48523E', text: '#F3F1E8', soft: '#E2E0D6', muted: '#A7AE98' },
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
  latteBrown:    { c: '#B8916B', on: '#21170E' },
  oliveGreen:    { c: '#8E9566', on: '#1A1D10' },
  cocoaBrown:    { c: '#9C6A44', on: '#FFF4EA' },
  sageGray:      { c: '#A9AFA0', on: '#1F231A' },
  lavenderHaze:  { c: '#B9AEC9', on: '#231C2E' },
  steel:         { c: '#A9B5BF', on: '#151C22' },
  sageGlow:      { c: '#AFC79E', on: '#18220F' },
  skyBlue:       { c: '#9CC7E8', on: '#10212F' },
  dustyBlue:     { c: '#9DB3C7', on: '#131D28' },
  blackCream:    { c: '#141612', on: '#F3EFE6', ring: 'rgba(243,239,230,0.45)' },
} as const;

type BaseKey = keyof typeof BASES;
type AccentKey = keyof typeof ACCENTS;

export const THEME_CHOICES = [
  { id: 'classic', label: 'Olive + baby pink', base: 'olive' as BaseKey, accent: 'babyPink' as AccentKey },
  { id: 'espresso', label: 'Espresso + champagne gold', base: 'espresso' as BaseKey, accent: 'champagneGold' as AccentKey },
  { id: 'sageSky', label: 'Sage olive + sky blue', base: 'sageOlive' as BaseKey, accent: 'skyBlue' as AccentKey },
  { id: 'charcoalSage', label: 'Charcoal olive + sage', base: 'charcoal' as BaseKey, accent: 'sageGlow' as AccentKey },
] as const;

export const DEFAULT_THEME = 'classic';
// Older saved choices that no longer exist land on today's equivalents.
const RENAMED: Record<string, string> = { pick: 'classic', amber: 'classic', earth: 'classic', forest: 'classic', olive: 'classic', greyOliveDusty: 'sageSky', forestSteel: 'charcoalSage' };

export type ThemeId = (typeof THEME_CHOICES)[number]['id'];

// How lit the Authentic logo is. Always in the theme's own accent (pink on Olive + baby pink).
export const GLOW_CHOICES = [
  { id: 'off', label: 'Off' },
  { id: 'glow', label: 'Glow' },
  { id: 'glowUp', label: 'Glow up' },
] as const;
export type Glow = (typeof GLOW_CHOICES)[number]['id'];
const savedGlow = (): Glow => GLOW_CHOICES.find((g) => g.id === prefs.glow())?.id ?? 'glow';

export interface Theme {
  id: ThemeId;
  bg: string; surface: string; raised: string;
  text: string; soft: string; muted: string;
  border: string;
  accent: string; onAccent: string; accentSoft: string; accentRing: string;
  /** The underline under the Authentic logo, matching the app icon. */
  logoLine: string;
}

// Underline under the Authentic logo, per theme.
const LOGO_LINE: Record<string, string> = { classic: '#C4A084', espresso: '#A8865F', sageSky: '#7398B5', charcoalSage: '#7F9472' };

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

export function autoTheme(user?: User | null): ThemeId {
  const saved = String(user?.user_metadata?.theme ?? '');
  const chosen = RENAMED[saved] ?? saved;
  if (THEME_CHOICES.some((t) => t.id === chosen)) return chosen as ThemeId;
  return DEFAULT_THEME;
}

const Ctx = createContext<{
  theme: Theme;
  setTheme: (id: ThemeId) => void;
  glow: Glow;
  setGlow: (level: Glow) => void;
}>({
  theme: buildTheme(DEFAULT_THEME),
  setTheme: () => {},
  glow: 'glow',
  setGlow: () => {},
});

export function ThemeProvider({ user, children }: { user: User | null; children: ReactNode }) {
  // A choice made on this device wins; otherwise use the profile's saved/automatic theme.
  // Reset the local choice when a different person signs in.
  const [chosen, setChosen] = useState<ThemeId | null>(null);
  const [glow, setGlowState] = useState<Glow>(savedGlow);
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
      supabase.auth.updateUser({ data: { theme: next } }).catch(() => {});
    },
    glow,
    setGlow: (level: Glow) => { setGlowState(level); prefs.setGlow(level); },
  }), [id, glow]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);

function hexToRgba(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

// Preview builds only (screenshots): ?theme=<id> in the web address shows that look.
function previewTheme(): ThemeId | null {
  if (!DEMO || typeof window === 'undefined' || !window.location) return null;
  const q = new URLSearchParams(window.location.search).get('theme');
  return THEME_CHOICES.some((t) => t.id === q) ? (q as ThemeId) : null;
}
