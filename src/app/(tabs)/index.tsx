// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Main chat screen: answers stream in word by word, every chat is saved to history,
// photos/files can be attached, and Talk opens voice mode.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, FlatList, Keyboard, KeyboardAvoidingView, LayoutAnimation, Platform, Pressable, ScrollView, Text, View, type KeyboardEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
// The native tab bar's own safe area (knows the tab bar's real height on iOS 26).
import { SafeAreaView as TabSafeArea } from 'react-native-screens/experimental';
import { WEB_TAB_INSET } from '@/lib/layout';
import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { streamAuthentic, toModelKey, type Attachment, type AuthenticReply, type ChatTurn, type Effort, type ModelKey } from '@/lib/ask';
import { saveToFiles } from '@/lib/attach';
import { listConversations, loadMessages, setConversationSpace, when, type Conversation } from '@/lib/chats';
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
import { needsSetup } from '@/lib/setupGate';
import { MoodWave } from '@/components/Feel';
import { FEEL, feelPrefs, moodTint, readMood, smoothMood, touchFor, useReduceMotion, type MoodRead, type VoiceStyle } from '@/lib/feel';
import { RING_MS, RING_ORDER, ringLooks, ringState } from '@/lib/moodRing';
import { loadWeek, logMood, type MoodDay } from '@/lib/moodData';
import { STAGE, codeBlocks, detectStage, stageFromAnswer, useStageMachine, type StageKind } from '@/lib/stage';
import { StageChip, StageFloat, StagePanel, useWide } from '@/components/Stage';
import { quoteOf, splitQuote, withQuote, type ReplyQuote } from '@/lib/replyQuote';
import { addBuild, addbuildCommand } from '@/lib/buildList';
import * as Haptics from 'expo-haptics';
import { EngagementBar, MoodPulse } from '@/components/Engagement';
import { suggestFollowUps } from '@/lib/suggest';
import { engage } from '@/lib/engagement';
import { buildIds, pendingBuildIds, watchBuild } from '@/lib/buildWatch';
import { agentGoal, continueAgent, resumeAgent, runAgent, saveAgentTurn, summarize, isWorking, type OnTask, type Task } from '@/lib/agentChat';
import { isOwner } from '@/lib/plan';
import { ideasCommand, ideasSummary, triageIdeas } from '@/lib/ideas';
import { imageAnswer, imageRequest } from '@/lib/imageGen';
import { fillDoc, savePdf } from '@/lib/docs';
import { useUserFlags } from '@/lib/userFlags';

let idCounter = 0;
const newId = (kind: string) => `${kind}${Date.now()}-${++idCounter}`;

// Extra tiles for people with the tester switch (set per email in the database).
const TESTER_TILES: { title: string; sub: string; send?: string; href?: Href }[] = [
  { title: 'Chat with Carrie', sub: 'File a case or talk it through', send: "Hi Carrie, I'd like to file a case. Can you help?" },
  { title: 'Podcast', sub: 'Host your show, Apple + Spotify feed', href: '/podcast' },
];

const WHAT_IT_DOES = ['Ask anything', 'Talk out loud', 'Photos & files', 'Learns you', 'Replies in your voice', 'Investigates'];

const SUGGESTIONS = [
  { title: 'Talk something through', sub: "Something's on my mind", send: "Something's been on my mind. Can you help me talk it through?" },
  { title: 'Plan my week', sub: 'Around my energy', send: 'Help me plan my week around my energy, not just my calendar.' },
  { title: 'Write a hard message', sub: 'Kind and clear', send: 'Help me write a hard message that is kind but clear.' },
  { title: 'Build or code something', sub: 'Step by step', send: 'I want to build something. Help me plan it and write the code step by step.' },
  { title: 'Investigate something', sub: 'Scam, catfish or link check', send: "I want to check if something is legit: a person, a business, a message or a link. Walk me through it like an OSINT analyst, and tell me what to send you." },
  { title: 'Explain a document', sub: 'Medical, legal, anything', send: "I'm going to share a document (medical, legal or anything else). Explain it to me simply, tell me what actually matters, and what I should ask about it." },
  { title: 'File a case', sub: 'Talk to Carrie', send: "Hi Carrie, I'd like to file a case. Can you help?" },
];

// One-tap shortcuts on the Chat home (the full list lives in Menu → Everything).
const QUICK: { icon: string; label: string; href: Href }[] = [
  { icon: '☾', label: 'Your day', href: '/day' },
  { icon: '✉', label: 'Replies', href: '/replies' },
  { icon: '⌘', label: 'Command', href: '/command' },
  { icon: '#', label: 'Workforce', href: '/workspace' },
  { icon: '◎', label: 'You', href: '/you' },
  { icon: '▦', label: 'Everything', href: '/hub' },
];

export default function Chat() {
  const { theme } = useTheme();
  const userFlags = useUserFlags();
  const { space } = useSpace();
  const initial = loadPick();
  const [model, setModel] = useState<ModelKey>(initial.model);
  const [effort, setEffort] = useState<Effort>(initial.effort);
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [searchAll, setSearchAll] = useState(false);
  const [doIt, setDoIt] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const list = useRef<FlatList<Message>>(null);
  // Follow the conversation to the newest message unless they've scrolled up to read.
  const stick = useRef(true);
  const ownerRef = useRef(false);
  useEffect(() => { isOwner().then((o) => { ownerRef.current = o; }); }, []);
  const [atBottom, setAtBottom] = useState(true);
  const toEnd = (animated = false) => { stick.current = true; setAtBottom(true); list.current?.scrollToEnd({ animated }); };
  const firstName = useFirstName();
  const { q, c, fresh } = useLocalSearchParams<{ q?: string; c?: string; fresh?: string }>();
  const lastAsked = useRef<string | null>(null);

  const [voiceOn, setVoiceOn] = useState(false);
  // Reply to a specific message: the one they picked, shown above the chat box until they send or cancel.
  const [replyTo, setReplyTo] = useState<ReplyQuote | null>(null);

  // Keyboard. iPhone: measure where the chat area really ends on screen and lift it by exactly the part
  // the keyboard covers (no guessing about top bars or tab bars). Phone browsers: same idea.
  const chatArea = useRef<React.ComponentRef<typeof View>>(null);
  const iosKb = useIosKeyboardLift(chatArea);
  const webKb = useWebKeyboard();

  // Emotional layer: their mood right now (smoothed), how they want it to talk, Deep Focus, their week.
  const [mood, setMood] = useState<MoodRead | null>(null);
  const [voiceStyle, setVoiceStyle] = useState<VoiceStyle>(() => feelPrefs.voiceStyle());
  const [focus, setFocus] = useState(false);
  const [week, setWeek] = useState<MoodDay[]>([]);
  const tint = FEEL ? moodTint(theme.accent, mood?.mood) : theme.accent;
  const [chrome] = useState(() => new Animated.Value(1));
  useEffect(() => {
    Animated.timing(chrome, { toValue: focus ? 0.1 : 1, duration: 700, useNativeDriver: true }).start();
  }, [focus, chrome]);
  const onHome = messages.length === 0;

  // Mood-ring header: the top bar fades (300 ms) between calm / focused / excited tints.
  const reduceMotion = useReduceMotion();
  const [ringOn, setRingOn] = useState(() => feelPrefs.moodRing());
  useFocusEffect(useCallback(() => { setRingOn(feelPrefs.moodRing()); }, []));
  const looks = ringLooks(theme);
  const ringIdx = RING_ORDER.indexOf(ringState(mood?.mood));
  const [ring] = useState(() => new Animated.Value(ringIdx));
  useEffect(() => {
    Animated.timing(ring, { toValue: ringIdx, duration: reduceMotion ? 0 : RING_MS, useNativeDriver: false }).start();
  }, [ringIdx, ring, reduceMotion]);
  const ringAt = (k: 'bg' | 'text' | 'muted') => ring.interpolate({ inputRange: [0, 1, 2], outputRange: RING_ORDER.map((s) => looks[s][k]) });
  const ringBg = ringOn ? ringAt('bg') : undefined;
  const barMuted = ringOn ? looks[RING_ORDER[ringIdx]].muted : theme.muted;

  // Contextual screen: the tool an ask calls for (code studio, calendar, checklist, canvas) takes
  // part or all of the screen. State machine lives in lib/stage.ts.
  const [stage, stageDo] = useStageMachine();
  const [stageTick, setStageTick] = useState(0);
  const [colH, setColH] = useState(0);
  const [composerH, setComposerH] = useState(0);
  const wide = useWide();
  let latest: Message | undefined;
  for (let k = messages.length - 1; k >= 0; k--) if (messages[k].role === 'assistant') { latest = messages[k]; break; }
  const latestStreaming = !!(latest && latest.role === 'assistant' && latest.streaming);
  useEffect(() => { if (onHome && FEEL && feelPrefs.moodRead()) loadWeek().then(setWeek).catch(() => {}); }, [onHome]);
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
    stageDo({ type: 'reset' });
    setReplyTo(null);
  }, [stageDo]);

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
      const lastA = [...rows].reverse().find((r) => r.role === 'assistant');
      const tool = STAGE && lastA ? stageFromAnswer(lastA.content, 'chat') : null;
      stageDo({ type: 'restore', tool });
      setConversationId(c);
      stick.current = true;
      setMessages(rows.map((r): Message => r.role === 'user'
        ? { id: r.id, role: 'user', content: r.content, files: (r.attachments ?? []).map((a) => ({ name: a.name, type: a.type, path: a.path ?? null })) }
        : {
            id: r.id, role: 'assistant', content: r.content,
            reply: r.meta?.knowledge ? {
              answer: r.content, knowledge: r.meta.knowledge, sources: r.meta.sources ?? [],
              model: toModelKey(r.meta.model), effort: r.meta.effort ?? 'high',
              memories: r.meta.memories, found: r.meta.found,
            } : undefined,
          }));
    }).catch(() => {});
  }, [c, stageDo]);

  // Chats save as you go on the server; the last few show on the home screen for one-tap reopening.
  const [recents, setRecents] = useState<Conversation[]>([]);
  useFocusEffect(useCallback(() => {
    listConversations().then((l) => setRecents(l.slice(0, 5))).catch(() => {});
  }, []));

  // Pick up where you left off: always reopen the last chat (it was saved as you went).
  useEffect(() => {
    if (c || fresh || q) return;
    listConversations().then((list) => {
      const last = list[0];
      if (!last) return;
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

  // Tells you in the chat when a change Authentic is building goes live (or fails). No build list to check.
  const watching = useRef(new Map<string, () => void>());
  const follow = (id: string) => {
    if (watching.current.has(id)) return;
    watching.current.set(id, watchBuild(id, (text) => {
      watching.current.delete(id);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setMessages((prev) => [...prev, { id: newId('a'), role: 'assistant', content: text }]);
    }));
  };
  useEffect(() => {
    pendingBuildIds().then((ids) => ids.forEach(follow)).catch(() => {});
    const w = watching.current;
    return () => { w.forEach((stop) => stop()); w.clear(); };
  }, []);

  // One agent turn: shows each step as it happens, then keeps the result in the chat history.
  const runAgentTurn = async (userText: string | null, go: (onTask: OnTask) => Promise<Task>, existing?: string, asThread = false): Promise<string | null> => {
    const aid = existing ?? newId('a');
    stick.current = true;
    const patch = (fn: (m: Message) => Message) => setMessages((prev) => prev.map((m) => (m.id === aid && m.role === 'assistant' ? fn(m) : m)));
    if (userText !== null) setMessages((prev) => [...prev, { id: newId('u'), role: 'user', content: userText }, { id: aid, role: 'assistant', content: '', streaming: true, status: 'Working on it…' }]);
    else patch((m) => ({ ...m, streaming: true, status: 'Working on it…' }));
    setBusy(true);
    // Side threads (started by the task, running side by side) are kept next to it, each as its own card.
    const upsert = (list: Task[] | undefined, t: Task) => (list?.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? t : x)) : [...(list ?? []), t]);
    const show = (t: Task, side: boolean, streaming: boolean) => patch((m) => (m.role !== 'assistant' ? m
      : side || asThread ? { ...m, threads: upsert(m.threads, t), streaming }
      : { ...m, content: t.message ?? '', agent: t, streaming, status: t.status === 'thinking' ? 'Thinking…' : 'Working on it…' }));
    try {
      const task = await go((t, side) => show(t, side, true));
      const answer = summarize(task);
      buildIds(task).forEach(follow);
      patch((m) => (m.role === 'assistant' ? { ...m, streaming: false, ...(asThread ? {} : { agent: task, content: task.message ?? '' }), ...(asThread ? { threads: upsert(m.threads, task) } : {}) } : m));
      if (userText !== null) {
        saveAgentTurn(convRef.current, userText, answer, task.id).then((id) => { if (id && id !== convRef.current) { convRef.current = id; setConversationId(id); } });
      }
      return task.message ?? answer;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (asThread) patch((m) => ({ ...m, streaming: false }));
      else patch((m) => ({ id: m.id, role: 'assistant', content: `Couldn't finish that. ${msg}`, error: true }));
      return null;
    } finally { setBusy(false); }
  };
  const agentTap = (taskId: string, o: { approve?: string[]; skip?: string[] }) => {
    const m = messagesRef.current.find((x): x is Extract<Message, { role: 'assistant' }> => x.role === 'assistant' && (x.agent?.id === taskId || !!x.threads?.some((t) => t.id === taskId)));
    if (m) runAgentTurn(null, (onTask) => resumeAgent(taskId, o, onTask), m.id, m.agent?.id !== taskId);
  };

  // Returns the answer text (voice mode reads it out loud), or null if it failed.
  const send = async (text: string, files: Attachment[] = [], voice = false, quote: ReplyQuote | null = null): Promise<string | null> => {
    engage('message');
    // "/addbuild …" (or "addbuild: …") goes straight onto Authentic's build list, no AI needed.
    const build = !files.length && ownerRef.current ? addbuildCommand(text) : null;
    if (build !== null) {
      const ack = newId('a');
      stick.current = true;
      setMessages((prev) => [...prev, { id: newId('u'), role: 'user', content: text }, { id: ack, role: 'assistant', content: '', streaming: true, status: 'Adding to your build list…' }]);
      let answer: string;
      try {
        if (!build) throw new Error('Type what you want built after addbuild, like: /addbuild make the send button bigger');
        await addBuild(build);
        answer = `Added to your build list: **${build}**\n\nIt gets built in order. Check Menu → Build list to see its real status.`;
      } catch (e) {
        answer = e instanceof Error ? e.message : "Couldn't add that to the build list.";
      }
      setMessages((prev) => prev.map((m) => (m.id === ack ? { id: ack, role: 'assistant', content: answer } : m)));
      return answer;
    }
    // Agent mode: "/do …", or a plain request like "deploy the functions", runs as a task with the tools, step by step.
    // "continue" right after an agent run that ran out of time or steps picks that task back up.
    const lastRun = [...messagesRef.current].reverse().find((m) => m.role === 'assistant' && m.agent);
    if (!files.length && !quote && !voice && lastRun?.role === 'assistant' && lastRun.agent && !isWorking(lastRun.agent) && /^(continue|keep going|go on|carry on)[.!]?$/i.test(text.trim())) {
      const taskId = lastRun.agent.id;
      return runAgentTurn(text, (onTask) => continueAgent(taskId, 'Continue where you left off.', onTask));
    }
    const goal = !files.length && !quote && !voice ? agentGoal(text) : null;
    if (goal !== null) {
      if (!goal) {
        setMessages((prev) => [...prev, { id: newId('u'), role: 'user', content: text }, { id: newId('a'), role: 'assistant', content: 'Tell me what to do after /do, like: /do deploy the latest functions, then tell me if they passed.' }]);
        return null;
      }
      const history = messagesRef.current.filter((m) => !(m.role === 'assistant' && (m.error || m.streaming)) && m.content).map((m) => ({ role: m.role, content: m.content }));
      return runAgentTurn(text, (onTask) => runAgent(goal, history, onTask));
    }
    // "/ideas …": sort a brain dump, queue what the builder can really build, and say what needs a person.
    const dump = !files.length && ownerRef.current ? ideasCommand(text) : null;
    if (dump !== null) {
      const ack = newId('a');
      stick.current = true;
      setMessages((prev) => [...prev, { id: newId('u'), role: 'user', content: text }, { id: ack, role: 'assistant', content: '', streaming: true, status: 'Sorting your ideas…' }]);
      let answer: string;
      try {
        if (!dump) throw new Error('Type your ideas after /ideas, like: /ideas a friends list, a dark mode, email sync');
        answer = ideasSummary(await triageIdeas(dump));
      } catch (e) {
        answer = e instanceof Error ? e.message : "Couldn't sort those.";
      }
      setMessages((prev) => prev.map((m) => (m.id === ack ? { id: ack, role: 'assistant', content: answer } : m)));
      return answer;
    }
    // "Make an image of…" returns a real picture from the free generator. Only the prompt leaves the device.
    const picture = !quote ? imageRequest(text) : null;
    if (picture !== null) {
      const aid2 = newId('a');
      stick.current = true;
      setMessages((prev) => [...prev,
        { id: newId('u'), role: 'user', content: text, files: files.map((f) => ({ name: f.name, type: f.type, uri: f.uri })) },
        { id: aid2, role: 'assistant', content: picture ? imageAnswer(picture, files.some((f) => f.type.startsWith('image/'))) : 'Tell me what to draw, like: /image a calm studio at sunrise' },
      ]);
      return null;
    }
    const content = quote ? withQuote(quote, text) : text;
    const history: ChatTurn[] = messagesRef.current
      .filter((m) => !(m.role === 'assistant' && (m.error || m.streaming)) && m.content)
      .map((m) => ({ role: m.role, content: m.content }));
    const aid = newId('a');
    const uid = newId('u');
    // Read how this message feels, on this device. Only the label is sent and saved, never why.
    const read = FEEL && feelPrefs.moodRead() && text ? smoothMood(readMood(text)) : null;
    if (read) { setMood(read); logMood(read.mood, read.strength); engage('mood'); }
    const asked: StageKind = STAGE ? detectStage(text) : 'chat';
    if (asked !== 'chat' && !voice) stageDo({ type: 'ask', tool: asked, ask: text });
    let sofar = '';
    const mine = ++session.current;
    const live = () => session.current === mine;
    stick.current = true;
    setMessages((prev) => [
      ...prev,
      { id: uid, role: 'user', content, files: files.map((f) => ({ name: f.name, type: f.type, uri: f.uri })) },
      { id: aid, role: 'assistant', content: '', streaming: true, status: searchAll ? 'Searching the web and your platforms…' : depthLevel(effort) === 2 ? 'Going all the way in…' : depthLevel(effort) === 1 ? 'Thinking deeper…' : 'Thinking…', depth: depthLevel(effort) },
    ]);
    setBusy(true);

    // Show the answer as it arrives, a few times a second (smooth, not a re-render per word).
    let pending = '';
    const flush = () => {
      if (!pending || !live()) return;
      const add = pending;
      pending = '';
      // Code starts arriving mid-answer: the studio slides up right then and fills as it's written.
      sofar += add;
      if (STAGE && !voice && asked !== 'code' && add.includes('`') && codeBlocks(sofar).length) stageDo({ type: 'answer', tool: 'code', answerId: aid });
      setMessages((prev) => prev.map((m) => (m.id === aid && m.role === 'assistant' ? { ...m, content: m.content + add } : m)));
    };
    const timer = setInterval(flush, 60);
    const setStatus = (s: string) => live() && setMessages((prev) => prev.map((m) => (m.id === aid && m.role === 'assistant' ? { ...m, status: s } : m)));
    // Waiting never looks frozen: the line changes as it goes (server steps win; this fills the quiet gaps).
    let gotServerStatus = false, gotText = false;
    const nudges = [
      setTimeout(() => { if (!gotText && !gotServerStatus) setStatus(searchAll ? 'Still searching…' : 'Working on it…'); }, 5000),
      setTimeout(() => { if (!gotText) setStatus('Taking a little longer, this is a big one…'); }, 15000),
    ];
    const endNudges = () => nudges.forEach(clearTimeout);

    try {
      const withPaths = files.length ? await saveToFiles(files).catch(() => files) : files;
      // Remember where each file was saved, so tapping it in the chat opens it.
      if (withPaths.some((f) => f.path) && live()) {
        setMessages((prev) => prev.map((m) => (m.id === uid && m.role === 'user'
          ? { ...m, files: withPaths.map((f) => ({ name: f.name, type: f.type, uri: f.uri, path: f.path ?? null })) } : m)));
      }
      const reply: AuthenticReply = await streamAuthentic(content, history, { model, effort, space, voice, conversationId: convRef.current, attachments: withPaths, mood: read, voiceStyle: FEEL ? voiceStyle : null, search: searchAll }, {
        delta: (t) => { if (!gotText) { gotText = true; endNudges(); setStatus('Writing…'); } pending += t; },
        status: (st) => { gotServerStatus = true; setStatus(st); },
        conversation: (id) => {
          if (!live()) return;
          const isNew = convRef.current !== id;
          convRef.current = id;
          setConversationId(id);
          // A new chat started inside a Space belongs to that Space.
          if (isNew && space !== 'all') setConversationSpace(id, space).catch(() => {});
        },
      });
      clearInterval(timer);
      endNudges();
      pending = '';
      if (live()) {
        setMessages((prev) => prev.map((m) => (m.id === aid ? { id: aid, role: 'assistant', content: reply.answer, reply } : m)));
        if (FEEL) touchFor(reply.answer, read, text);
        const tool = STAGE && !voice ? stageFromAnswer(reply.answer, asked) : null;
        if (tool) stageDo({ type: 'answer', tool, answerId: aid });
        setStageTick((t) => t + 1);
        if (!voice) suggestFollowUps(text, reply.answer).then((sg) => {
          if (sg.length && live()) setMessages((prev) => prev.map((m) => (m.id === aid && m.role === 'assistant' ? { ...m, suggestions: sg } : m)));
        });
      }
      return reply.answer;
    } catch (e) {
      clearInterval(timer);
      endNudges();
      const msg = e instanceof Error ? e.message : String(e);
      if (live()) setMessages((prev) => prev.map((m) => (m.id === aid ? { id: aid, role: 'assistant', content: `Couldn't get an answer. ${msg}`, error: true } : m)));
      return null;
    } finally {
      if (live()) setBusy(false);
    }
  };

  // Stop: ignore the rest of the answer, keep what already arrived.
  const stop = () => {
    session.current++;
    setBusy(false);
    setMessages((prev) => prev.map((m) => (m.role === 'assistant' && m.streaming
      ? { id: m.id, role: 'assistant', content: m.content || 'Stopped.', agent: m.agent, threads: m.threads } : m)));
  };
  // Re-ask from a message: drop it and everything after it, then send the text again.
  const redo = (fromId: string, text: string) => {
    if (busy) return;
    const i = messagesRef.current.findIndex((m) => m.id === fromId);
    if (i < 0) return;
    setMessages(messagesRef.current.slice(0, i));
    send(text);
  };
  const regenerate = (assistantId: string) => {
    const list = messagesRef.current;
    const i = list.findIndex((m) => m.id === assistantId);
    for (let j = i - 1; j >= 0; j--) {
      const u = list[j];
      if (u.role === 'user') { redo(u.id, splitQuote(u.content).body); return; }
    }
  };

  // Tap the quote on a reply → scroll back to the message it answers.
  const jumpTo = (quoted: string) => {
    const key = quoted.replace(/…$/, '').slice(0, 40);
    const i = messagesRef.current.findIndex((m) => {
      const body = m.role === 'user' ? splitQuote(m.content).body : m.content;
      return quoteOf(m.id, '', body).text.startsWith(key);
    });
    if (i < 0) return;
    stick.current = false;
    setAtBottom(false);
    list.current?.scrollToIndex({ index: i, viewPosition: 0.2, animated: true });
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

  const stageProps = {
    state: stage, dispatch: stageDo, hidden: focus,
    answer: latest?.content ?? '', answerId: latest?.id ?? 'none', streaming: latestStreaming,
    refreshKey: stageTick, space, tint, room: colH && composerH ? colH - composerH - 8 : undefined,
    onAsk: (t: string) => { if (!busy) send(t); },
  };
  const stagePanel = STAGE ? <StagePanel {...stageProps} /> : null;

  const makeDoc = async () => {
    if (busy) return;
    const last = messagesRef.current[messagesRef.current.length - 1];
    if (!last || last.role !== 'assistant') {
      setMessages((prev) => [...prev, { id: newId('a'), role: 'assistant', content: "Send me something first and I'll turn it into a clean document for you." }]);
      return;
    }
    const aid = newId('a');
    stick.current = true;
    setMessages((prev) => [...prev, { id: aid, role: 'assistant', content: '', streaming: true, status: 'Making a document…' }]);
    setBusy(true);
    try {
      const filled = await fillDoc(last.content, null);
      const note = await savePdf(filled);
      setMessages((prev) => prev.map((m) => m.id === aid ? { ...m, streaming: false, content: `${filled}\n\n${note}` } : m));
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong.';
      setMessages((prev) => prev.map((m) => m.id === aid ? { ...m, streaming: false, content: `Couldn't make the document. ${msg}`, error: true } : m));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg, paddingTop: WEB_TAB_INSET }} edges={['top']}>
      {/* Top bar: new chat · logo + what it is · menu (chats + settings) */}
      <View onTouchStart={Platform.OS === 'web' ? undefined : () => Keyboard.dismiss()}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 }}>
        {/* Two layers on purpose: one Animated view can't have a JS-driven color (ring) and a native-driven opacity (chrome),
            which made iOS throw "Attempting to run JS driven animation on animated node that has been moved to native". */}
        {FEEL ? <MoodPulse mood={mood?.mood} /> : null}
        {ringBg ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, opacity: chrome }}>
            <Animated.View style={{ flex: 1, backgroundColor: ringBg }} />
          </Animated.View>
        ) : null}
        <Animated.View style={{ flexDirection: 'row', gap: 8, opacity: chrome }}>
          <IconButton glyph="✎" label="New chat" onPress={newChat} />
        </Animated.View>
        <Animated.View style={{ alignItems: 'center', opacity: chrome }}>
          <Wordmark size={34} center />
          {/* Tagline only on the welcome screen, so the bar stays clean once a chat is going */}
          {onHome ? <Text style={{ color: barMuted, fontSize: 11, marginTop: 5, letterSpacing: 0.3 }}>{TAGLINE}</Text> : null}
        </Animated.View>
        <View style={{ flexDirection: 'row', gap: 2 }}>
          {FEEL ? (
            <View style={{ opacity: focus ? 0.45 : 1 }}>
              <IconButton glyph="◐" label={focus ? 'Leave Deep Focus' : 'Deep Focus: only the words'} onPress={() => setFocus((f) => !f)} />
            </View>
          ) : null}
          <Animated.View style={{ opacity: chrome }}>
            <IconButton glyph="☰" label="Chats and settings" onPress={() => router.push('/menu')} />
          </Animated.View>
        </View>
      </View>

      <TabSafeArea edges={{ bottom: true }} style={{ flex: 1 }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'android' ? 'height' : undefined} enabled={Platform.OS === 'android'}>
        <View ref={chatArea} collapsable={false} style={{ flex: 1, paddingBottom: iosKb }}>
        <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', justifyContent: 'center' }}>
        <View style={{ flex: 1, width: '100%', maxWidth: 760, alignSelf: wide ? 'stretch' : 'center' }}
          onLayout={(e) => setColH(e.nativeEvent.layout.height)}>
          {messages.length === 0 ? (
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 16 }} keyboardShouldPersistTaps="handled">
              {/* The aura breathes behind the greeting, brighter the deeper it's set to think */}
              <View style={{ alignItems: 'center', justifyContent: 'center', minHeight: 150 }}>
                <Aura size={300} level={depthLevel(effort)} style={{ position: 'absolute' }} />
                <Text style={{ color: theme.text, ...display(32), textAlign: 'center' }}>
                  {firstName ? `Hey ${firstName}, what's up?` : "Hey, what's up?"}
                </Text>
                <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '700', letterSpacing: 1.6, marginTop: 10, textTransform: 'uppercase' }}>
                  {`${DEPTHS[depthLevel(effort)].name} mode · ${DEPTHS[depthLevel(effort)].hint}`}
                </Text>
              </View>
              {/* Streak and today's ring live here too: the Today tab is hidden, so this is where you see them. */}
              <View style={{ alignSelf: 'center', width: '100%', maxWidth: 360 }}><EngagementBar /></View>
              <Text style={{ color: theme.soft, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 10, marginBottom: 14 }}>
                Everything you use an AI assistant for, plus it learns how your brain works and says things the way you need to hear them.
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, marginBottom: 16 }} contentContainerStyle={{ gap: 8 }}>
                {QUICK.map((qk) => (
                  <Pressable key={qk.label} onPress={() => router.push(qk.href)} accessibilityRole="button" accessibilityLabel={qk.label}
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: pressed ? theme.raised : theme.surface })}>
                    <Text style={{ color: theme.accent, fontSize: 15 }}>{qk.icon}</Text>
                    <Text style={{ color: theme.text, fontSize: 14, fontWeight: '600' }}>{qk.label}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              {recents.length ? (
                <View style={{ marginBottom: 14 }}>
                  <Text style={{ color: theme.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 6 }}>Recent chats</Text>
                  {recents.map((r) => (
                    <Pressable key={r.id} onPress={() => router.setParams({ c: r.id })} accessibilityRole="button" accessibilityLabel={`Open ${r.title}`}
                      style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                      <Text numberOfLines={1} style={{ color: theme.text, fontSize: 15, flex: 1, marginRight: 12 }}>{r.title}</Text>
                      <Text style={{ color: theme.muted, fontSize: 13 }}>{when(r.updated_at)}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginBottom: 22 }}>
                {WHAT_IT_DOES.map((w) => (
                  <View key={w} style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: theme.border }}>
                    <Text style={{ color: theme.muted, fontSize: 12 }}>{w}</Text>
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                {userFlags.tester ? TESTER_TILES.map((s) => (
                  <Pressable key={s.title} onPress={() => { if (s.href) router.push(s.href); else if (s.send) send(s.send); }} disabled={busy}
                    style={({ pressed }) => ({
                      flexBasis: '47%', flexGrow: 1, maxWidth: 340,
                      borderWidth: 1, borderColor: theme.border, backgroundColor: pressed ? theme.raised : theme.surface,
                      borderRadius: 18, paddingHorizontal: 16, paddingVertical: 14,
                    })}>
                    <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>{s.title}</Text>
                    <Text style={{ color: theme.muted, fontSize: 13, marginTop: 3 }}>{s.sub}</Text>
                  </Pressable>
                )) : null}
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
              {FEEL && week.length ? <MoodWave days={week} /> : null}
            </ScrollView>
          ) : (
            <View style={{ flex: 1 }}>
              <FlatList
                ref={list}
                data={messages}
                keyExtractor={(m) => m.id}
                renderItem={({ item, index }) => (
                  <MessageView m={item} focus={focus} tint={tint}
                    latest={item.role === 'assistant' && index === messages.length - 1}
                    onReply={item.content && !(item.role === 'assistant' && (item.streaming || item.error)) ? () => {
                      const body = item.role === 'user' ? splitQuote(item.content).body : item.content;
                      setReplyTo(quoteOf(item.id, item.role === 'user' ? 'You' : 'Authentic', body));
                    } : undefined}
                    onQuotePress={jumpTo}
                    onRegenerate={!busy && item.role === 'assistant' && !item.agent ? regenerate : undefined}
                    onEdit={!busy && item.role === 'user' ? redo : undefined}
                    onSuggest={!busy ? (t) => send(t) : undefined}
                    onAgentApprove={(taskId, ids) => agentTap(taskId, { approve: ids })}
                    onAgentSkip={(taskId, ids) => agentTap(taskId, { skip: ids })} />
                )}
                extraData={`${focus}${tint}`}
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
                onScrollToIndexFailed={({ index, averageItemLength }) => {
                  list.current?.scrollToOffset({ offset: index * averageItemLength, animated: true });
                }}
                keyboardDismissMode="interactive"
                keyboardShouldPersistTaps="handled"
              />
              {!atBottom && FEEL ? (
                <Pressable onPress={() => toEnd(true)} accessibilityRole="button" accessibilityLabel="Jump to latest" hitSlop={8}
                  style={({ pressed }) => ({ position: 'absolute', alignSelf: 'center', bottom: 14, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 16, borderRadius: 999, backgroundColor: tint, opacity: (pressed ? 0.75 : 1) * (focus ? 0.5 : 1), shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } })}>
                  <Text style={{ color: theme.onAccent, fontSize: 15, fontWeight: '700' }}>↓</Text>
                  <Text style={{ color: theme.onAccent, fontSize: 13.5, fontWeight: '700' }}>Jump to latest</Text>
                </Pressable>
              ) : !atBottom ? (
                <Pressable onPress={() => toEnd(true)} accessibilityRole="button" accessibilityLabel="Go to the latest message"
                  hitSlop={8}
                  style={({ pressed }) => ({ position: 'absolute', alignSelf: 'center', bottom: 14, width: 46, height: 46, borderRadius: 23, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.75 : 1, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } })}>
                  <Text style={{ color: theme.onAccent, fontSize: 22, fontWeight: '700', marginTop: -1 }}>↓</Text>
                </Pressable>
              ) : null}
              {STAGE ? <StageFloat {...stageProps} /> : null}
            </View>
          )}

          {!wide && !onHome ? stagePanel : null}
          {STAGE && !onHome && stage.lastTool && stage.currentView === 'chat' && !focus ? (
            <StageChip kind={stage.lastTool} tint={tint} onPress={() => stageDo({ type: 'reopen' })} />
          ) : null}
          <View style={{ paddingHorizontal: 12, paddingBottom: 8 + webKb, paddingTop: 4 }} onLayout={(e) => setComposerH(e.nativeEvent.layout.height)}>
            <Composer
              busy={busy}
              onStop={stop}
              model={model}
              effort={effort}
              onPick={(m, e) => { setModel(m); setEffort(e); }}
              onSend={(t, f) => { const q = replyTo; setReplyTo(null); const asTask = doIt && !f.length && !q && !t.startsWith('/'); if (doIt) setDoIt(false); send(asTask ? `/do ${t}` : t, f, false, q); }}
              doIt={doIt}
              onToggleDoIt={() => setDoIt((v) => !v)}
              replyTo={replyTo}
              searchAll={searchAll}
              onToggleSearch={() => setSearchAll((v) => !v)}
              onCancelReply={() => setReplyTo(null)}
              onVoice={() => setVoiceOn(true)}
              tint={tint}
              focus={focus}
              voiceStyle={voiceStyle}
              onVoiceStyle={(v) => { setVoiceStyle(v); feelPrefs.setVoiceStyle(v); }}
              onMakeDoc={makeDoc}
            />
          </View>
        </View>
        {wide && !onHome ? stagePanel : null}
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
        // Plain icons (no circles) so the logo is the one thing that stands out up top.
        width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed ? theme.raised : 'transparent',
      })}>
      <Text style={{ color: theme.soft, fontSize: 19 }}>{glyph}</Text>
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

// Phone browsers (the website on an iPhone): the keyboard shrinks the visible area without resizing the
// page, so lift the chat box by however much the keyboard covers.
// iPhone: when the keyboard comes up, find how far it overlaps the bottom of the chat area (measured on
// screen) and pad by that much, animated with the keyboard.
function useIosKeyboardLift(area: React.RefObject<React.ComponentRef<typeof View> | null>) {
  const [lift, setLift] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const animate = (e: KeyboardEvent) => {
      if (e.duration) LayoutAnimation.configureNext({ duration: e.duration, update: { type: LayoutAnimation.Types.keyboard } });
    };
    const show = Keyboard.addListener('keyboardWillChangeFrame', (e) => {
      area.current?.measureInWindow((_x, y, _w, h) => {
        // paddingBottom is inside the view, so y + h is the same with or without the lift.
        const covered = Math.max(0, Math.round(y + h - e.endCoordinates.screenY));
        animate(e);
        setLift(covered);
      });
    });
    const hide = Keyboard.addListener('keyboardWillHide', (e) => { animate(e); setLift(0); });
    return () => { show.remove(); hide.remove(); };
  }, [area]);
  return lift;
}

function useWebKeyboard() {
  const [pad, setPad] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const vv = window.visualViewport;
    // Only phones/tablets have an on-screen keyboard; leave computers alone.
    if (!vv || !window.matchMedia?.('(pointer: coarse)').matches) return;
    const update = () => {
      const covered = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      setPad(covered > 80 ? covered : 0);
    };
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update); };
  }, []);
  return pad;
}
