// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Podcast: your own show. Upload audio, it's hosted free in Supabase storage, and a public RSS feed (the
// podcast-feed function) lets Apple Podcasts, Spotify and any other app subscribe.
import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { readAsStringAsync } from 'expo-file-system/legacy';
import { base64ToBytes } from './attach';
import { supabase, supabaseUrl } from './supabase';

export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
export type Show = { id: string; slug: string; title: string; description: string; author: string; email: string; explicit: boolean };
export type Episode = { id: string; title: string; description: string; audio_path: string; mime: string; bytes: number; duration_s: number | null; published: boolean; pub_date: string };

export const audioUrl = (path: string) => `${supabaseUrl}/storage/v1/object/public/podcast/${path}`;
export const feedUrl = (slug: string) => `${supabaseUrl}/functions/v1/podcast-feed?show=${slug}`;
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

export async function podcastReady(): Promise<boolean> {
  const { error } = await supabase.from('podcast_shows').select('id').limit(1);
  return !error;
}
export async function getShow(): Promise<Show | null> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data, error } = await supabase.from('podcast_shows').select('id, slug, title, description, author, email, explicit').eq('user_id', u.user.id).maybeSingle();
  if (error) throw error;
  return (data as Show) ?? null;
}
export async function saveShow(s: Omit<Show, 'id' | 'slug'> & { slug?: string }, existing: Show | null): Promise<Show> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('Sign in first.');
  const fields = { title: s.title.trim() || 'Authentic Uncensored', description: s.description.trim(), author: s.author.trim(), email: s.email.trim(), explicit: s.explicit };
  if (existing) {
    const { data, error } = await supabase.from('podcast_shows').update(fields).eq('id', existing.id).select('id, slug, title, description, author, email, explicit').single();
    if (error) throw error;
    return data as Show;
  }
  let slug = slugify(s.slug || fields.title);
  if (slug.length < 3) slug = `show-${Math.random().toString(36).slice(2, 7)}`;
  for (let i = 0; i < 3; i++) {
    const { data, error } = await supabase.from('podcast_shows').insert({ ...fields, slug }).select('id, slug, title, description, author, email, explicit').single();
    if (!error) return data as Show;
    if (error.code !== '23505') throw error;
    slug = `${slug.slice(0, 50)}-${Math.random().toString(36).slice(2, 6)}`;
  }
  throw new Error("Couldn't claim a feed address. Try a different show name.");
}
export async function listEpisodes(showId: string): Promise<Episode[]> {
  const { data, error } = await supabase.from('podcast_episodes').select('id, title, description, audio_path, mime, bytes, duration_s, published, pub_date').eq('show_id', showId).order('pub_date', { ascending: false }).limit(500);
  if (error) throw error;
  return (data ?? []) as Episode[];
}
export type Audio = { name: string; type: string; bytes: Uint8Array };
export async function pickAudio(): Promise<Audio | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['audio/*', 'video/mp4'], copyToCacheDirectory: true });
  if (r.canceled || !r.assets?.[0]) return null;
  const a = r.assets[0];
  if (a.size && a.size > MAX_AUDIO_BYTES) throw new Error('That file is over 50 MB. Export it smaller (MP3 or M4A) and try again.');
  let bytes: Uint8Array;
  if (Platform.OS === 'web') bytes = new Uint8Array(await (a.file ?? (await (await fetch(a.uri)).blob())).arrayBuffer());
  else bytes = base64ToBytes(await readAsStringAsync(a.uri, { encoding: 'base64' }));
  if (bytes.length > MAX_AUDIO_BYTES) throw new Error('That file is over 50 MB. Export it smaller (MP3 or M4A) and try again.');
  const ext = (a.name.split('.').pop() || '').toLowerCase();
  const type = a.mimeType && a.mimeType.startsWith('audio/') ? a.mimeType : ({ m4a: 'audio/x-m4a', mp4: 'audio/mp4', wav: 'audio/wav' } as Record<string, string>)[ext] || 'audio/mpeg';
  return { name: a.name, type, bytes };
}
/** Measures length in the browser so the feed can show it. Other platforms leave it blank. */
export function measureDuration(a: Audio): Promise<number | null> {
  if (Platform.OS !== 'web' || typeof Audio === 'undefined') return Promise.resolve(null);
  return new Promise((res) => {
    const url = URL.createObjectURL(new Blob([a.bytes as BlobPart], { type: a.type }));
    const el = new Audio();
    const done = (v: number | null) => { URL.revokeObjectURL(url); res(v); };
    el.preload = 'metadata';
    el.onloadedmetadata = () => done(isFinite(el.duration) ? Math.round(el.duration) : null);
    el.onerror = () => done(null);
    el.src = url;
  });
}
export async function addEpisode(show: Show, title: string, description: string, a: Audio): Promise<void> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('Sign in first.');
  const safe = a.name.replace(/[^A-Za-z0-9._-]/g, '_');
  const path = `${u.user.id}/${Date.now()}-${safe}`;
  const { error: upErr } = await supabase.storage.from('podcast').upload(path, a.bytes, { contentType: a.type, upsert: false });
  if (upErr) throw upErr;
  const duration_s = await measureDuration(a);
  const { error } = await supabase.from('podcast_episodes').insert({ show_id: show.id, title: title.trim(), description: description.trim(), audio_path: path, mime: a.type, bytes: a.bytes.length, duration_s });
  if (error) { await supabase.storage.from('podcast').remove([path]); throw error; }
}
export async function setPublished(id: string, published: boolean) {
  const { error } = await supabase.from('podcast_episodes').update({ published }).eq('id', id);
  if (error) throw error;
}
export async function removeEpisode(e: Episode) {
  await supabase.storage.from('podcast').remove([e.audio_path]);
  const { error } = await supabase.from('podcast_episodes').delete().eq('id', e.id);
  if (error) throw error;
}
export const fmtDur = (s: number | null) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '');
