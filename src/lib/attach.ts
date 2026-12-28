// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Attachments for chat: take a photo, pick photos, pick files (PDF, Word, Excel, PowerPoint, CSV,
// text, images), paste from the clipboard, or (web) paste / drag and drop straight into the chat.
// Everything is turned into base64 for the AI, and also saved to the person's private Files.
import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Clipboard from 'expo-clipboard';
import { readAsStringAsync } from 'expo-file-system/legacy';
import type { Attachment } from './ask';
import { DEMO, supabase } from './supabase';

const MAX_BYTES = 10 * 1024 * 1024; // per file (the AI accepts about 30 MB per message in total)
export const MAX_TOTAL_BASE64 = 26 * 1024 * 1024; // all attachments together, as sent

// Fast base64 → bytes (a plain loop; no per-character callbacks, so big files don't freeze the app).
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP = new Uint8Array(256);
for (let i = 0; i < B64.length; i++) LOOKUP[B64.charCodeAt(i)] = i;
export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const len = Math.floor((clean.length * 3) / 4);
  const out = new Uint8Array(len);
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = LOOKUP[clean.charCodeAt(i)], b = LOOKUP[clean.charCodeAt(i + 1)];
    const c = LOOKUP[clean.charCodeAt(i + 2)], d = LOOKUP[clean.charCodeAt(i + 3)];
    if (o < len) out[o++] = (a << 2) | (b >> 4);
    if (o < len) out[o++] = ((b & 15) << 4) | (c >> 2);
    if (o < len) out[o++] = ((c & 3) << 6) | d;
  }
  return out;
}

async function imageToAttachment(uri: string, name: string): Promise<Attachment> {
  try {
    // Width only: passing height: null breaks the web resizer ("source height is zero").
    const img = await ImageManipulator.manipulate(uri).resize({ width: 1600 }).renderAsync();
    const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
    if (!out.base64) throw new Error('empty');
    return { name: name.replace(/\.(heic|png|webp|gif)$/i, '.jpg'), type: 'image/jpeg', data: out.base64, uri: out.uri };
  } catch (e) {
    // The browser couldn't redraw it (an odd format or size): send the original picture instead.
    const m = /^data:([^;,]+)[^,]*,(.*)$/s.exec(uri);
    if (m) return { name, type: m[1], data: m[2], uri };
    throw e;
  }
}

// Everything the AI can read: photos, PDFs, Word, Excel, PowerPoint, CSV and plain text.
const OFFICE_TYPES: Record<string, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
const FILE_TYPES = ['application/pdf', 'image/*', 'text/*', 'application/json', 'text/csv', 'public.comma-separated-values-text', ...Object.values(OFFICE_TYPES)];

function typeFor(name: string, given?: string | null): string {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  if (OFFICE_TYPES[ext]) return OFFICE_TYPES[ext];
  if (given && given !== 'application/octet-stream') return given;
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'csv') return 'text/csv';
  if (/^(png|jpe?g|gif|webp|heic)$/.test(ext)) return `image/${ext === 'jpg' ? 'jpeg' : ext}`;
  return 'text/plain';
}

const readable = (type: string, name: string) =>
  type.startsWith('image/') || type === 'application/pdf' || type.startsWith('text/') || type === 'application/json' ||
  Object.values(OFFICE_TYPES).includes(type) || /\.(txt|md|csv|tsv|json|html?|xml|rtf)$/i.test(name);

/** Paste from the clipboard: an image becomes an attachment; text comes back to drop into the box. */
export async function pasteFromClipboard(): Promise<{ files: Attachment[]; text: string }> {
  if (await Clipboard.hasImageAsync().catch(() => false)) {
    const img = await Clipboard.getImageAsync({ format: 'jpeg', jpegQuality: 0.8 });
    if (img?.data) {
      const data = img.data.replace(/^data:[^,]*,/, '');
      if (data.length * 0.75 > MAX_BYTES) throw new Error('That image is too big to paste (max 10 MB).');
      return { files: [{ name: 'Pasted image.jpg', type: 'image/jpeg', data, uri: img.data }], text: '' };
    }
  }
  const text = await Clipboard.getStringAsync().catch(() => '');
  if (!text) throw new Error('Nothing to paste. Copy a photo or some text first.');
  return { files: [], text };
}

/** Web: a pasted or dropped file → attachment. */
export async function fromWebFile(file: File): Promise<Attachment | null> {
  const type = typeFor(file.name || 'Pasted image.png', file.type);
  const name = file.name || (type.startsWith('image/') ? 'Pasted image.png' : 'Pasted file');
  if (!readable(type, name)) throw new Error(`Authentic can't read ${name} yet. Try a photo, PDF, Word, Excel, PowerPoint or text file.`);
  if (file.size > MAX_BYTES) throw new Error(`${name} is too big (max 10 MB).`);
  const dataUrl: string = await new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = () => rej(new Error(`Couldn't read ${name}.`));
    fr.readAsDataURL(file);
  });
  if (type.startsWith('image/')) return imageToAttachment(dataUrl, name);
  return { name, type, data: dataUrl.replace(/^data:[^,]*,/, ''), uri: dataUrl };
}

export async function takePhoto(): Promise<Attachment[]> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('Allow the camera for Authentic in Settings to take a photo.');
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
  if (res.canceled || !res.assets?.[0]) return [];
  return [await imageToAttachment(res.assets[0].uri, 'Photo.jpg')];
}

export async function pickPhotos(): Promise<Attachment[]> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: true, selectionLimit: 6 });
  if (res.canceled) return [];
  return Promise.all(res.assets.slice(0, 6).map((a, i) => imageToAttachment(a.uri, a.fileName ?? `Photo ${i + 1}.jpg`)));
}

export async function pickFiles(): Promise<Attachment[]> {
  const res = await DocumentPicker.getDocumentAsync({
    type: FILE_TYPES,
    multiple: true,
    copyToCacheDirectory: true,
    base64: Platform.OS === 'web',
  });
  if (res.canceled) return [];
  const out: Attachment[] = [];
  for (const a of res.assets.slice(0, 4)) {
    if (a.size && a.size > MAX_BYTES) throw new Error(`${a.name} is too big (max 10 MB).`);
    if (!readable(typeFor(a.name, a.mimeType), a.name)) throw new Error(`Authentic can't read ${a.name} yet. Try a photo, PDF, Word, Excel, PowerPoint or text file.`);
    const type = typeFor(a.name, a.mimeType);
    if (type.startsWith('image/')) { out.push(await imageToAttachment(a.uri, a.name)); continue; }
    let data = '';
    if (Platform.OS === 'web') {
      if (!a.base64) throw new Error(`Couldn't read ${a.name}. Try again.`);
      data = a.base64.replace(/^data:[^,]*,/, '');
    }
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
    const bytes = base64ToBytes(f.data);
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

/** Signed urls for many files at once (thumbnails), keyed by path. */
export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await supabase.storage.from('files').createSignedUrls(paths, 3600);
  if (error) throw error;
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}

export async function deleteFile(path: string) {
  const { error } = await supabase.storage.from('files').remove([path]);
  if (error) throw error;
}

/** True when the message is just a path to a file on the person's device (a path can't be opened from here, the file has to be picked). */
export function looksLikeLocalPath(text: string): boolean {
  const t = text.trim().replace(/^["'`]|["'`]$/g, '');
  if (!t || t.length > 400 || /\n/.test(t)) return false;
  const start = /^(file:\/\/|~\/|\/(Users|home|storage|sdcard|var|private|Volumes|mnt)\/|[A-Za-z]:[\\/]|\\\\)/;
  const hasExt = /\.(pdf|docx?|xlsx?|pptx?|csv|tsv|txt|md|json|rtf|html?|png|jpe?g|gif|webp|heic)$/i.test(t);
  // Either a full path to a file, or a bare file name with a known extension and no spaces around it.
  return (start.test(t) && hasExt) || (/^[\w\-. ()]+\.(pdf|docx?|xlsx?|pptx?|csv|txt|md|json)$/i.test(t) && t.split(' ').length <= 6);
}
