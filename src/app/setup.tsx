// Step-by-step setup guide. Opens once for every new person, and anytime from Settings → Setup guide.
// It teaches the app in plain steps and collects the few things Authentic needs to answer
// the way this person thinks (saved to their own memories, only they can see them).
import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { supabase } from '@/lib/supabase';
import { prefs } from '@/lib/localPrefs';
import { markSetupDone } from '@/lib/setupGate';
import { buildTheme, THEME_CHOICES, useTheme, type Theme } from '@/lib/theme';
import { canChangeIcon, currentIcon, ICON_PICKER, setIcon, type IconId } from '@/lib/appIcon';
import { display } from '@/lib/type';
import { AccentFill, Backdrop } from '@/components/Backdrop';

const HARD_NEWS = ['Straight and blunt', 'Gentle first, then the truth', 'Numbers and facts first', 'With a little humor'];
const TAKE_IN = ['Show me (visuals, examples)', 'Step by step', 'Big picture first', 'Short and to the point', 'Examples from my own life'];
const WHEN_STRESSED = ['Help me fix it fast', 'Help me calm down first', 'Talk it through with me', 'Give me space, then a plan', 'Remind me of the bigger picture'];
const HELP_WITH = ['Work', 'Running a business', 'Relationships', 'Money', 'Health', 'Creating and coding', 'Personal growth', 'Getting organized'];

const STEPS = 9;

export default function Setup() {
  const { theme, setTheme } = useTheme();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [news, setNews] = useState<string[]>([]);
  const [takeIn, setTakeIn] = useState<string[]>([]);
  const [stress, setStress] = useState<string[]>([]);
  const [helpWith, setHelpWith] = useState<string[]>([]);
  const [matters, setMatters] = useState('');
  const [saving, setSaving] = useState(false);
  const [icon, setIconState] = useState<IconId>(currentIcon());

  const finish = () => {
    markSetupDone();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const saveName = async () => {
    if (name.trim()) await supabase.auth.updateUser({ data: { first_name: name.trim() } }).catch(() => {});
  };

  const saveProfile = async () => {
    const rows = [
      news.length && { category: 'communication', content: `How they want hard news delivered: ${news.join('; ')}.` },
      takeIn.length && { category: 'communication', content: `How they take in information best: ${takeIn.join('; ')}.` },
      stress.length && { category: 'emotional', content: `When stressed, what helps them most: ${stress.join('; ')}.` },
      helpWith.length && { category: 'values', content: `What they want Authentic's help with most: ${helpWith.join(', ')}.` },
      matters.trim() && { category: 'values', content: `What matters most to them right now: ${matters.trim()}` },
    ].filter(Boolean) as { category: string; content: string }[];
    if (!rows.length) return;
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    await supabase.from('memories').insert(rows.map((r) => ({ ...r, user_id: data.user!.id })));
  };

  const next = async () => {
    Haptics.selectionAsync().catch(() => {});
    if (step === 2) await saveName();
    if (step === 3) { setSaving(true); await saveProfile().catch(() => {}); setSaving(false); }
    if (step >= STEPS - 1) return finish();
    setStep(step + 1);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom']}>
      <Backdrop />
      {/* Progress + skip */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8 }}>
        <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: theme.raised }}>
          <View style={{ width: `${((step + 1) / STEPS) * 100}%`, height: 4, borderRadius: 2, backgroundColor: theme.accent }} />
        </View>
        <Pressable onPress={finish} hitSlop={10} accessibilityRole="button">
          <Text style={{ color: theme.muted, fontSize: 15 }}>Skip</Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, maxWidth: 620, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600', letterSpacing: 1, marginBottom: 8 }}>STEP {step + 1} OF {STEPS}</Text>

          {step === 0 && (
            <Page theme={theme} title="Welcome to Authentic AI"
              body="Everything you use AI for: ask anything, write, code, research the web, plan. Plus emotional intelligence: it learns how your brain works and says things the way you need to hear them.">
              <Bullet theme={theme} text="Takes about 2 minutes." />
              <Bullet theme={theme} text="You can change anything later in Settings (☰ on the Chat screen)." />
              <Bullet theme={theme} text="Only you can see your data." />
            </Page>
          )}

          {step === 2 && (
            <Page theme={theme} title="What should it call you?" body="Your first name is enough.">
              <TextInput value={name} onChangeText={setName} placeholder="First name" placeholderTextColor={theme.muted}
                autoFocus autoCapitalize="words" returnKeyType="next" onSubmitEditing={next}
                style={{ color: theme.text, fontSize: 18, backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 14 }} />
            </Page>
          )}

          {step === 3 && (
            <Page theme={theme} title="How does your brain work?" body="This is what makes Authentic yours. Tap everything that fits (pick as many as you want), or skip any.">
              <Question theme={theme} q="When it's hard news, tell me…" options={HARD_NEWS} value={news} onPick={setNews} />
              <Question theme={theme} q="I take things in best when it's…" options={TAKE_IN} value={takeIn} onPick={setTakeIn} />
              <Question theme={theme} q="When I'm stressed, I need you to…" options={WHEN_STRESSED} value={stress} onPick={setStress} />
              <Question theme={theme} q="I want help most with…" options={HELP_WITH} value={helpWith} onPick={setHelpWith} />
              <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600', marginTop: 18, marginBottom: 8 }}>What matters most to you right now?</Text>
              <TextInput value={matters} onChangeText={setMatters} placeholder="Work, family, a goal, healing, money…" placeholderTextColor={theme.muted} multiline
                style={{ color: theme.text, fontSize: 16, minHeight: 70, backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 14 }} />
            </Page>
          )}

          {step === 1 && (
            <Page theme={theme} title="Pick your look" body="Tap one. You can switch anytime.">
              {THEME_CHOICES.map((c) => {
                const t = buildTheme(c.id);
                const on = c.id === theme.id;
                return (
                  <Pressable key={c.id} onPress={() => { Haptics.selectionAsync().catch(() => {}); setTheme(c.id); }}
                    accessibilityRole="radio" accessibilityState={{ checked: on }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, marginBottom: 10, backgroundColor: theme.surface, borderWidth: on ? 2 : 1, borderColor: on ? theme.accent : theme.border }}>
                    <View style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border }}>
                      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: t.accent }} />
                    </View>
                    <Text style={{ flex: 1, color: theme.text, fontSize: 16 }}>{c.label}</Text>
                    {on && <Text style={{ color: theme.accent, fontSize: 18, fontWeight: '700' }}>✓</Text>}
                  </Pressable>
                );
              })}
              {canChangeIcon ? (
                <>
                  <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600', marginTop: 14, marginBottom: 10 }}>App icon</Text>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    {ICON_PICKER.map((c) => {
                      const on = c.id === icon;
                      return (
                        <Pressable key={c.id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={c.label}
                          onPress={async () => { Haptics.selectionAsync().catch(() => {}); prefs.setIconPicked(true); if (await setIcon(c.id)) setIconState(c.id); }}
                          style={{ alignItems: 'center', gap: 6, flex: 1 }}>
                          <Image source={c.preview} style={{ width: 60, height: 60, borderRadius: 14, borderWidth: on ? 2 : 0, borderColor: theme.accent }} />
                          <Text style={{ color: on ? theme.text : theme.muted, fontSize: 11, textAlign: 'center' }}>{c.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}
            </Page>
          )}

          {step === 4 && (
            <Page theme={theme} title="Ask anything: type or talk" body="The Chat tab is home.">
              <Bullet theme={theme} text="Type in the box at the bottom and tap ↑ to send." />
              <Bullet theme={theme} text="Tap Talk (next to the box when it's empty) to have a spoken conversation, like a phone call. Tap the circle to interrupt, ✕ to end." />
              <Bullet theme={theme} text="Under the box, pick how it thinks: faster answers or its deepest thinking." />
              <Bullet theme={theme} text="Tap + to add a photo, take one with the camera, or attach a file like a PDF." />
              <Bullet theme={theme} text="✎ at the top starts a new chat. ☰ shows all your past chats, saved automatically." />
            </Page>
          )}

          {step === 5 && (
            <Page theme={theme} title="Connect your life" body="The more it knows, the more specific it gets. Everything stays private to you.">
              <Bullet theme={theme} text="Settings → Your data → allow Calendar, Reminders and Contacts → Sync now." />
              <Bullet theme={theme} text="Then ask things like “What's my week look like?” or “When is Sarah's birthday?”" />
              <Bullet theme={theme} text="Today tab: your calendar, reminders and to-dos in one calm list." />
              <Action theme={theme} label="Open Settings now" onPress={() => router.push('/settings')} />
            </Page>
          )}

          {step === 6 && (
            <Page theme={theme} title="Replies in your voice" body="Authentic writes replies to your texts and emails the way you would.">
              <Bullet theme={theme} text="Settings → Replies → paste a message or add a screenshot. It writes your reply, ready to send." />
              <Bullet theme={theme} text="Want it to answer on its own? Replies has a 3-minute iPhone Shortcut setup. Anything about money, plans or something personal always waits for you." />
              <Action theme={theme} label="Open Replies now" onPress={() => router.push('/replies')} />
            </Page>
          )}

          {step === 7 && (
            <Page theme={theme} title="It gets to know you" body="The You tab shows everything Authentic knows about you.">
              <Bullet theme={theme} text="As you talk, it remembers the important things you tell it, so you never have to repeat yourself." />
              <Bullet theme={theme} text="See, edit or delete any memory there, or type something you want it to know." />
              <Bullet theme={theme} text="Your photos and files live there too. Everything is private to you." />
            </Page>
          )}

          {step === 8 && (
            <Page theme={theme} title="You're set" body="Authentic is free. Ask anything, any time, and it keeps getting to know you.">
              <Bullet theme={theme} text="Try: “Here's what's on my mind…” or tap Talk and just start talking." />
              <Bullet theme={theme} text="See this guide again anytime: Settings → Setup guide." />
            </Page>
          )}
        </ScrollView>

        <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingBottom: 10, maxWidth: 620, width: '100%', alignSelf: 'center' }}>
          {step > 0 ? (
            <Pressable onPress={() => setStep(step - 1)} accessibilityRole="button"
              style={{ paddingVertical: 15, paddingHorizontal: 20, borderRadius: 14, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
              <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>Back</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={next} disabled={saving} accessibilityRole="button"
            style={{ flex: 1, paddingVertical: 15, borderRadius: 14, alignItems: 'center', backgroundColor: theme.accent, borderWidth: 1, borderColor: theme.accentRing,
              shadowColor: theme.accent, shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 5 } }}>
            <AccentFill radius={14} />
            <Text style={{ color: theme.onAccent, fontSize: 16, fontWeight: '700' }}>
              {saving ? 'Saving…' : step === 0 ? "Let's go" : step === STEPS - 1 ? 'Start chatting' : 'Next'}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Page({ theme, title, body, children }: { theme: Theme; title: string; body: string; children?: React.ReactNode }) {
  return (
    <View>
      <Text style={{ color: theme.text, ...display(30), marginBottom: 10 }}>{title}</Text>
      <Text style={{ color: theme.soft, fontSize: 16, lineHeight: 23, marginBottom: 20 }}>{body}</Text>
      {children}
    </View>
  );
}

function Bullet({ theme, text }: { theme: Theme; text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: theme.accent, marginTop: 8 }} />
      <Text style={{ flex: 1, color: theme.text, fontSize: 16, lineHeight: 23 }}>{text}</Text>
    </View>
  );
}

function Action({ theme, label, onPress }: { theme: Theme; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ alignSelf: 'flex-start', marginTop: 8, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: theme.accent }}>
      <Text style={{ color: theme.accent, fontSize: 15, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

function Question({ theme, q, options, value, onPick }: { theme: Theme; q: string; options: string[]; value: string[]; onPick: (v: string[]) => void }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600', marginBottom: 2 }}>{q}</Text>
      <Text style={{ color: theme.muted, fontSize: 12, marginBottom: 8 }}>Pick all that apply</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((o) => {
          const on = value.includes(o);
          return (
            <Pressable key={o} onPress={() => { Haptics.selectionAsync().catch(() => {}); onPick(on ? value.filter((x) => x !== o) : [...value, o]); }}
              accessibilityRole="checkbox" accessibilityState={{ checked: on }}
              style={{ paddingVertical: 9, paddingHorizontal: 13, borderRadius: 20, backgroundColor: on ? theme.accent : theme.surface, borderWidth: 1, borderColor: on ? theme.accentRing : theme.border }}>
              <Text style={{ color: on ? theme.onAccent : theme.text, fontSize: 14, fontWeight: on ? '600' : '400' }}>{on ? `✓ ${o}` : o}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
