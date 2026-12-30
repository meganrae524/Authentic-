// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Voice mode: talk to Authentic and hear it answer, back and forth, like ChatGPT's voice.
// Listen (speech → text on the device) → ask → speak the answer → listen again.
// Tap the circle to interrupt, ✕ to end. Works in the iPhone app and in Safari/Chrome on the web.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useTheme } from '@/lib/theme';

type Phase = 'starting' | 'listening' | 'thinking' | 'speaking' | 'paused' | 'error';

const LABEL: Record<Phase, string> = {
  starting: 'Getting ready…',
  listening: 'Listening',
  thinking: 'Thinking…',
  speaking: 'Tap to interrupt',
  paused: 'Tap the circle and talk',
  error: '',
};

// Turn an answer into something that sounds right out loud.
function forSpeech(text: string) {
  return text
    .replace(/```[\s\S]*?```/g, ' I put the code in the chat. ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_#>`|~]+/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 3000);
}

export function VoiceMode(props: {
  visible: boolean;
  onClose: () => void;
  /** Sends what they said; resolves with the answer text (or null if it failed). */
  onAsk: (text: string) => Promise<string | null>;
}) {
  const { theme } = useTheme();
  const [phase, setPhase] = useState<Phase>('starting');
  const [heard, setHeard] = useState('');
  const [said, setSaid] = useState('');
  const [problem, setProblem] = useState('');
  const phaseRef = useRef<Phase>('starting');
  const finalText = useRef('');
  const voiceId = useRef<string | undefined>(undefined);
  const open = useRef(false);
  const [pulse] = useState(() => new Animated.Value(0));
  const [spin] = useState(() => new Animated.Value(0));
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const [typed, setTyped] = useState('');

  const go = (p: Phase) => { phaseRef.current = p; setPhase(p); };

  // Gentle breathing circle; faster while listening.
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: phase === 'listening' ? 700 : 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: phase === 'listening' ? 700 : 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [phase, pulse]);

  // Slow swirl inside the orb, like ChatGPT's voice ball.
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin]);

  const listen = () => {
    if (!open.current) return;
    if (mutedRef.current) { go('paused'); return; }
    finalText.current = '';
    setHeard('');
    go('listening');
    ExpoSpeechRecognitionModule.start({ lang: 'en-US', interimResults: true, continuous: false, addsPunctuation: true });
  };

  const speak = (answer: string) => {
    if (!open.current) return;
    setSaid(answer);
    go('speaking');
    Speech.speak(forSpeech(answer), {
      language: 'en-US',
      voice: voiceId.current,
      rate: Platform.OS === 'ios' ? 0.52 : 1.0,
      onDone: () => { if (open.current && phaseRef.current === 'speaking') listen(); },
      onError: () => { if (open.current) listen(); },
    });
  };

  // Open / close
  useEffect(() => {
    if (!props.visible) return;
    open.current = true;
    mutedRef.current = false;
    (async () => {
      setMuted(false);
      setTyped('');
      setSaid('');
      setProblem('');
      go('starting');
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        setProblem(Platform.OS === 'web'
          ? 'Voice needs Safari or Chrome. You can still type in the chat.'
          : 'Speech recognition is off on this device. Turn on Siri & Dictation in Settings, then try again.');
        go('error');
        return;
      }
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        setProblem('Authentic needs the microphone and speech recognition to talk. Allow both in Settings → Authentic.');
        go('error');
        return;
      }
      try {
        // Best natural English voice on the device, if there is one.
        const voices = await Speech.getAvailableVoicesAsync();
        const en = voices.filter((v) => v.language?.startsWith('en-US'));
        voiceId.current = (en.find((v) => String(v.quality).toLowerCase().includes('enhanced')) ?? en[0])?.identifier;
      } catch { /* default voice */ }
      listen();
    })();
    return () => {
      open.current = false;
      ExpoSpeechRecognitionModule.abort();
      Speech.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.visible]);

  useSpeechRecognitionEvent('result', (e) => {
    const t = e.results[0]?.transcript ?? '';
    setHeard(t);
    if (e.isFinal) finalText.current = t;
  });

  useSpeechRecognitionEvent('end', async () => {
    if (!open.current || phaseRef.current !== 'listening') return;
    const text = finalText.current.trim();
    if (!text) { go('paused'); return; }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    go('thinking');
    const answer = await props.onAsk(text);
    if (!open.current) return;
    if (answer) speak(answer);
    else go('paused');
  });

  useSpeechRecognitionEvent('error', (e) => {
    if (!open.current) return;
    if (e.error === 'no-speech' || e.error === 'aborted' || e.error === 'speech-timeout') { if (phaseRef.current === 'listening') go('paused'); return; }
    if (e.error === 'not-allowed') setProblem('Allow the microphone and speech recognition for Authentic in Settings.');
    else setProblem("Couldn't hear you. Tap the circle to try again.");
    go(e.error === 'not-allowed' ? 'error' : 'paused');
  });

  // Tap the circle: interrupt the answer, stop listening early, or start talking.
  const tapCircle = () => {
    Haptics.selectionAsync().catch(() => {});
    setProblem('');
    if (phaseRef.current === 'speaking') { go('paused'); Speech.stop(); listen(); }
    else if (phaseRef.current === 'listening') ExpoSpeechRecognitionModule.stop();
    else if (phaseRef.current === 'paused') listen();
  };

  const toggleMute = () => {
    Haptics.selectionAsync().catch(() => {});
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    if (next && phaseRef.current === 'listening') { ExpoSpeechRecognitionModule.abort(); go('paused'); }
    else if (!next && phaseRef.current === 'paused') listen();
  };

  // Type while in voice mode; the answer is still spoken.
  const sendTyped = async () => {
    const text = typed.trim();
    if (!text || phaseRef.current === 'thinking') return;
    setTyped('');
    Speech.stop();
    ExpoSpeechRecognitionModule.abort();
    setHeard(text);
    go('thinking');
    const answer = await props.onAsk(text);
    if (!open.current) return;
    if (answer) speak(answer); else go('paused');
  };

  const close = () => {
    open.current = false;
    ExpoSpeechRecognitionModule.abort();
    Speech.stop();
    props.onClose();
  };

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, phase === 'listening' ? 1.1 : phase === 'speaking' ? 1.06 : 1.03] });
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const caption = phase === 'listening' || phase === 'thinking' ? heard : phase === 'speaking' ? said : '';
  const status = phase === 'error' ? 'Voice is off' : muted && phase === 'paused' ? 'Muted · type below' : LABEL[phase];

  return (
    <Modal visible={props.visible} animationType="fade" onRequestClose={close} presentationStyle="fullScreen">
      <SafeAreaView style={{ flex: 1, backgroundColor: '#0B0B0A' }} edges={['top', 'bottom', 'left', 'right']}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 }}>
          <Pressable onPress={tapCircle} accessibilityRole="button" accessibilityLabel={status || 'Voice'} disabled={phase === 'thinking' || phase === 'starting' || phase === 'error'}>
            <Animated.View style={{
              width: 200, height: 200, borderRadius: 100, overflow: 'hidden', backgroundColor: theme.accent,
              opacity: phase === 'thinking' || phase === 'paused' ? 0.7 : 1, transform: [{ scale }],
            }}>
              {/* Soft light band that slowly swirls, so the orb looks alive */}
              <Animated.View style={{ position: 'absolute', width: 320, height: 320, left: -60, top: -60, transform: [{ rotate }] }}>
                {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                  <View key={i} style={{ position: 'absolute', left: -40 + i * 6, width: 400 - i * 12, height: 400 - i * 12, top: 150 + i * 14, borderRadius: 200, backgroundColor: 'rgba(255,255,255,0.11)' }} />
                ))}
              </Animated.View>
            </Animated.View>
          </Pressable>
          <Text style={{ color: '#F3EFE6', fontSize: 17, fontWeight: '600', marginTop: 36 }}>{status}</Text>
          {problem ? (
            <Text style={{ color: '#CFCAC0', fontSize: 15, textAlign: 'center', marginTop: 10 }}>{problem}</Text>
          ) : caption ? (
            <Text numberOfLines={6} style={{ color: '#CFCAC0', fontSize: 16, lineHeight: 23, textAlign: 'center', marginTop: 12 }}>{caption}</Text>
          ) : null}
        </View>

        {/* Bottom bar like ChatGPT: type, mute, end */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 10 }}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: '#1C1C1A', borderRadius: 26, borderWidth: 1, borderColor: '#2E2E2B', paddingHorizontal: 16, height: 52 }}>
            <TextInput value={typed} onChangeText={setTyped} placeholder="Ask Authentic" placeholderTextColor="#8A877F"
              style={[{ flex: 1, color: '#F3EFE6', fontSize: 16 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]} returnKeyType="send" onSubmitEditing={sendTyped} selectionColor={theme.accent} />
            {typed.trim() ? (
              <Pressable onPress={sendTyped} hitSlop={8} accessibilityRole="button" accessibilityLabel="Send">
                <Text style={{ color: theme.accent, fontSize: 20, fontWeight: '700' }}>↑</Text>
              </Pressable>
            ) : null}
          </View>
          <Pressable onPress={toggleMute} accessibilityRole="button" accessibilityLabel={muted ? 'Unmute' : 'Mute'}
            style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: muted ? '#F3EFE6' : '#1C1C1A', borderWidth: 1, borderColor: '#2E2E2B' }}>
            <Text style={{ fontSize: 20, color: muted ? '#0B0B0A' : '#F3EFE6' }}>{muted ? '🔇' : '🎙'}</Text>
          </Pressable>
          <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="End voice"
            style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3EFE6' }}>
            <Text style={{ fontSize: 20, color: '#0B0B0A', fontWeight: '600' }}>✕</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
