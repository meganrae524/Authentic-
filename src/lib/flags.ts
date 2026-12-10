// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Feature flags. Small switches for features that ship on the web before the iOS app.

// OSINT research: on everywhere (web, iPhone, iPad). To hide it on iOS again (for example during an
// App Store review), set EXPO_PUBLIC_OSINT_IOS=0.
export const OSINT_ENABLED = process.env.EXPO_PUBLIC_OSINT_IOS !== '0';
