// Main chat screen.
import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WEB_TAB_INSET } from '@/lib/layout';
import { router, useLocalSearchParams } from 'expo-router';
import { askAuthentic, type ChatTurn, type Effort, type ModelKey } from '@/lib/ask';
import { loadPick } from '@/lib/pickStore';
import { prefs } from '@/lib/localPrefs';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import { useSpace } from '@/lib/spaceContext';
import { SPACES } from '@/lib/spaces';
import { Composer } from '@/components/Composer';
import { VoiceMode } from '@/components/VoiceMode';
import { MessageView, type Message } from '@/components/MessageView';
import { Wordmark } from '@/components/Wordmark';
import { display } from '@/lib/type';

let idCounter = 0;
const newId = (kind: string) => `${kind}${++idCounter}`;

const SUGGESTIONS = [
  { title: 'Talk something through', sub: "Something's on my mind", send: "Something's been on my mind. Can you help me talk it through?" },
  { title: 'Plan my week', sub: 'Around my energy', send: 'Help me plan my week around my energy, not just my calendar.' },
  { title: 'Write a hard message', sub: 'Kind and clear', send: 'Help me write a hard message that is kind but clear.' },
  { title: 'Invest for the long term', sub: 'Fitted to my goals', send: 'What should I invest in for the long term? Fit it to my goals and what I already own.' },
];

export default function Chat() {
  const { theme } = useTheme();
  const { space, setSpace } = useSpace();
  const spaceInfo = SPACES.find((s) => s.key === space)!;
  const initial = loadPick();
  const [model, setModel] = useState<ModelKey>(initial.model);
  const [effort, setEffort] = useState<Effort>(initial.effort);
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const list = useRef<FlatList<Message>>(null);
  const firstName = useFirstName();
  const { q } = useLocalSearchParams<{ q?: string }>();
  const lastAsked = useRef<string | null>(null);

  const [voiceOn, setVoiceOn] = useState(false);
  // Always the latest messages, so voice mode's back-and-forth keeps the whole conversation.
  const messagesRef = useRef<Message[]>([]);
  useEffect(() => { messagesRef.current = messages; }, [messages]);

  // Returns the answer text (voice mode reads it out loud), or null if it failed.
  const send = async (text: string, voice = false): Promise<string | null> => {
    const history: ChatTurn[] = messagesRef.current
      .filter((m) => !(m.role === 'assistant' && m.error))
      .map((m) => ({ role: m.role, content: m.content }));
    const userMsg: Message = { id: newId('u'), role: 'user', content: text };
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);
    try {
      const reply = await askAuthentic(text, history, { model, effort, space, voice });
      setMessages((prev) => [...prev, { id: newId('a'), role: 'assistant', content: reply.answer, reply }]);
      return reply.answer;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setMessages((prev) => [...prev, { id: newId('e'), role: 'assistant', content: `Couldn't get an answer. ${msg}`, error: true }]);
      return null;
    } finally {
      setBusy(false);
    }
  };

  // First time on this device: open the step-by-step setup guide.
  useEffect(() => {
    if (!prefs.setupDone()) {
      const t = setTimeout(() => router.push('/setup'), 400);
      return () => clearTimeout(t);
    }
  }, []);

  // Opened from Invest (or elsewhere) with a question: send it once.
  useEffect(() => {
    if (!q || q === lastAsked.current || busy) return;
    lastAsked.current = q;
    router.setParams({ q: undefined });
    send(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg, paddingTop: WEB_TAB_INSET }} edges={['top', 'bottom']}>
      {/* Top bar */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 }}>
        <IconButton glyph="✎" label="New chat" onPress={() => setMessages([])} />
        <Pressable onPress={() => setSpace('all')} disabled={space === 'all'} accessibilityLabel={space === 'all' ? 'Authentic' : `In ${spaceInfo.name}. Tap to see everything`} style={{ alignItems: 'center' }}>
          <Wordmark size={28} center />
          {space !== 'all' ? (
            <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '600', marginTop: 1 }}>{spaceInfo.icon} {spaceInfo.name} ✕</Text>
          ) : null}
        </Pressable>
        <IconButton glyph="☰" label="Settings" onPress={() => router.push('/settings')} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          {messages.length === 0 ? (
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 16 }} keyboardShouldPersistTaps="handled">
              <Text style={{ color: theme.text, ...display(34), textAlign: 'center', marginBottom: 28 }}>
                {firstName ? `Hey ${firstName}, what's on your mind?` : "What's on your mind?"}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                {SUGGESTIONS.map((s) => (
                  <Pressable key={s.title} onPress={() => { send(s.send); }}
                    style={({ pressed }) => ({
                      flexBasis: '47%', flexGrow: 1, maxWidth: 340,
                      borderWidth: 1, borderColor: theme.border, backgroundColor: pressed ? theme.raised : theme.surface,
                      borderRadius: 18, paddingHorizontal: 16, paddingVertical: 14,
                    })}>
                    <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>{s.title}</Text>
                    <Text style={{ color: theme.muted, fontSize: 13, marginTop: 3 }}>{s.sub}</Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          ) : (
            <FlatList
              ref={list}
              data={messages}
              keyExtractor={(m) => m.id}
              renderItem={({ item }) => <MessageView m={item} />}
              contentContainerStyle={{ paddingHorizontal: 18, paddingVertical: 12 }}
              onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
              ListFooterComponent={busy ? <Text style={{ color: theme.muted, fontSize: 14, marginTop: 8 }}>Thinking…</Text> : undefined}
              keyboardDismissMode="interactive"
            />
          )}

          <View style={{ paddingHorizontal: 12, paddingBottom: 8, paddingTop: 4 }}>
            <Composer
              busy={busy}
              model={model}
              effort={effort}
              onPick={(m, e) => { setModel(m); setEffort(e); }}
              onSend={(t) => { send(t); }}
              onVoice={() => setVoiceOn(true)}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
      <VoiceMode visible={voiceOn} onClose={() => setVoiceOn(false)} onAsk={(t) => send(t, true)} />
    </SafeAreaView>
  );
}

function IconButton({ glyph, label, onPress }: { glyph: string; label: string; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed ? theme.raised : theme.surface, borderWidth: 1, borderColor: theme.border,
      })}>
      <Text style={{ color: theme.text, fontSize: 18 }}>{glyph}</Text>
    </Pressable>
  );
}

function useFirstName() {
  const [name, setName] = useState('');
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setName((data.user?.user_metadata?.first_name as string) ?? ''));
  }, []);
  return name;
}
