// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Search over the cheat-sheet data (command-line tools and shell one-liners). Pure TypeScript, so the app's
// Cheat sheets screen and the chat's "ask" function use exactly the same code.

const STOP = new Set("the and for with how what can you your that this from into when where which have make using use does terminal command commands shell line linux mac bash zsh need want run".split(" "));
const tokens = (q: string) => [...new Set((q.toLowerCase().match(/[a-z0-9_.+-]{2,}/g) ?? []).filter((w) => !STOP.has(w)))];

export type OneLiner = { tool: string; title: string; code: string };
export type Tool = { category: string; name: string; desc: string; url: string };

type Data = { ONELINERS: [string, string, string][]; TOOLS: [string, string, string, string][] };

function rank<T>(items: T[], words: string[], text: (t: T) => string, strong: (t: T) => string, limit: number): T[] {
  if (!words.length) return [];
  const scored: { t: T; s: number }[] = [];
  for (const t of items) {
    const body = text(t).toLowerCase();
    const head = strong(t).toLowerCase();
    let s = 0;
    for (const w of words) {
      if (head === w) s += 12;
      else if (head.includes(w)) s += 6;
      if (body.includes(w)) s += 2;
    }
    if (s > 0) scored.push({ t, s });
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.t);
}

/** True when a chat message is asking how to do something on the command line. */
export const WANTS_CHEATS = /\b(terminal|command[- ]?line|shell|bash|zsh|one[- ]?liner|cheat ?sheet|grep|awk|sed|chmod|curl|ssh|tar|cron|pip3?|python3?|git|nmap|dig|netstat|lsof|brew|sudo|regex|script)\b|how (do|can) i (run|install|find|kill|list|copy|move|delete|search|check)\b/i;

export function makeCheats(data: Data) {
  const ones: OneLiner[] = data.ONELINERS.map(([tool, title, code]) => ({ tool, title, code }));
  const tools: Tool[] = data.TOOLS.map(([category, name, desc, url]) => ({ category, name, desc, url }));
  function searchOneLiners(q: string, limit = 30): OneLiner[] {
    return rank(ones, tokens(q), (o) => `${o.tool} ${o.title} ${o.code}`, (o) => `${o.tool} ${o.title}`, limit);
  }
  function searchTools(q: string, limit = 40): Tool[] {
    return rank(tools, tokens(q), (t) => `${t.category} ${t.name} ${t.desc}`, (t) => t.name, limit);
  }




  /** A short block of matching one-liners and tools to put in front of the AI, or "" when nothing fits. */
  function cheatContext(message: string): string {
    if (!WANTS_CHEATS.test(message)) return "";
    const o = searchOneLiners(message, 4);
    const t = searchTools(message, 3);
    if (!o.length && !t.length) return "";
    const lines: string[] = [];
    for (const x of o) lines.push(`- ${x.tool}: ${x.title}\n  ${x.code.split("\n").slice(0, 4).join("\n  ").slice(0, 300)}`);
    for (const x of t) lines.push(`- Tool ${x.name}: ${x.desc.slice(0, 140)} (${x.url})`);
    return `\n\nCOMMAND-LINE CHEAT SHEET (from The Book of Secret Knowledge; use if it fits their question, ignore if not, and say "on a Mac" when a command is Linux-only):\n${lines.join("\n")}`;
  }
  return { searchOneLiners, searchTools, allOneLiners: () => ones, allTools: () => tools, cheatContext };
}

