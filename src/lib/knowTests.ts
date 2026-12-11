// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Free, on-device personality tests. No AI, no cost. Results are saved as memories so Authentic
// answers in the way each person needs. Short forms, not clinical instruments.

export type Option = { text: string; key: string };
export type Question = { q: string; options: Option[] };
export type Test = { id: string; title: string; blurb: string; questions: Question[]; result: (counts: Record<string, number>) => { headline: string; memory: string } };

const top = (c: Record<string, number>) => Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';

const LOVE: Record<string, string> = { words: 'Words of affirmation', time: 'Quality time', gifts: 'Receiving gifts', acts: 'Acts of service', touch: 'Physical touch' };
const loveQ = (q: string, a: [string, string], b: [string, string]): Question => ({ q, options: [{ text: a[0], key: a[1] }, { text: b[0], key: b[1] }] });

export const TESTS: Test[] = [
  {
    id: 'love', title: 'Love language', blurb: '10 quick picks',
    questions: [
      loveQ('Which means more?', ['Hearing "I\'m proud of you"', 'words'], ['A day just the two of us', 'time']),
      loveQ('Which means more?', ['Someone handles a task for me', 'acts'], ['A thoughtful little gift', 'gifts']),
      loveQ('Which means more?', ['A long hug', 'touch'], ['A kind note or text', 'words']),
      loveQ('Which means more?', ['Undivided attention', 'time'], ['Someone doing the dishes without asking', 'acts']),
      loveQ('Which means more?', ['A gift that shows they listened', 'gifts'], ['Holding hands', 'touch']),
      loveQ('Which means more?', ['Being told what they love about me', 'words'], ['Someone helping me out of a jam', 'acts']),
      loveQ('Which means more?', ['A planned date', 'time'], ['A surprise souvenir', 'gifts']),
      loveQ('Which means more?', ['Cuddling on the couch', 'touch'], ['Spending an afternoon together', 'time']),
      loveQ('Which means more?', ['A compliment', 'words'], ['A hug hello', 'touch']),
      loveQ('Which means more?', ['They remembered something small I mentioned', 'gifts'], ['They took something off my plate', 'acts']),
    ],
    result: (c) => ({ headline: LOVE[top(c)] ?? 'Mixed', memory: `Love language (quick test): ${LOVE[top(c)] ?? 'mixed'}.` }),
  },
  {
    id: 'attach', title: 'Attachment style', blurb: '8 quick picks',
    questions: [
      { q: 'When someone I like goes quiet for a day…', options: [{ text: 'I assume they\'re busy', key: 'secure' }, { text: 'I worry I did something', key: 'anxious' }, { text: 'I barely notice, I like space', key: 'avoidant' }] },
      { q: 'Getting really close to someone feels…', options: [{ text: 'Good and natural', key: 'secure' }, { text: 'Great, but I fear losing it', key: 'anxious' }, { text: 'A little suffocating', key: 'avoidant' }] },
      { q: 'In a disagreement I tend to…', options: [{ text: 'Talk it through calmly', key: 'secure' }, { text: 'Need quick reassurance', key: 'anxious' }, { text: 'Pull away until it passes', key: 'avoidant' }] },
      { q: 'Needing help from someone feels…', options: [{ text: 'Fine, we lean on each other', key: 'secure' }, { text: 'Like a risk they\'ll get tired of me', key: 'anxious' }, { text: 'Like I should handle it alone', key: 'avoidant' }] },
      { q: 'After a great date I…', options: [{ text: 'Enjoy it and let things unfold', key: 'secure' }, { text: 'Check my phone for a text', key: 'anxious' }, { text: 'Want a few days to myself', key: 'avoidant' }] },
      { q: 'My partner wants more time together. I…', options: [{ text: 'Talk about what works for both', key: 'secure' }, { text: 'Say yes, I always want more', key: 'anxious' }, { text: 'Feel crowded', key: 'avoidant' }] },
      { q: 'Sharing feelings is…', options: [{ text: 'Easy enough', key: 'secure' }, { text: 'Easy, I overshare then regret it', key: 'anxious' }, { text: 'Hard, I keep it in', key: 'avoidant' }] },
      { q: 'When a relationship ends I…', options: [{ text: 'Hurt, then recover', key: 'secure' }, { text: 'Replay everything for weeks', key: 'anxious' }, { text: 'Move on fast, shut it away', key: 'avoidant' }] },
    ],
    result: (c) => { const k = top(c); const n = k === 'secure' ? 'Secure' : k === 'anxious' ? 'Anxious' : 'Avoidant'; return { headline: n, memory: `Attachment style (quick test): leans ${n.toLowerCase()}.` }; },
  },
  {
    id: 'energy', title: 'How you recharge and decide', blurb: '8 quick picks',
    questions: [
      { q: 'After a long day I recharge by…', options: [{ text: 'Being with people', key: 'out' }, { text: 'Being alone', key: 'in' }] },
      { q: 'I make big decisions with…', options: [{ text: 'Logic and pros and cons', key: 'head' }, { text: 'How it feels and who it affects', key: 'heart' }] },
      { q: 'I prefer…', options: [{ text: 'A plan', key: 'plan' }, { text: 'Going with the flow', key: 'flow' }] },
      { q: 'In a group I usually…', options: [{ text: 'Start conversations', key: 'out' }, { text: 'Listen first', key: 'in' }] },
      { q: 'Feedback lands best when it is…', options: [{ text: 'Direct and factual', key: 'head' }, { text: 'Warm and considerate', key: 'heart' }] },
      { q: 'My desk and calendar are…', options: [{ text: 'Organized', key: 'plan' }, { text: 'Chaos that works', key: 'flow' }] },
      { q: 'A free Saturday sounds like…', options: [{ text: 'Plans with friends', key: 'out' }, { text: 'A quiet day at home', key: 'in' }] },
      { q: 'When a friend is upset I…', options: [{ text: 'Help solve it', key: 'head' }, { text: 'Sit with them in it', key: 'heart' }] },
    ],
    result: (c) => {
      const a = (c.out ?? 0) >= (c.in ?? 0) ? 'recharges around people' : 'recharges alone';
      const b = (c.head ?? 0) >= (c.heart ?? 0) ? 'decides with logic first' : 'decides with feeling first';
      const d = (c.plan ?? 0) >= (c.flow ?? 0) ? 'likes a plan' : 'likes to go with the flow';
      return { headline: `${a}, ${b}, ${d}`, memory: `Temperament (quick test): ${a}; ${b}; ${d}.` };
    },
  },
];

export function score(test: Test, picks: string[]) {
  const counts: Record<string, number> = {};
  picks.forEach((k) => { counts[k] = (counts[k] ?? 0) + 1; });
  return test.result(counts);
}
