// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
import { Platform } from 'react-native';

// Feature flags. Small switches for features that ship on the web before the iOS app.

// OSINT research: on everywhere (web, iPhone, iPad). To hide it on iOS again (for example during an
// App Store review), set EXPO_PUBLIC_OSINT_IOS=0.
export const OSINT_ENABLED = process.env.EXPO_PUBLIC_OSINT_IOS !== '0';

// Work (Slack + Teams): on the web and Android now. Off in the iPhone app until the current App Store
// review is through, so the build Apple is looking at doesn't change. Turn it on with EXPO_PUBLIC_WORK_IOS=1.
export const WORK_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_WORK_IOS === '1';

// Workspaces (separate on-device logs): same rule as Work. Web and Android now, iPhone only when a build
// sets EXPO_PUBLIC_WORKSPACES_IOS=1 (the TestFlight profile does).
export const WORKSPACES_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_WORKSPACES_IOS === '1';
