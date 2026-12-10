// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// One modern type system for the whole app (replaces the old Georgia serif).
// iOS uses Apple's SF Pro (the system font). The web uses the same stack Claude and ChatGPT use.
import { Platform } from 'react-native';

export const SANS = Platform.select({
  web: 'Inter, "SF Pro Display", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
  default: undefined,
});

// Big screen titles ("Today", "Spaces", greetings): heavy, tight letters.
export const display = (size: number) => ({
  fontFamily: SANS,
  fontSize: size,
  fontWeight: '700' as const,
  letterSpacing: -size * 0.025,
});
