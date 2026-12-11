// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// "/ideas": brain-dump a pile of ideas and Authentic sorts them, then queues only the ones the builder can really do.
// Owner only. The sorting is one free AI call; nothing is queued that isn't a clear, free, in-app change.
import { askAuthentic } from './ask';
import { addBuild } from './buildList';

export function ideasCommand(text: string): string | null {
  const m = text.trim().match(/^\/ideas?\b[\s:,-]*([\s\S]*)$/i);
  return m ? m[1].trim() : null;
}

type Verdict = 'build' | 'human' | 'skip';
type Item = { idea: string; verdict: Verdict; why: string; task?: string };

const RULES = `You triage app ideas for Authentic (an Expo React Native app + Supabase edge functions) and decide what the free auto-builder should build.
Verdict "build": ONE small, clear, self-contained change to app screens or existing backend functions; no paid service, no new account or API key, no database table or migration, no payments, no iPhone-only native module, no change to sign-in or account deletion. Write "task" as a precise instruction for a coder: which screen, what it does, what it looks like (olive green and baby pink theme, flat and calm), in 1-3 sentences. Split big ideas into separate small build items, one per item.
Verdict "human": needs something only a person can do (a developer account, a paid plan, an API key, Apple, a database table, a native iPhone change, a legal or licensing decision) or is too large to build safely in one go. "why" says exactly what is needed.
Verdict "skip": vague, duplicate, unsafe (covert tracking, accessing someone's accounts), or against the app's rules. "why" says why in one short line.
Reply with ONLY a JSON array, no other text: [{"idea":"short title","verdict":"build|human|skip","why":"one line","task":"only for build"}]`;

export async function triageIdeas(dump: string): Promise<{ queued: Item[]; human: Item[]; skipped: Item[] }> {
  const r = await askAuthentic(`${RULES}\n\nIDEAS:\n${dump.slice(0, 6000)}`, [], { model: 'haiku', effort: 'high' });
  const json = r.answer.match(/\[[\s\S]*\]/)?.[0];
  let items: Item[] = [];
  try { items = JSON.parse(json ?? '[]'); } catch { throw new Error("Couldn't sort those. Try again with the ideas in shorter lines."); }
  items = items.filter((i) => i && typeof i.idea === 'string' && ['build', 'human', 'skip'].includes(i.verdict));
  if (!items.length) throw new Error("Couldn't find anything to sort. Try again.");
  const queued: Item[] = [];
  for (const i of items.filter((x) => x.verdict === 'build' && x.task?.trim())) {
    try { await addBuild(i.task!.trim()); queued.push(i); } catch { /* left out; shows under human */ }
  }
  const done = new Set(queued);
  return {
    queued,
    human: items.filter((x) => x.verdict === 'human' || (x.verdict === 'build' && !done.has(x))),
    skipped: items.filter((x) => x.verdict === 'skip'),
  };
}

export function ideasSummary(r: Awaited<ReturnType<typeof triageIdeas>>): string {
  const line = (i: Item) => `- **${i.idea}**${i.why ? `: ${i.why}` : ''}`;
  const parts: string[] = [];
  parts.push(r.queued.length ? `**Queued to build (${r.queued.length}):**\n${r.queued.map((i) => `- ${i.idea}`).join('\n')}` : '**Nothing was safe to build on its own.**');
  if (r.human.length) parts.push(`**Needs you or Claude (${r.human.length}):**\n${r.human.map(line).join('\n')}`);
  if (r.skipped.length) parts.push(`**Skipped (${r.skipped.length}):**\n${r.skipped.map(line).join('\n')}`);
  parts.push('The queued ones build and go live on their own within about 30 minutes. See Menu → Build list.');
  return parts.join('\n\n');
}
