// Voice mode: talk to Authentic and hear it answer, back and forth, like ChatGPT's voice.
// Listen (speech → text on the device) → ask → speak the answer → listen again.
// Tap the circle to interrupt, ✕ to end. Works in the iPhone app and in Safari/Chrome on the web.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, Text, View } from 'react-native';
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

  const listen = () => {
    if (!open.current) return;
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
    (async () => {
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

  const close = () => {
    open.current = false;
    ExpoSpeechRecognitionModule.abort();
    Speech.stop();
    props.onClose();
  };

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, phase === 'listening' ? 1.12 : 1.05] });
  const caption = phase === 'listening' || phase === 'thinking' ? heard : phase === 'speaking' ? said : '';

  return (
    <Modal visible={props.visible} animationType="fade" onRequestClose={close} presentationStyle="fullScreen">
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom']}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8 }}>
          <Text style={{ color: theme.muted, fontSize: 14, fontWeight: '600', letterSpacing: 1 }}>VOICE</Text>
          <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel="End voice"
            style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
            <Text style={{ color: theme.text, fontSize: 18 }}>✕</Text>
          </Pressable>
        </View>

        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 }}>
          <Pressable onPress={tapCircle} accessibilityRole="button" accessibilityLabel={LABEL[phase] || 'Voice'} disabled={phase === 'thinking' || phase === 'starting' || phase === 'error'}>
            <Animated.View style={{
              width: 190, height: 190, borderRadius: 95, backgroundColor: theme.accent,
              opacity: phase === 'thinking' || phase === 'paused' ? 0.55 : 1,
              transform: [{ scale }], borderWidth: 1, borderColor: theme.accentRing,
            }} />
          </Pressable>
          <Text style={{ color: theme.text, fontSize: 18, fontWeight: '600', marginTop: 34 }}>{phase === 'error' ? 'Voice is off' : LABEL[phase]}</Text>
          {problem ? (
            <Text style={{ color: theme.soft, fontSize: 15, textAlign: 'center', marginTop: 10 }}>{problem}</Text>
          ) : caption ? (
            <Text numberOfLines={6} style={{ color: theme.soft, fontSize: 16, lineHeight: 23, textAlign: 'center', marginTop: 12 }}>{caption}</Text>
          ) : null}
        </View>

        <Text style={{ color: theme.muted, fontSize: 12, textAlign: 'center', paddingHorizontal: 30, paddingBottom: 14 }}>
          Your conversation also shows up in the chat. Turn your ringer on to hear answers.
        </Text>
      </SafeAreaView>
    </Modal>
  );
}
