// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// One-time agreement, before anything is sent to an AI provider: says plainly who gets what.
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { prefs } from '@/lib/localPrefs';
import { AI_CONSENT_ENABLED } from '@/lib/flags';
import { useTheme } from '@/lib/theme';
import { Wordmark } from '@/components/Wordmark';
import { PRIVACY_URL } from '@/lib/site';

export function AiConsentGate({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  const [userId, setUserId] = useState<string | null>(null);
  const [checked, setChecked] = useState(!AI_CONSENT_ENABLED);
  const [agreed, setAgreed] = useState(!AI_CONSENT_ENABLED);

  useEffect(() => {
    if (!AI_CONSENT_ENABLED) return;
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      if (!u) { setAgreed(true); setChecked(true); return; } // preview mode: nothing is sent
      setUserId(u.id);
      setAgreed(prefs.aiConsentFor(u.id) || !!u.user_metadata?.ai_consent);
      setChecked(true);
    });
  }, []);

  if (!checked) return null;
  if (agreed) return <>{children}</>;

  const agree = () => {
    if (userId) prefs.setAiConsentFor(userId);
    supabase.auth.updateUser({ data: { ai_consent: true } }).catch(() => {});
    setAgreed(true);
  };
  const para = { color: theme.text, fontSize: 15, lineHeight: 22, marginTop: 10 } as const;
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 72, maxWidth: 560, alignSelf: 'center' }}>
        <Wordmark size={36} center />
        <Text style={{ color: theme.text, fontSize: 20, fontWeight: '600', marginTop: 24 }}>Before you start: who sees what</Text>
        <Text style={para}>To answer you, Authentic sends what you type, and the parts of your saved profile and memories it needs, to AI services run by other companies.</Text>
        <Text style={para}>• Groq writes most answers. It gets your message and the relevant parts of what Authentic knows about you, including calendar, contacts and messages you chose to sync. Groq does not keep it by default.</Text>
        <Text style={para}>• Google (Gemini) reads photos and files you attach and answers questions that need a live web search. It gets only that one message and the file, never your profile, memories, texts, calendar or contacts. Google&apos;s free tier can keep it and have people review it.</Text>
        <Text style={para}>• Anthropic may write answers on some plans, under its API terms.</Text>
        <Text style={para}>We never sell your data, show ads, or train AI on it ourselves. You can delete your account and data anytime in Settings.</Text>
        <Text style={{ color: theme.muted, fontSize: 13, marginTop: 12 }}>Full details: {PRIVACY_URL}</Text>
        <Pressable
          onPress={agree}
          accessibilityRole="button"
          style={{ backgroundColor: theme.accent, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 24, borderWidth: 1, borderColor: theme.accentRing }}
        >
          <Text style={{ color: theme.onAccent, fontSize: 16, fontWeight: '600' }}>I agree, continue</Text>
        </Pressable>
        <Pressable onPress={() => supabase.auth.signOut()} style={{ alignItems: 'center', marginTop: 16 }}>
          <Text style={{ color: theme.muted, fontSize: 14 }}>No thanks, sign out</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
