// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Podcast: host your own show. Upload audio, play it in the app, and share the RSS link with Apple Podcasts and Spotify.
import { createElement, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { PODCAST_ENABLED } from '@/lib/flags';
import {
  addEpisode, audioUrl, feedUrl, fmtDur, getShow, listEpisodes, pickAudio, podcastReady, removeEpisode, saveShow, setPublished,
  type Audio, type Episode, type Show,
} from '@/lib/podcast';

export default function Podcast() {
  const { theme } = useTheme();
  const [ready, setReady] = useState<boolean | null>(null);
  const [show, setShow] = useState<Show | null>(null);
  const [eps, setEps] = useState<Episode[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('Authentic Uncensored');
  const [desc, setDesc] = useState('');
  const [author, setAuthor] = useState('');
  const [email, setEmail] = useState('');
  const [explicit, setExplicit] = useState(true);
  const [epTitle, setEpTitle] = useState('');
  const [epDesc, setEpDesc] = useState('');
  const [file, setFile] = useState<Audio | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const s = await getShow();
      setShow(s);
      if (s) { setTitle(s.title); setDesc(s.description); setAuthor(s.author); setEmail(s.email); setExplicit(s.explicit); setEps(await listEpisodes(s.id)); }
    } catch { setMsg("Couldn't load your show. Check your connection."); }
  }, []);
  useEffect(() => { podcastReady().then((ok) => { setReady(ok); if (ok) load(); }); }, [load]);

  const input = { color: theme.text, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, fontSize: 16 } as const;
  const btn = { backgroundColor: theme.accent, borderRadius: 12, paddingVertical: 12, alignItems: 'center' } as const;
  const ghost = { borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingVertical: 11, alignItems: 'center' } as const;
  const label = { color: theme.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 } as const;

  const saveShowNow = async () => {
    setBusy(true); setMsg('');
    try { const s = await saveShow({ title, description: desc, author, email, explicit }, show); setShow(s); setEditing(false); await load(); }
    catch (e) { setMsg((e as Error).message || "Couldn't save the show."); } finally { setBusy(false); }
  };
  const choose = async () => {
    setMsg('');
    try { const a = await pickAudio(); if (a) { setFile(a); if (!epTitle.trim()) setEpTitle(a.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')); } }
    catch (e) { setMsg((e as Error).message); }
  };
  const upload = async () => {
    if (!show || !file) return;
    if (!epTitle.trim()) { setMsg('Give the episode a title.'); return; }
    setBusy(true); setMsg('Uploading…');
    try { await addEpisode(show, epTitle, epDesc, file); setFile(null); setEpTitle(''); setEpDesc(''); setMsg('Published. It is in your feed now.'); setEps(await listEpisodes(show.id)); }
    catch (e) { setMsg((e as Error).message || "Couldn't upload that."); } finally { setBusy(false); }
  };
  const copy = async (text: string, note: string) => { await Clipboard.setStringAsync(text); setMsg(note); };
  const play = (e: Episode) => {
    if (Platform.OS === 'web') setPlaying(playing === e.id ? null : e.id);
    else Linking.openURL(audioUrl(e.audio_path)).catch(() => setMsg("Couldn't open that audio."));
  };

  const shell = (children: React.ReactNode) => (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 }}>
        <Text style={{ color: theme.text, ...display(28) }}>Podcast</Text>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.text, fontSize: 16 }}>✕</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
    </SafeAreaView>
  );

  if (!PODCAST_ENABLED) return shell(<Text style={{ color: theme.soft, fontSize: 15 }}>Podcast is coming to the iPhone app soon. It is on the web version now.</Text>);
  if (ready === null) return shell(<ActivityIndicator color={theme.accent} />);
  if (!ready) return shell(<Text style={{ color: theme.soft, fontSize: 15, lineHeight: 22 }}>Podcast needs its database tables first. Paste supabase/migrations/20261228b_podcast.sql into the Supabase SQL editor and run it, then come back.</Text>);

  const showForm = !show || editing;
  return shell(
    <>
      <Text style={{ color: theme.soft, fontSize: 15, lineHeight: 22 }}>Your own show. Upload audio, play it here, and Authentic hosts it free and gives you an RSS link for Apple Podcasts and Spotify.</Text>
      {showForm ? (
        <View style={{ gap: 10 }}>
          <Text style={label}>{show ? 'Edit show' : 'Set up your show'}</Text>
          <TextInput value={title} onChangeText={setTitle} placeholder="Show name" placeholderTextColor={theme.muted} style={input} />
          <TextInput value={desc} onChangeText={setDesc} placeholder="What's the show about?" placeholderTextColor={theme.muted} style={[input, { minHeight: 80, textAlignVertical: 'top' }]} multiline />
          <TextInput value={author} onChangeText={setAuthor} placeholder="Host name (shows in Apple and Spotify)" placeholderTextColor={theme.muted} style={input} />
          <TextInput value={email} onChangeText={setEmail} placeholder="Contact email (Apple requires one, it stays in the feed)" placeholderTextColor={theme.muted} style={input} autoCapitalize="none" keyboardType="email-address" />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: theme.text, fontSize: 15 }}>Explicit (uncensored)</Text>
            <Switch value={explicit} onValueChange={setExplicit} />
          </View>
          <Pressable onPress={saveShowNow} disabled={busy} accessibilityRole="button" style={btn}><Text style={{ color: theme.onAccent, fontWeight: '600' }}>{show ? 'Save show' : 'Create show'}</Text></Pressable>
          {show && <Pressable onPress={() => setEditing(false)} accessibilityRole="button" style={ghost}><Text style={{ color: theme.text }}>Cancel</Text></Pressable>}
        </View>
      ) : show && (
        <>
          <View style={{ padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, gap: 4 }}>
            <Text style={{ color: theme.text, ...display(22) }}>{show.title}</Text>
            {!!show.description && <Text style={{ color: theme.soft, fontSize: 14 }}>{show.description}</Text>}
            <Pressable onPress={() => setEditing(true)} accessibilityRole="button"><Text style={{ color: theme.accent, marginTop: 6 }}>Edit show</Text></Pressable>
          </View>

          <Text style={label}>New episode</Text>
          <Pressable onPress={choose} accessibilityRole="button" style={ghost}><Text style={{ color: theme.text }}>{file ? `Chosen: ${file.name}` : 'Choose audio file (MP3, M4A, WAV, up to 50 MB)'}</Text></Pressable>
          <TextInput value={epTitle} onChangeText={setEpTitle} placeholder="Episode title" placeholderTextColor={theme.muted} style={input} />
          <TextInput value={epDesc} onChangeText={setEpDesc} placeholder="Show notes" placeholderTextColor={theme.muted} style={[input, { minHeight: 70, textAlignVertical: 'top' }]} multiline />
          <Pressable onPress={upload} disabled={busy || !file} accessibilityRole="button" style={[btn, (!file || busy) && { opacity: 0.5 }]}>
            {busy ? <ActivityIndicator color={theme.onAccent} /> : <Text style={{ color: theme.onAccent, fontWeight: '600' }}>Upload and publish</Text>}
          </Pressable>

          {eps.length > 0 && <Text style={label}>Episodes</Text>}
          {eps.map((e) => (
            <View key={e.id} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: theme.border, gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                <Pressable onPress={() => play(e)} accessibilityRole="button" accessibilityLabel={`Play ${e.title}`} style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontSize: 16 }}>{playing === e.id ? '❚❚' : '▶'} {e.title}</Text>
                  <Text style={{ color: theme.muted, fontSize: 13 }}>{new Date(e.pub_date).toLocaleDateString()}{e.duration_s ? ` · ${fmtDur(e.duration_s)}` : ''}{e.published ? '' : ' · hidden from feed'}</Text>
                </Pressable>
                <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
                  <Pressable onPress={() => setPublished(e.id, !e.published).then(load).catch(() => setMsg("Couldn't update that."))} accessibilityRole="button"><Text style={{ color: theme.muted }}>{e.published ? 'Hide' : 'Show'}</Text></Pressable>
                  <Pressable onPress={() => { if (Platform.OS !== 'web' || globalThis.confirm?.(`Delete "${e.title}"?`)) removeEpisode(e).then(load).catch(() => setMsg("Couldn't delete that.")); }} accessibilityRole="button" accessibilityLabel="Delete"><Text style={{ color: theme.muted }}>✕</Text></Pressable>
                </View>
              </View>
              {playing === e.id && Platform.OS === 'web' && createElement('audio', { src: audioUrl(e.audio_path), controls: true, autoPlay: true, style: { width: '100%' } })}
            </View>
          ))}

          <Text style={label}>Get it on Apple Podcasts and Spotify</Text>
          <View style={{ padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, gap: 8 }}>
            <Text selectable style={{ color: theme.text, fontSize: 13 }}>{feedUrl(show.slug)}</Text>
            <Pressable onPress={() => copy(feedUrl(show.slug), 'RSS link copied.')} accessibilityRole="button" style={ghost}><Text style={{ color: theme.text }}>Copy RSS link</Text></Pressable>
            <Text style={{ color: theme.soft, fontSize: 13, lineHeight: 19 }}>
              Upload at least one episode and add a host name and email above. Then paste this link once into Apple Podcasts Connect (Add a show, then &ldquo;Add a show with an RSS feed&rdquo;) and Spotify for Creators (Add podcast, then &ldquo;I already have a podcast&rdquo;). After that every episode you upload shows up on its own. Apple and Spotify do a quick review the first time.
            </Text>
            <Pressable onPress={() => Linking.openURL('https://podcastsconnect.apple.com')} accessibilityRole="link"><Text style={{ color: theme.accent }}>Open Apple Podcasts Connect</Text></Pressable>
            <Pressable onPress={() => Linking.openURL('https://creators.spotify.com')} accessibilityRole="link"><Text style={{ color: theme.accent }}>Open Spotify for Creators</Text></Pressable>
          </View>
        </>
      )}
      {!!msg && <Text style={{ color: theme.muted, fontSize: 14 }}>{msg}</Text>}
    </>,
  );
}
