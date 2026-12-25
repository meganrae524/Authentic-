// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Small on-device settings (Face ID lock, device name, last sync time).
import 'expo-sqlite/localStorage/install';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export const prefs = {
  faceIdLock: () => read<boolean>('authentic.faceIdLock', true),
  setFaceIdLock: (on: boolean) => write('authentic.faceIdLock', on),

  // True once the person picks an app icon themselves; the theme stops changing it.
  iconPicked: () => read<boolean>('authentic.iconPicked', false),
  setIconPicked: (on: boolean) => write('authentic.iconPicked', on),

  // True once the person finished or skipped the setup guide on this device.
  setupDone: () => read<boolean>('authentic.setupDone', false),
  setSetupDone: (on: boolean) => write('authentic.setupDone', on),
  // Same, per account, so a new account on this phone still gets the guide.
  setupDoneFor: (userId: string) => read<boolean>(`authentic.setupDone.${userId}`, false),
  setSetupDoneFor: (userId: string) => write(`authentic.setupDone.${userId}`, true),

  // Settings → Glow: how much the logo is lit.
  glow: () => read<string>('authentic.glow', 'glow'),
  setGlow: (level: string) => write('authentic.glow', level),

  // Settings → "Authentic can curse". On: it matches how you talk. Off: always clean.
  curse: () => read<boolean>('authentic.curse', true),
  setCurse: (on: boolean) => write('authentic.curse', on),

  // True once this account agreed to Authentic sending its messages to the AI providers (saved per account).
  aiConsentFor: (userId: string) => read<boolean>(`authentic.aiConsent.${userId}`, false),
  setAiConsentFor: (userId: string) => write(`authentic.aiConsent.${userId}`, true),

  lastSync: () => read<number>('authentic.lastSync', 0),
  setLastSync: (t: number) => write('authentic.lastSync', t),

  // A stable name for this device so its data can merge with other devices'.
  deviceSource: (platform: string) => {
    let id = read<string>('authentic.deviceId', '');
    if (!id) {
      id = Math.random().toString(36).slice(2, 6);
      write('authentic.deviceId', id);
    }
    return `${platform} ${id}`;
  },
};
