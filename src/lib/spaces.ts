// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// The Spaces of a person's life. Same for everyone; "Everything" shows all of them together.
export const SPACES = [
  { key: 'all', name: 'Everything', icon: '✦', blurb: 'All of you at once' },
  { key: 'mind', name: 'Mind', icon: '◐', blurb: 'Feelings, stress, headspace' },
  { key: 'reflect', name: 'Reflect', icon: '❍', blurb: 'Talk it through, at your pace' },
  { key: 'relationships', name: 'Relationships', icon: '♡', blurb: 'People you love, hard talks' },
  { key: 'work', name: 'Work', icon: '◈', blurb: 'Career, projects, big decisions' },
  { key: 'health', name: 'Health', icon: '✚', blurb: 'Body, sleep, energy' },
  { key: 'money', name: 'Money', icon: '◎', blurb: 'Goals, budget, choices' },
  { key: 'growth', name: 'Growth', icon: '↗', blurb: "Learning, habits, who you're becoming" },
  { key: 'personal', name: 'Personal', icon: '○', blurb: 'Everything else' },
] as const;

export type SpaceKey = (typeof SPACES)[number]['key'];

export const ITEM_KINDS = {
  task: { label: 'Task' },
  goal: { label: 'Goal' },
  note: { label: 'Note' },
} as const;

export type ItemKind = keyof typeof ITEM_KINDS;

// Older entries may carry Space keys from earlier versions; show those as-is.
export const spaceName = (key: string) => SPACES.find((s) => s.key === key)?.name ?? key;
