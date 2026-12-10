// Main chat screen: answers stream in word by word, every chat is saved to history,
// photos/files can be attached, and Talk opens voice mode.
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
// The native tab bar's own safe area (knows the tab bar's real height on iOS 26).
import { SafeAreaView as TabSafeArea } from 'react-native-screens/experimental';
import { WEB_TAB_INSET } from '@/lib/layout';
import { router, useLocalSearchParams } from 'expo-router';
import { streamAuthentic, type Attachment, type AuthenticReply, type ChatTurn, type Effort, type ModelKey } from '@/lib/ask';
import { saveToFiles } from '@/lib/attach';
import { listConversations, loadMessages } from '@/lib/chats';
import { loadPick } from '@/lib/pickStore';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import { useSpace } from '@/lib/spaceContext';
import { TAGLINE } from '@/lib/brand';
import { Composer } from '@/components/Composer';
import { VoiceMode } from '@/components/VoiceMode';
import { MessageView, type Message } from '@/components/MessageView';
import { Wordmark } from '@/components/Wordmark';
import { display } from '@/lib/type';
import { Aura } from '@/components/Aura';
import { DEPTHS, depthLevel } from '@/components/DepthDial';
import { Backdrop } from '@/components/Backdrop';
import { needsSetup } from '@/lib/setupGate';

let idCounter = 0;
const newId = (kind: string) => `${kind}${Date.now()}-${++idCounter}`;

const WHAT_IT_DOES = ['Ask anything', 'Talk out loud', 'Photos & files', 'Learns you', 'Replies in your voice', 'Investigates'];

const SUGGESTIONS = [
  { title: 'Talk something through', sub: "Something's on my mind", send: "Something's been on my mind. Can you help me talk it through?" },
  { title: 'Plan my week', sub: 'Around my energy', send: 'Help me plan my week around my energy, not just my calendar.' },
  { title: 'Write a hard message', sub: 'Kind and clear', send: 'Help me write a hard message that is kind but clear.' },
  { title: 'Build or code something', sub: 'Step by step', send: 'I want to build something. Help me plan it and write the code step by step.' },
  { title: 'Investigate something', sub: 'Scam, catfish or link check', send: "I want to check if something is legit: a person, a business, a message or a link. Walk me through it like an OSINT analyst, and tell me what to send you." },
  { title: 'Explain a document', sub: 'Medical, legal, anything', send: "I'm going to share a document (medical, legal or anything else). Explain it to me simply, tell me what actually matters, and what I should ask about it." },
];

export default function Chat() {
  const { theme } = useTheme();
  const { space } = useSpace();
  const initial = loadPick();
  const [model, setModel] = useState<ModelKey>(initial.model);
  const [effort, setEffort] = useState<Effort>(initial.effort);
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const list = useRef<FlatList<Message>>(null);
  // Follow the conversation to the newest message unless they've scrolled up to read.
  const stick = useRef(true);
  const [atBottom, setAtBottom] = useState(true);
  const toEnd = (animated = false) => { stick.current = true; setAtBottom(true); list.current?.scrollToEnd({ animated }); };
  const firstName = useFirstName();
  const { q, c, fresh } = useLocalSearchParams<{ q?: string; c?: string; fresh?: string }>();
  const lastAsked = useRef<string | null>(null);

  const [voiceOn, setVoiceOn] = useState(false);
  // Always the latest messages and chat id, so voice mode's back-and-forth keeps the whole conversation.
  const messagesRef = useRef<Message[]>([]);
  const convRef = useRef<string | null>(null);
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => { convRef.current = conversationId; }, [conversationId]);

  // Each send gets a number. Switching chats (new chat, or opening one from history) bumps it,
  // so an answer still streaming for the old chat can't write into the new one.
  const session = useRef(0);
  const wantChat = useRef<string | null>(null);

  const newChat = useCallback(() => {
    session.current++;
    wantChat.current = null;
    convRef.current = null;
    setMessages([]);
    setConversationId(null);
    setBusy(false);
  }, []);

  // Opened from chat history: load that conversation.
  useEffect(() => {
    if (!c) return;
    router.setParams({ c: undefined });
    if (c === convRef.current) return;
    wantChat.current = c;
    loadMessages(c).then((rows) => {
      if (wantChat.current !== c) return; // they opened a different chat meanwhile
      session.current++;
      convRef.current = c;
      setBusy(false);
      setConversationId(c);
      stick.current = true;
      setMessages(rows.map((r): Message => r.role === 'user'
        ? { id: r.id, role: 'user', content: r.content, files: (r.attachments ?? []).map((a) => ({ name: a.name, type: a.type })) }
        : {
            id: r.id, role: 'assistant', content: r.content,
            reply: r.meta?.knowledge ? {
              answer: r.content, knowledge: r.meta.knowledge, sources: r.meta.sources ?? [],
              model: r.meta.model ?? 'sonnet', effort: r.meta.effort ?? 'high',
            } : undefined,
          }));
    }).catch(() => {});
  }, [c]);

  // Pick up where you left off: reopen the last chat if it was used in the last 12 hours.
  useEffect(() => {
    if (c || fresh || q) return;
    listConversations().then((list) => {
      const last = list[0];
      if (!last || Date.now() - new Date(last.updated_at).getTime() > 12 * 3600_000) return;
      if (convRef.current || messagesRef.current.length || wantChat.current) return; // they already started something
      router.setParams({ c: last.id });
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // "New chat" from the menu (each tap sends a new value).
  const lastFresh = useRef<string | null>(null);
  useEffect(() => {
    if (!fresh || fresh === lastFresh.current) return;
    lastFresh.current = fresh;
    router.setParams({ fresh: undefined });
    setTimeout(newChat, 0);
  }, [fresh, newChat]);

  // Returns the answer text (voice mode reads it out loud), or null if it failed.
  const send = async (text: string, files: Attachment[] = [], voice = false): Promise<string | null> => {
    const history: ChatTurn[] = messagesRef.current
      .filter((m) => !(m.role === 'assistant' && (m.error || m.streaming)) && m.content)
      .map((m) => ({ role: m.role, content: m.content }));
    const aid = newId('a');
    const mine = ++session.current;
    const live = () => session.current === mine;
    stick.current = true;
    setMessages((prev) => [
      ...prev,
      { id: newId('u'), role: 'user', content: text, files: files.map((f) => ({ name: f.name, type: f.type, uri: f.uri })) },
      { id: aid, role: 'assistant', content: '', streaming: true, status: depthLevel(effort) === 2 ? 'Going all the way in…' : depthLevel(effort) === 1 ? 'Thinking deeper…' : 'Thinking…', depth: depthLevel(effort) },
    ]);
    setBusy(true);

    // Show the answer as it arrives, a few times a second (smooth, not a re-render per word).
    let pending = '';
    const flush = () => {
      if (!pending || !live()) return;
      const add = pending;
      pending = '';
      setMessages((prev) => prev.map((m) => (m.id === aid && m.role === 'assistant' ? { ...m, content: m.content + add } : m)));
    };
    const timer = setInterval(flush, 60);
    const setStatus = (s: string) => live() && setMessages((prev) => prev.map((m) => (m.id === aid && m.role === 'assistant' ? { ...m, status: s } : m)));

    try {
      const withPaths = files.length ? await saveToFiles(files).catch(() => files) : files;
      const reply: AuthenticReply = await streamAuthentic(text, history, { model, effort, space, voice, conversationId: convRef.current, attachments: withPaths }, {
        delta: (t) => { pending += t; },
        status: setStatus,
        conversation: (id) => { if (live()) { convRef.current = id; setConversationId(id); } },
      });
      clearInterval(timer);
      pending = '';
      if (live()) setMessages((prev) => prev.map((m) => (m.id === aid ? { id: aid, role: 'assistant', content: reply.answer, reply } : m)));
      return reply.answer;
    } catch (e) {
      clearInterval(timer);
      const msg = e instanceof Error ? e.message : String(e);
      if (live()) setMessages((prev) => prev.map((m) => (m.id === aid ? { id: aid, role: 'assistant', content: `Couldn't get an answer. ${msg}`, error: true } : m)));
      return null;
    } finally {
      if (live()) setBusy(false);
    }
  };

  // First time for this account: open the step-by-step setup guide (starts with picking your look).
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    let live = true;
    needsSetup().then((need) => {
      if (need && live) t = setTimeout(() => router.push('/setup'), 400);
    }).catch(() => {});
    return () => { live = false; if (t) clearTimeout(t); };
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
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg, paddingTop: WEB_TAB_INSET }} edges={['top']}>
      <Backdrop />
      {/* Top bar: new chat · logo + what it is · menu (chats + settings) */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 }}>
        <IconButton glyph="✎" label="New chat" onPress={newChat} />
        <View style={{ alignItems: 'center' }}>
          <Wordmark size={26} center />
          <Text style={{ color: theme.muted, fontSize: 11, marginTop: 4, letterSpacing: 0.3 }}>{TAGLINE}</Text>
        </View>
        <IconButton glyph="☰" label="Chats and settings" onPress={() => router.push('/menu')} />
      </View>

      <TabSafeArea edges={{ bottom: true }} style={{ flex: 1 }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          {messages.length === 0 ? (
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 16 }} keyboardShouldPersistTaps="handled">
              {/* The aura breathes behind the greeting, brighter the deeper it's set to think */}
              <View style={{ alignItems: 'center', justifyContent: 'center', minHeight: 150 }}>
                <Aura size={300} level={depthLevel(effort)} style={{ position: 'absolute' }} />
                <Text style={{ color: theme.text, ...display(32), textAlign: 'center' }}>
                  {firstName ? `Hey ${firstName}, what's on your mind?` : "What's on your mind?"}
                </Text>
                <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '700', letterSpacing: 1.6, marginTop: 10, textTransform: 'uppercase' }}>
                  {`${DEPTHS[depthLevel(effort)].name} mode · ${DEPTHS[depthLevel(effort)].hint}`}
                </Text>
              </View>
              <Text style={{ color: theme.soft, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 10, marginBottom: 14 }}>
                Everything you use an AI assistant for, plus it learns how your brain works and says things the way you need to hear them.
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginBottom: 22 }}>
                {WHAT_IT_DOES.map((w) => (
                  <View key={w} style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: theme.border }}>
                    <Text style={{ color: theme.muted, fontSize: 12 }}>{w}</Text>
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                {SUGGESTIONS.map((s) => (
                  <Pressable key={s.title} onPress={() => { send(s.send); }} disabled={busy}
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
            <View style={{ flex: 1 }}>
              <FlatList
                ref={list}
                data={messages}
                keyExtractor={(m) => m.id}
                renderItem={({ item }) => <MessageView m={item} />}
                contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 28 }}
                // Render the whole conversation so "go to the end" really lands at the end.
                initialNumToRender={Math.max(12, messages.length)}
                windowSize={41}
                removeClippedSubviews={false}
                contentInsetAdjustmentBehavior="never"
                automaticallyAdjustContentInsets={false}
                onContentSizeChange={() => { if (stick.current) list.current?.scrollToEnd({ animated: false }); }}
                onScroll={(e) => {
                  const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
                  const near = contentOffset.y + layoutMeasurement.height >= contentSize.height - 120;
                  stick.current = near;
                  if (near !== atBottom) setAtBottom(near);
                }}
                scrollEventThrottle={100}
                keyboardDismissMode="interactive"
                keyboardShouldPersistTaps="handled"
              />
              {!atBottom ? (
                <Pressable onPress={() => toEnd(true)} accessibilityRole="button" accessibilityLabel="Go to the latest message"
                  hitSlop={8}
                  style={({ pressed }) => ({ position: 'absolute', alignSelf: 'center', bottom: 14, width: 46, height: 46, borderRadius: 23, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.75 : 1, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } })}>
                  <Text style={{ color: theme.onAccent, fontSize: 22, fontWeight: '700', marginTop: -1 }}>↓</Text>
                </Pressable>
              ) : null}
            </View>
          )}

          <View style={{ paddingHorizontal: 12, paddingBottom: 8, paddingTop: 4 }}>
            <Composer
              busy={busy}
              model={model}
              effort={effort}
              onPick={(m, e) => { setModel(m); setEffort(e); }}
              onSend={(t, f) => { send(t, f); }}
              onVoice={() => setVoiceOn(true)}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
      </TabSafeArea>
      <VoiceMode visible={voiceOn} onClose={() => setVoiceOn(false)} onAsk={(t) => send(t, [], true)} />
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
