// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// App icon choices. Default = sage with a dark brown line (gender-neutral first impression). Alternates need a real build
// (they're not available in Expo Go), so everything here quietly does nothing there.
import { Platform, requireOptionalNativeModule } from 'expo';

export const ICON_CHOICES = [
  { id: 'default', label: 'Sage, brown line', native: null as string | null, preview: require('../../assets/icon.png') },
  { id: 'pink', label: 'Pink, nude line', native: 'Pink', preview: require('../../assets/icon-pink.png') },
  { id: 'cocoa', label: 'Pink, cocoa line', native: 'Cocoa', preview: require('../../assets/icon-cocoa.png') },
  { id: 'espresso', label: 'Espresso + gold', native: 'Espresso', preview: require('../../assets/icon-espresso.png') },
  { id: 'earth', label: 'Brown + olive', native: 'Earth', preview: require('../../assets/icon-earth.png') },
  { id: 'forest', label: 'Olive + brown', native: 'Forest', preview: require('../../assets/icon-forest.png') },
  { id: 'amber', label: 'Amber, caramel line', native: 'Amber', preview: require('../../assets/icon-amber.png') },
] as const;

// Icons shown in Settings (the orange one is retired from the picker).
export const ICON_PICKER = ICON_CHOICES.filter((c) => c.id === 'default' || c.id === 'pink' || c.id === 'cocoa' || c.id === 'espresso');

export type IconId = (typeof ICON_CHOICES)[number]['id'];

type IconModule = {
  supportsAlternateIcons: boolean;
  setAlternateAppIcon(name: string | null): Promise<string | null>;
  getAppIconName(): string | null;
};

const mod = Platform.OS === 'web' ? null : requireOptionalNativeModule<IconModule>('ExpoAlternateAppIcons');

export const canChangeIcon = !!mod?.supportsAlternateIcons;

export function currentIcon(): IconId {
  const name = mod?.getAppIconName?.() ?? null;
  return ICON_CHOICES.find((c) => c.native === name)?.id ?? 'default';
}

export async function setIcon(id: IconId): Promise<boolean> {
  if (!canChangeIcon || currentIcon() === id) return false;
  const choice = ICON_CHOICES.find((c) => c.id === id) ?? ICON_CHOICES[0];
  try {
    await mod!.setAlternateAppIcon(choice.native);
    return true;
  } catch {
    return false;
  }
}
