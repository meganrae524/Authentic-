// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Phone numbers, emails and street addresses inside answers become underlined and tappable.
// Tap one for a menu: Call, Text, Copy, Add to contacts, Email, Open in Maps. Works on iPhone and web.
import { useState } from 'react';
import { Linking, Modal, Platform, Pressable, Text, View } from 'react-native';
import * as Contacts from 'expo-contacts';
import { useTheme } from '@/lib/theme';
import { SANS } from '@/lib/type';
import { copyText } from '@/lib/copy';

export type ContactKind = 'phone' | 'email' | 'address';
export type ContactPiece = { text: string; kind?: ContactKind };

const STREET = 'Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Court|Ct|Way|Place|Pl|Parkway|Pkwy|Highway|Hwy|Circle|Cir|Terrace|Trail|Square|Sq';
export const CONTACT_RE = new RegExp(
  [
    // email
    '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,}',
    // address: "123 Peachtree St NE, Atlanta, GA 30305" (city/state/zip optional)
    `\\b\\d{1,6}\\s+(?:[A-Za-z0-9.'-]+\\s+){0,4}?(?:${STREET})\\b\\.?(?:\\s+(?:NE|NW|SE|SW|N|S|E|W)\\b\\.?)?(?:\\s*(?:#|Apt\\.?|Suite|Ste\\.?|Unit)\\s*[\\w-]+)?(?:,\\s*[A-Za-z .'-]+,\\s*[A-Z]{2}(?:\\s+\\d{5}(?:-\\d{4})?)?)?`,
    // phone: (404) 555-1234, 404-555-1234, 404.555.1234, +1 404 555 1234, +44 20 7946 0958
    '(?<![\\w])(?:\\+\\d{1,3}[\\s.-]?)?(?:\\(\\d{3}\\)\\s?|\\d{3}[\\s.-])\\d{3}[\\s.-]\\d{4}(?![\\w])',
    '(?<![\\w])\\+\\d{1,3}(?:[\\s.-]?\\d{2,4}){2,4}(?![\\w])',
  ].join('|'),
  'g',
);

export function splitContacts(text: string): ContactPiece[] {
  const out: ContactPiece[] = [];
  let last = 0;
  for (const m of text.matchAll(CONTACT_RE)) {
    const s = m[0];
    const idx = m.index ?? 0;
    const kind: ContactKind = s.includes('@') ? 'email' : /[A-Za-z]{3}/.test(s) ? 'address' : 'phone';
    if (kind === 'phone' && s.replace(/\D/g, '').length < 7) continue;
    if (idx > last) out.push({ text: text.slice(last, idx) });
    out.push({ text: s, kind });
    last = idx + s.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

const digits = (s: string) => (s.trim().startsWith('+') ? '+' : '') + s.replace(/\D/g, '');
const mapsUrl = (a: string) =>
  Platform.OS === 'ios' ? `https://maps.apple.com/?q=${encodeURIComponent(a)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;

async function addToContacts(phone?: string, email?: string) {
  if (Platform.OS === 'web') {
    const vcf = `BEGIN:VCARD\nVERSION:3.0\nFN:New contact\n${phone ? `TEL:${digits(phone)}\n` : ''}${email ? `EMAIL:${email}\n` : ''}END:VCARD\n`;
    const a = globalThis.document.createElement('a');
    a.href = URL.createObjectURL(new Blob([vcf], { type: 'text/vcard' }));
    a.download = 'contact.vcf';
    a.click();
    return;
  }
  try {
    await Contacts.presentFormAsync(null, {
      phoneNumbers: phone ? [{ label: 'mobile', number: phone }] : undefined,
      emails: email ? [{ label: 'work', email }] : undefined,
    } as Contacts.Contact);
  } catch {
    await copyText((phone ?? email) as string);
  }
}

export function ContactText({ text, color }: { text: string; color: string }) {
  const { theme } = useTheme();
  const [open, setOpen] = useState<ContactPiece | null>(null);
  const pieces = splitContacts(text);
  if (!pieces.some((p) => p.kind)) return <Text style={{ color }}>{text}</Text>;

  const act = (fn: () => void | Promise<unknown>) => { setOpen(null); void fn(); };
  const v = open?.text ?? '';
  const items: { label: string; run: () => void | Promise<unknown> }[] = !open ? [] : open.kind === 'phone' ? [
    { label: 'Call', run: () => Linking.openURL(`tel:${digits(v)}`) },
    { label: 'Text', run: () => Linking.openURL(`sms:${digits(v)}`) },
    { label: 'Add to contacts', run: () => addToContacts(v) },
    { label: 'Copy', run: () => copyText(v) },
  ] : open.kind === 'email' ? [
    { label: 'Email', run: () => Linking.openURL(`mailto:${v}`) },
    { label: 'Add to contacts', run: () => addToContacts(undefined, v) },
    { label: 'Copy', run: () => copyText(v) },
  ] : [
    { label: 'Open in Maps', run: () => Linking.openURL(mapsUrl(v)) },
    { label: 'Copy', run: () => copyText(v) },
  ];

  return (
    <>
      {pieces.map((p, i) => p.kind ? (
        <Text key={i} accessibilityRole="link" onPress={() => setOpen(p)} onLongPress={() => setOpen(p)}
          style={{ color: theme.accent, textDecorationLine: 'underline', fontWeight: '500' }}>{p.text}</Text>
      ) : <Text key={i} style={{ color }}>{p.text}</Text>)}
      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <Pressable onPress={() => setOpen(null)} accessibilityLabel="Close menu"
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end', alignItems: 'center' }}>
          <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 480, backgroundColor: theme.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, paddingBottom: 30, gap: 8 }}>
            <Text style={{ color: theme.text, fontFamily: SANS, fontSize: 17, fontWeight: '700', marginBottom: 4 }}>{v}</Text>
            {items.map((it) => (
              <Pressable key={it.label} accessibilityRole="button" onPress={() => act(it.run)}
                style={{ backgroundColor: theme.raised, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16 }}>
                <Text style={{ color: theme.text, fontFamily: SANS, fontSize: 16, fontWeight: '600' }}>{it.label}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => setOpen(null)} style={{ paddingVertical: 12, alignItems: 'center' }}>
              <Text style={{ color: theme.muted, fontFamily: SANS, fontSize: 15 }}>Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
