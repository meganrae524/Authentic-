// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Merges this device's iCloud data into your Authentic account:
//   Calendar events (2 weeks back, 8 weeks ahead), open Reminders, and Contacts.
// Every device signed into the same Authentic account adds its own data, tagged with a
// device name, so several iPhones/iPads/Macs (and several iCloud accounts) merge into one.
// Nothing is read until you tap Connect and allow access in iOS.

import { Platform } from 'react-native';
// Classic calendar functions: they also work in Expo Go (the newer ones don't).
import * as Calendar from 'expo-calendar/legacy';
import { Contact, ContactField, getPermissionsAsync as getContactsPermissions, requestPermissionsAsync as requestContactsPermissions } from 'expo-contacts';
import { supabase } from './supabase';
import { prefs } from './localPrefs';

export type SourceKey = 'calendar' | 'reminders' | 'contacts';
const DAY = 86_400_000;
const AUTO_SYNC_EVERY_MS = 30 * 60_000;

const deviceName = () =>
  prefs.deviceSource(Platform.OS === 'ios' ? (Platform.isPad ? 'iPad' : 'iPhone') : Platform.OS === 'macos' ? 'Mac' : 'Android');

export async function permissionStatus(): Promise<Record<SourceKey, boolean>> {
  if (Platform.OS === 'web') return { calendar: false, reminders: false, contacts: false };
  const [cal, rem, con] = await Promise.all([
    Calendar.getCalendarPermissionsAsync(),
    Platform.OS === 'ios' ? Calendar.getRemindersPermissionsAsync() : Promise.resolve({ granted: false }),
    getContactsPermissions(),
  ]);
  return { calendar: cal.granted, reminders: rem.granted, contacts: con.granted };
}

export async function connect(source: SourceKey): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const r =
    source === 'calendar' ? await Calendar.requestCalendarPermissionsAsync()
    : source === 'reminders' ? await Calendar.requestRemindersPermissionsAsync()
    : await requestContactsPermissions();
  if (r.granted) await syncNow();
  return r.granted;
}

const iso = (d: string | Date | null | undefined) => (d ? new Date(d).toISOString() : null);
const clip = (s: string | null | undefined, n: number) => (s ? s.slice(0, n) : null);

async function upsertInBatches(table: string, rows: Record<string, unknown>[], conflict: string) {
  for (let i = 0; i < rows.length; i += 400) {
    const { error } = await supabase.from(table).upsert(rows.slice(i, i + 400), { onConflict: conflict });
    if (error) throw error;
  }
}

/** Sync everything this device has permission for. Returns counts. */
export async function syncNow(): Promise<{ events: number; reminders: number; contacts: number }> {
  const counts = { events: 0, reminders: 0, contacts: 0 };
  if (Platform.OS === 'web') return counts;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return counts;

  const source = deviceName();
  const started = new Date().toISOString();
  const perms = await permissionStatus();

  // Calendar events
  if (perms.calendar) {
    const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    const calName = new Map(cals.map((c) => [c.id, c.title]));
    const now = Date.now();
    const events = cals.length ? await Calendar.getEventsAsync(cals.map((c) => c.id), new Date(now - 14 * DAY), new Date(now + 56 * DAY)) : [];
    const rows = events.map((e) => ({
      source, ext_id: `e:${e.id}:${iso(e.startDate)}`, kind: 'event',
      calendar: calName.get(e.calendarId) ?? null,
      title: e.title || '(no title)', starts_at: iso(e.startDate), ends_at: iso(e.endDate),
      all_day: !!e.allDay,
      location: clip(e.location, 300), notes: clip(e.notes, 1000), completed: false, synced_at: started,
    }));
    await upsertInBatches('synced_events', rows, 'user_id,source,ext_id');
    counts.events = rows.length;
  }

  // Reminders (open ones)
  if (perms.reminders && Platform.OS === 'ios') {
    const lists = await Calendar.getCalendarsAsync(Calendar.EntityTypes.REMINDER);
    const listName = new Map(lists.map((l) => [l.id, l.title]));
    const rows: Record<string, unknown>[] = [];
    if (lists.length) {
      const rems = await Calendar.getRemindersAsync(lists.map((l) => l.id), Calendar.ReminderStatus.INCOMPLETE, null, null);
      for (const r of rems) {
        rows.push({
          source, ext_id: `r:${r.id}`, kind: 'reminder', calendar: (r.calendarId && listName.get(r.calendarId)) || null,
          title: r.title || '(no title)', starts_at: iso(r.dueDate), ends_at: null, all_day: false,
          location: null, notes: clip(r.notes, 1000), completed: !!r.completed, synced_at: started,
        });
      }
    }
    await upsertInBatches('synced_events', rows, 'user_id,source,ext_id');
    counts.reminders = rows.length;
  }

  // Clear this device's events/reminders that no longer exist (deleted or completed on the phone).
  if (perms.calendar || perms.reminders) {
    await supabase.from('synced_events').delete().eq('source', source).lt('synced_at', started);
  }

  // Contacts
  if (perms.contacts) {
    const people = await Contact.getAllDetails([
      ContactField.FULL_NAME, ContactField.COMPANY, ContactField.JOB_TITLE,
      ContactField.PHONES, ContactField.EMAILS, ContactField.BIRTHDAY,
    ] as const);
    const rows = people
      .filter((p) => p.fullName || p.company)
      .map((p) => {
        const b = p.birthday;
        return {
          source, ext_id: p.id, name: (p.fullName || p.company || '').slice(0, 200),
          company: clip(p.company, 200), job_title: clip(p.jobTitle, 200),
          phones: (p.phones ?? []).map((x) => x.number).filter(Boolean).slice(0, 5),
          emails: (p.emails ?? []).map((x) => x.address).filter(Boolean).slice(0, 5),
          birthday: b ? `${b.year ? `${b.year}-` : ''}${String(b.month).padStart(2, '0')}-${String(b.day).padStart(2, '0')}` : null,
          synced_at: started,
        };
      });
    await upsertInBatches('synced_contacts', rows, 'user_id,source,ext_id');
    await supabase.from('synced_contacts').delete().eq('source', source).lt('synced_at', started);
    counts.contacts = rows.length;
  }

  prefs.setLastSync(Date.now());
  return counts;
}

/** Called when the app opens: syncs quietly if it's been a while. */
export async function autoSync() {
  if (Date.now() - prefs.lastSync() < AUTO_SYNC_EVERY_MS) return;
  try {
    await syncNow();
  } catch {
    // quiet: Settings shows the manual Sync button and any error
  }
}

/** Device calendar + reminders for today, read live (no network) for the Today board. */
export async function todayFromDevice(): Promise<{ id: string; kind: 'event' | 'reminder'; title: string; at: Date | null; calendar?: string }[]> {
  if (Platform.OS === 'web') return [];
  const perms = await permissionStatus();
  const out: { id: string; kind: 'event' | 'reminder'; title: string; at: Date | null; calendar?: string }[] = [];
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + DAY);
  if (perms.calendar) {
    const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    const names = new Map(cals.map((c) => [c.id, c.title]));
    const evs = cals.length ? await Calendar.getEventsAsync(cals.map((c) => c.id), start, end) : [];
    for (const e of evs) out.push({ id: `e${e.id}${String(e.startDate)}`, kind: 'event', title: e.title, at: new Date(e.startDate), calendar: names.get(e.calendarId) });
  }
  if (perms.reminders && Platform.OS === 'ios') {
    const lists = await Calendar.getCalendarsAsync(Calendar.EntityTypes.REMINDER);
    const listNames = new Map(lists.map((l) => [l.id, l.title]));
    const rems = lists.length
      ? await Calendar.getRemindersAsync(lists.map((l) => l.id), Calendar.ReminderStatus.INCOMPLETE, null, end)
      : [];
    for (const r of rems) {
      out.push({ id: `r${r.id}`, kind: 'reminder', title: r.title ?? '', at: r.dueDate ? new Date(r.dueDate) : null, calendar: r.calendarId ? listNames.get(r.calendarId) : undefined });
    }
  }
  return out.sort((a, b) => (a.at?.getTime() ?? Infinity) - (b.at?.getTime() ?? Infinity));
}
