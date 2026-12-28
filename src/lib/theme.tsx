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
  neutral:  { bg: '#1C1C1E', surface: '#2C2C2E', raised: '#3A3A3C', text: '#F2F2F7', soft: '#E5E5EA', muted: '#8E8E93' },
  light:    { bg: '#F2F2F7', surface: '#FFFFFF', raised: '#F2F2F7', text: '#1C1C1E', soft: '#3A3A3C', muted: '#8E8E93' },
} as const;

export const ACCENTS = {
  indigo:   { c: '#5E5CE6', on: '#FFFFFF' },
  teal:     { c: '#30D158', on: '#000000' },
} as const;

type BaseKey = keyof typeof BASES;
type AccentKey = keyof typeof ACCENTS;

export const THEME_CHOICES = [
  { id: 'classic', label: 'Neutral Dark', base: 'neutral' as BaseKey, accent: 'indigo' as AccentKey },
  { id: 'light', label: 'Neutral Light', base: 'light' as BaseKey, accent: 'teal' as AccentKey },
] as const;

export const DEFAULT_THEME = 'classic';
// Older saved choices that no longer exist land on today's equivalents.
const RENAMED: Record<string, string> = { pick: 'classic', amber: 'classic', earth: 'classic', forest: 'classic', olive: 'classic', greyOliveDusty: 'classic', forestSteel: 'classic' };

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
const LOGO_LINE: Record<string, string> = { classic: '#5E5CE6', light: '#30D158' };

export function buildTheme(id: ThemeId): Theme {
  const t = THEME_CHOICES.find((x) => x.id === id) ?? THEME_CHOICES[0];
  const b = BASES[t.base];
  const a = ACCENTS[t.accent] as { c: string; on: string; ring?: string };
  return {
    id: t.id, ...b,
    border: 'rgba(142,142,147,0.2)',
    accent: a.c, onAccent: a.on,
    accentSoft: hexToRgba(a.c, 0.12),
    accentRing: a.ring ?? 'transparent',
    logoLine: LOGO_LINE[t.id] ?? '#5E5CE6',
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
