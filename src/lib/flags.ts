// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
import { Platform } from 'react-native';

// Feature flags. Small switches for features that ship on the web before the iOS app.

// OSINT research: on everywhere (web, iPhone, iPad). To hide it on iOS again (for example during an
// App Store review), set EXPO_PUBLIC_OSINT_IOS=0.
export const OSINT_ENABLED = process.env.EXPO_PUBLIC_OSINT_IOS !== '0';

// Work (Slack + Teams): on the web and Android now. Off in the iPhone app until the current App Store
// review is through, so the build Apple is looking at doesn't change. Turn it on with EXPO_PUBLIC_WORK_IOS=1.
export const WORK_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_WORK_IOS === '1';

// Import (bring your chats and memories from ChatGPT, Claude, Gemini, Wispr): on the web and Android now.
// Off in the iPhone app until App Store review is through. Turn it on with EXPO_PUBLIC_IMPORT_IOS=1.
export const IMPORT_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_IMPORT_IOS === '1';

// First-time "Authentic sends your messages to AI providers" agreement (Apple guideline 5.1.2(i)). On the web
// and Android now. Off in the iPhone app until the current App Store review is through, so the build Apple is
// looking at doesn't change. Turn it on with EXPO_PUBLIC_AI_CONSENT_IOS=1.
export const AI_CONSENT_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_AI_CONSENT_IOS === '1';

// Know yourself (free quick personality tests): web and Android now. Off in the iPhone app until App Store
// review is through. Turn it on with EXPO_PUBLIC_KNOW_IOS=1.
export const KNOW_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_KNOW_IOS === '1';
// Export my data (Settings → Export, and "Export this chat"): on the web and Android now. Off in the iPhone app
// until App Store review is through. Turn it on with EXPO_PUBLIC_EXPORT_IOS=1.
export const EXPORT_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_EXPORT_IOS === '1';

// E-Way (which free AI engines are live, plus a live test): web and Android now. Off in the iPhone app until App
// Store review is through. Turn on with EXPO_PUBLIC_EWAY_IOS=1.
export const EWAY_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_EWAY_IOS === '1';

// Your day (daily read) and Getting started guide: web and Android now. Off in the iPhone app until App Store
// review is through. Turn on with EXPO_PUBLIC_DAY_IOS=1.
export const DAY_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_DAY_IOS === '1';

// Email (Gmail + Outlook triage): web and Android now. Off in the iPhone app until App Store review is through.
// Turn on with EXPO_PUBLIC_MAIL_IOS=1.
export const MAIL_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_MAIL_IOS === '1';
// Health log: web and Android now. Off in the iPhone app until App Store review is through.
// Turn on with EXPO_PUBLIC_HEALTH_IOS=1.
export const HEALTH_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_HEALTH_IOS === '1';
// Friends (add each other by code, compatibility): web and Android now. Off in the iPhone app until App Store
// review is through. Turn on with EXPO_PUBLIC_FRIENDS_IOS=1.
export const FRIENDS_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_FRIENDS_IOS === '1';
// Vault (documents and medical records behind Face ID): web and Android now. Off in the iPhone app until App Store
// review is through. Turn on with EXPO_PUBLIC_VAULT_IOS=1.
export const VAULT_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_VAULT_IOS === '1';
// Model picker (Haiku / Sonnet / Opus / Fable + thinking depth) in the chat box: web and Android now. Off in the
// iPhone app until App Store review is through. Turn on with EXPO_PUBLIC_MODEL_PICKER_IOS=1.
export const MODEL_PICKER_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_MODEL_PICKER_IOS === '1';
// Skydive log (jumps + bucket list): web and Android now. Off in the iPhone app until a build enables it.
// Turn on with EXPO_PUBLIC_SKYDIVE_IOS=1.
export const SKYDIVE_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_SKYDIVE_IOS === '1';
// CRM (Salesforce, read-only): web and Android now. Off in the iPhone app until a build enables it.
// Turn on with EXPO_PUBLIC_CRM_IOS=1.
export const CRM_ENABLED = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_CRM_IOS === '1';
// Podcast (host your own show, built-in player, RSS for Apple Podcasts and Spotify): now enabled everywhere.
export const PODCAST_ENABLED = true;
// Documents (templates + PDFs from any info): built on-device with no native code, so it ships to iPhone over the air.
export const DOCS_ENABLED = true;
