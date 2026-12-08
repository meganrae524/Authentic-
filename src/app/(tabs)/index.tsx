// Main chat screen.
import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WEB_TAB_INSET } from '@/lib/layout';
import { router, useLocalSearchParams } from 'expo-router';
import { askAuthentic, type ChatTurn, type Effort, type ModelKey } from '@/lib/ask';
import { loadPick } from '@/lib/pickStore';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import { useSpace } from '@/lib/spaceContext';
import { SPACES } from '@/lib/spaces';
import { Composer } from '@/components/Composer';
import { MessageView, type Message } from '@/components/MessageView';

let idCounter = 0;
const newId = (kind: string) => `${kind}${++idCounter}`;

const SUGGESTIONS = ['Plan my week', 'Price my Airbnb for this weekend', 'What should I invest in long term?', 'Help me reply to a client'];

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

  const send = async (text: string) => {
    const history: ChatTurn[] = messages
      .filter((m) => !(m.role === 'assistant' && m.error))
      .map((m) => ({ role: m.role, content: m.content }));
    const userMsg: Message = { id: newId('u'), role: 'user', content: text };
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);
    try {
      const reply = await askAuthentic(text, history, { model, effort, space });
      setMessages((prev) => [...prev, { id: newId('a'), role: 'assistant', content: reply.answer, reply }]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setMessages((prev) => [...prev, { id: newId('e'), role: 'assistant', content: `Couldn't get an answer. ${msg}`, error: true }]);
    } finally {
      setBusy(false);
    }
  };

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
        <Pressable onPress={() => setMessages([])} hitSlop={10} accessibilityLabel="New chat">
          <Text style={{ color: theme.accent, fontSize: 15, fontWeight: '600' }}>New chat</Text>
        </Pressable>
        <Pressable onPress={() => setSpace('all')} disabled={space === 'all'} accessibilityLabel={space === 'all' ? 'Authentic' : `In ${spaceInfo.name}. Tap to see everything`} style={{ alignItems: 'center' }}>
          <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600', fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }) }}>
            Authentic
          </Text>
          {space !== 'all' ? (
            <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '600', marginTop: 1 }}>{spaceInfo.icon} {spaceInfo.name} ✕</Text>
          ) : null}
        </Pressable>
        <Pressable onPress={() => router.push('/settings')} hitSlop={10} accessibilityLabel="Settings">
          <Text style={{ color: theme.accent, fontSize: 22 }}>☰</Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          {messages.length === 0 ? (
            <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 24 }}>
              <Text style={{ color: theme.text, fontSize: 30, fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }), marginBottom: 20 }}>
                {firstName ? `Hey ${firstName}, what's on your mind?` : "What's on your mind?"}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {SUGGESTIONS.map((s) => (
                  <Pressable key={s} onPress={() => send(s)}
                    style={{ borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 }}>
                    <Text style={{ color: theme.soft, fontSize: 14 }}>{s}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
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
              onSend={send}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function useFirstName() {
  const [name, setName] = useState('');
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setName((data.user?.user_metadata?.first_name as string) ?? ''));
  }, []);
  return name;
}
