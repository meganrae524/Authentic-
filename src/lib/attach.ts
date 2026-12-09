// Attachments for chat: take a photo, pick photos, or pick files (PDF, text, images).
// Everything is turned into base64 for the AI, and also saved to the person's private Files.
import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { readAsStringAsync } from 'expo-file-system/legacy';
import type { Attachment } from './ask';
import { DEMO, supabase } from './supabase';

const MAX_BYTES = 12 * 1024 * 1024;

async function imageToAttachment(uri: string, name: string): Promise<Attachment> {
  const img = await ImageManipulator.manipulate(uri).resize({ width: 1600, height: null }).renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
  return { name: name.replace(/\.(heic|png|webp|gif)$/i, '.jpg'), type: 'image/jpeg', data: out.base64 ?? '', uri: out.uri };
}

export async function takePhoto(): Promise<Attachment[]> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('Allow the camera for Authentic in Settings to take a photo.');
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
  if (res.canceled || !res.assets?.[0]) return [];
  return [await imageToAttachment(res.assets[0].uri, 'Photo.jpg')];
}

export async function pickPhotos(): Promise<Attachment[]> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: true, selectionLimit: 4 });
  if (res.canceled) return [];
  return Promise.all(res.assets.slice(0, 4).map((a, i) => imageToAttachment(a.uri, a.fileName ?? `Photo ${i + 1}.jpg`)));
}

export async function pickFiles(): Promise<Attachment[]> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'text/*', 'image/*', 'application/json'],
    multiple: true,
    copyToCacheDirectory: true,
  });
  if (res.canceled) return [];
  const out: Attachment[] = [];
  for (const a of res.assets.slice(0, 4)) {
    if (a.size && a.size > MAX_BYTES) throw new Error(`${a.name} is too big (max 12 MB).`);
    const type = a.mimeType ?? (a.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'text/plain');
    if (type.startsWith('image/')) { out.push(await imageToAttachment(a.uri, a.name)); continue; }
    let data = '';
    if (Platform.OS === 'web') data = (a.base64 ?? a.uri).replace(/^data:[^,]*,/, '');
    else data = await readAsStringAsync(a.uri, { encoding: 'base64' });
    out.push({ name: a.name, type, data, uri: a.uri });
  }
  return out;
}

/** Saves attachments to the person's private Files (shown in the You tab). Returns their storage paths. */
export async function saveToFiles(files: Attachment[]): Promise<Attachment[]> {
  if (DEMO || !files.length) return files;
  const { data } = await supabase.auth.getUser();
  const uid = data.user?.id;
  if (!uid) return files;
  return Promise.all(files.map(async (f) => {
    const path = `${uid}/${Date.now()}-${f.name.replace(/[^\w.\- ]+/g, '_')}`;
    const bytes = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0));
    const { error } = await supabase.storage.from('files').upload(path, bytes, { contentType: f.type, upsert: false });
    return error ? f : { ...f, path };
  }));
}

export type StoredFile = { name: string; path: string; size: number; created_at: string; type: string };

export async function listFiles(): Promise<StoredFile[]> {
  if (DEMO) return [];
  const { data } = await supabase.auth.getUser();
  const uid = data.user?.id;
  if (!uid) return [];
  const { data: items, error } = await supabase.storage.from('files').list(uid, { limit: 200, sortBy: { column: 'created_at', order: 'desc' } });
  if (error) throw error;
  return (items ?? []).filter((i) => i.name !== '.emptyFolderPlaceholder').map((i) => ({
    name: i.name.replace(/^\d+-/, ''),
    path: `${uid}/${i.name}`,
    size: Number(i.metadata?.size ?? 0),
    created_at: i.created_at ?? '',
    type: String(i.metadata?.mimetype ?? ''),
  }));
}

export async function openFileUrl(path: string) {
  const { data, error } = await supabase.storage.from('files').createSignedUrl(path, 600);
  if (error) throw error;
  return data.signedUrl;
}

export async function deleteFile(path: string) {
  const { error } = await supabase.storage.from('files').remove([path]);
  if (error) throw error;
}
