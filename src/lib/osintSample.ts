// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Sample report for preview mode (EXPO_PUBLIC_DEMO=1), used for screenshots only. Made-up data.
import type { OsintReport } from './osint';

export const SAMPLE_REPORT: OsintReport = {
  kind: 'url',
  target: 'https://bit.ly/guest-checkin-4417',
  checkedAt: '2026-12-10T18:00:00.000Z',
  verdict: { level: 'bad', headline: 'Several red flags. Treat this as unsafe until proven otherwise.' },
  signals: [
    { level: 'bad', text: 'Mentions "airbnb" but the real domain is airbnb-guest-verify.top, which isn\'t airbnb\'s.' },
    { level: 'bad', text: 'Domain was registered only 6 days ago.' },
    { level: 'warn', text: 'The .top ending is popular with spam and scam sites.' },
    { level: 'warn', text: 'Landing page asks for a password. Only sign in if the domain is exactly who you expect.' },
    { level: 'warn', text: 'Bounces through 3 redirects before landing.' },
    { level: 'info', text: 'bit.ly is a link shortener, so the real destination is hidden until you follow it.' },
  ],
  sections: [
    { title: 'Where it goes', rows: [
      { label: 'Start', value: 'https://bit.ly/guest-checkin-4417  (301)' },
      { label: 'Hop 1', value: 'http://trk-redirect.click/r?id=88a1  (302)' },
      { label: 'Hop 2', value: 'https://airbnb-guest-verify.top/  (302)' },
      { label: 'Hop 3', value: 'https://airbnb-guest-verify.top/reservation/confirm  (200)' },
    ] },
    { title: 'Domain', rows: [
      { label: 'Real domain', value: 'airbnb-guest-verify.top' },
      { label: 'Registered', value: '2026-12-04 (6 days ago)' },
      { label: 'Registrar', value: 'NameSilo, LLC' },
      { label: 'First archived', value: 'Never' },
    ] },
  ],
  sources: [
    { label: 'RDAP registration record', href: 'https://rdap.org/domain/airbnb-guest-verify.top' },
    { label: 'Fetched directly by Authentic (no tracking cookies sent)', href: 'https://airbnb-guest-verify.top/reservation/confirm' },
  ],
};
