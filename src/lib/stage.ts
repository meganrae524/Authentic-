// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Contextual screen ("the stage"): reads what each ask is for and picks the tool that should take
// over the screen next to the chat. Ask for code and an editor slides up. Ask about your week and
// the chat shrinks to make room for a calendar. Ask for a list and a checklist you can tick appears.
// Ask to write something long and a distraction free canvas takes over the whole screen.
// Everything here runs on the device, instantly, before the answer even starts.
import { useReducer } from 'react';
import { Platform } from 'react-native';

export type StageKind = 'chat' | 'code' | 'calendar' | 'list' | 'canvas';
export type Tool = Exclude<StageKind, 'chat'>;

// On everywhere except the iPhone/iPad app until it ships in a build (App Store review in progress).
// Turn it on for iOS with EXPO_PUBLIC_STAGE_IOS=1.
export const STAGE = Platform.OS !== 'ios' || process.env.EXPO_PUBLIC_STAGE_IOS === '1';

const CODE = [
  /\b(code|coding|function|script|snippet|regex|refactor|debug|compile|syntax|stack ?trace|component|endpoint|api)\b/i,
  /\b(javascript|typescript|python|swift|kotlin|java|react|html|css|sql|json|bash|node|expo|supabase|rust|golang)\b/i,
  /\b(write|build|make|fix)\b.{0,30}\b(app|program|bot|website|web ?page|extension|query)\b/i,
  /```/,
];
const CALENDAR = [
  /\b(calendar|schedule|reschedule|appointments?|meetings?|availability|agenda)\b/i,
  /\bplan (out )?(my|the) (day|week|weekend|morning|afternoon|evening|month)\b/i,
  /\b(what'?s|what is|anything) (on|happening)\b.{0,20}\b(today|tomorrow|tonight|this week|next week|weekend)\b/i,
  /\b(am i|are we) (free|busy)\b/i,
  /\b(book|block|move)\b.{0,20}\b(time|slot|call|session|client)\b/i,
];
const LIST = [
  /\b(check ?list|to-?do( list)?|todo|packing list|grocery list|shopping list|bucket list)\b/i,
  /\b(make|give|write|build) (me )?(a |an )?(quick |short )?(list|steps)\b/i,
  /\bstep[- ]by[- ]step\b/i,
  /\bwhat do i need (to|for)\b/i,
];

const CANVAS = [
  /\b(write|draft|rewrite|compose|polish)\b.{0,40}\b(essay|letter|post|caption|story|speech|toast|bio|proposal|cover letter|article|blog|newsletter|script|poem|vows|eulogy|statement|announcement)\b/i,
  /\b(deep work|long ?form|first draft|help me write)\b/i,
];

const hits = (rules: RegExp[], text: string) => rules.reduce((n, r) => n + (r.test(text) ? 1 : 0), 0);

/** What this ask wants on screen. "chat" means: just talk, leave the screen as it is. */
export function detectStage(ask: string): StageKind {
  const t = ask.trim();
  if (!t) return 'chat';
  const code = hits(CODE, t);
  const cal = hits(CALENDAR, t);
  const list = hits(LIST, t);
  const canvas = hits(CANVAS, t);
  if (!code && !cal && !list && !canvas) return 'chat';
  // A code ask that mentions a meeting is still a code ask; ties go code > calendar > canvas > list.
  if (code >= cal && code >= list && code >= canvas) return 'code';
  if (cal >= list && cal >= canvas) return 'calendar';
  if (canvas >= list) return 'canvas';
  return 'list';
}

/** After (or while) the answer arrives: the answer itself can call for a tool. */
export function stageFromAnswer(answer: string, asked: StageKind): Tool | null {
  if (codeBlocks(answer).length) return 'code';
  if (asked === 'list' && checklist(answer).length >= 2) return 'list';
  if (asked === 'canvas' && answer.trim()) return 'canvas';
  return null;
}

export type CodeBlock = { lang: string; code: string; open: boolean };

/** Code blocks in an answer, including the one still being written while it streams. */
export function codeBlocks(text: string): CodeBlock[] {
  const out: CodeBlock[] = [];
  const re = /```[ \t]*([\w+#.-]*)[^\n]*\n([\s\S]*?)(```|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const code = m[2].replace(/\n$/, '');
    if (code.trim()) out.push({ lang: (m[1] || 'code').toLowerCase(), code, open: m[3] !== '```' });
    if (!m[0].length) break;
  }
  return out;
}

/** Bullet or numbered lines in an answer, cleaned of markdown, ready to tick off. */
export function checklist(text: string): string[] {
  const outside = text.replace(/```[\s\S]*?(```|$)/g, '');
  const items: string[] = [];
  for (const line of outside.split('\n')) {
    const m = line.match(/^\s*(?:[-*•]|\d{1,2}[.)]|\[[ xX]\])\s+(?:\[[ xX]\]\s+)?(.+)$/);
    if (!m) continue;
    const clean = m[1].replace(/\*\*|__|`|~~/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
    if (clean.length > 1) items.push(clean);
  }
  return items.slice(0, 40);
}

/** "Lunch with Sam 1:30pm" → a time on that day, if one is written. */
export function timeIn(text: string, day: Date): Date | null {
  const m = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)\b/i) ?? text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ap = (m[3] ?? '').toLowerCase();
  if (ap.startsWith('p') && h < 12) h += 12;
  if (ap.startsWith('a') && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  const d = new Date(day); d.setHours(h, min, 0, 0);
  return d;
}

export const STAGE_TITLE: Record<Tool, string> = {
  code: 'Code studio',
  calendar: 'Your week',
  list: 'Checklist',
  canvas: 'Canvas',
};

// ---------- The state machine ----------
// How much of the screen the tool takes:
//   half     = shares the screen (phone: bottom half, wide: right side)
//   full     = takes over, the chat shrinks to a strip (phone) or a narrow column (wide)
//   floating = a small card over the chat, the chat stays full size
export type TakeoverMode = 'full' | 'half' | 'floating';

export interface StageState {
  currentView: StageKind;
  takeoverMode: TakeoverMode;
  /** What the tool is showing: the answer it reads from, and the ask that opened it. */
  activePayload: { answerId: string | null; ask: string | null };
  /** The last tool used in this chat, so a pill can bring it back after it's put away. */
  lastTool: Tool | null;
  /** An answer they closed the tool on: it won't pop back up for that answer. */
  dismissedFor: string | null;
  /** Set when they picked a size themselves; it sticks for that tool. */
  chosenMode: Partial<Record<Tool, TakeoverMode>>;
}

export const DEFAULT_MODE: Record<Tool, TakeoverMode> = { code: 'half', calendar: 'half', list: 'floating', canvas: 'full' };

export type StageAction =
  | { type: 'ask'; tool: Tool; ask: string }                 // their ask called for a tool
  | { type: 'answer'; tool: Tool; answerId: string }         // the answer (or part of it) called for one
  | { type: 'mode'; mode: TakeoverMode }                     // they resized it
  | { type: 'close'; answerId: string | null }               // put it away (pill stays)
  | { type: 'reopen' }
  | { type: 'restore'; tool: Tool | null }                   // opened an old chat: pill only
  | { type: 'reset' };                                       // new chat

export const initialStage: StageState = {
  currentView: 'chat', takeoverMode: 'half', activePayload: { answerId: null, ask: null }, lastTool: null, dismissedFor: null, chosenMode: {},
};

const show = (s: StageState, tool: Tool, payload: Partial<StageState['activePayload']>): StageState => ({
  ...s,
  currentView: tool,
  lastTool: tool,
  takeoverMode: s.chosenMode[tool] ?? DEFAULT_MODE[tool],
  activePayload: { ...s.activePayload, ...payload },
});

export function stageReducer(s: StageState, a: StageAction): StageState {
  switch (a.type) {
    case 'ask':
      return show({ ...s, dismissedFor: null }, a.tool, { ask: a.ask, answerId: null });
    case 'answer':
      if (s.dismissedFor === a.answerId) return s;
      if (s.currentView === a.tool && s.activePayload.answerId === a.answerId) return s;
      return show(s, a.tool, { answerId: a.answerId });
    case 'mode':
      if (s.currentView === 'chat') return s;
      return { ...s, takeoverMode: a.mode, chosenMode: { ...s.chosenMode, [s.currentView]: a.mode } };
    case 'close':
      return { ...s, currentView: 'chat', dismissedFor: a.answerId ?? s.activePayload.answerId };
    case 'reopen':
      return s.lastTool ? show(s, s.lastTool, {}) : s;
    case 'restore':
      return { ...initialStage, chosenMode: s.chosenMode, lastTool: a.tool };
    case 'reset':
      return { ...initialStage, chosenMode: s.chosenMode };
  }
}

export const useStageMachine = () => useReducer(stageReducer, initialStage);
