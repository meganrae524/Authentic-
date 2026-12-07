// The Spaces of your life. "Everything" shows all of them together.
export const SPACES = [
  { key: 'all', name: 'Everything', icon: '✦', blurb: 'Your whole life at once' },
  { key: 'salon', name: 'Salon', icon: '✂', blurb: 'Clients, color, extensions' },
  { key: 'airbnb', name: 'Airbnb', icon: '⌂', blurb: 'Stays, turnovers, guests' },
  { key: 'dealership', name: 'Dealership', icon: '◈', blurb: 'Cars, ops, team' },
  { key: 'boss', name: 'CEO', icon: '◆', blurb: 'His life and companies' },
  { key: 'personal', name: 'Personal', icon: '♡', blurb: 'Just you' },
] as const;

export type SpaceKey = (typeof SPACES)[number]['key'];

export const ITEM_KINDS = {
  task: { label: 'Task' },
  stay: { label: 'Stay' },
  client: { label: 'Client' },
  car: { label: 'Car' },
} as const;

export const spaceName = (key: string) => SPACES.find((s) => s.key === key)?.name ?? key;
