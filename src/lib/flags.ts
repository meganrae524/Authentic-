// Feature flags. Small switches for features that ship on the web before the iOS app.
import { Platform } from 'react-native';

// OSINT research: live on the web first. Off on iOS until the App Store build is approved,
// then turn it on with EXPO_PUBLIC_OSINT_IOS=1 (or remove the iOS check).
export const OSINT_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_OSINT_IOS === '1';
