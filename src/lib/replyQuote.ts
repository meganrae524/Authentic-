// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Reply to a specific message. The quote travels inside the message itself as a short "> " block,
// so Authentic sees exactly what you're answering, and the chat history shows it again when reopened
// (no database change needed). The id is kept while the chat is open so tapping the quote jumps to it.

export type ReplyQuote = { replyToMessageId?: string; who: string; text: string };

const HEAD = '> Replying to ';

/** Author + the first two lines (trimmed), like a text-message quote. */
export function quoteOf(id: string, who: string, content: string): ReplyQuote {
  const lines = content
    .replace(/```[\s\S]*?```/g, ' [code] ')
    .replace(/[*_`#>]+/g, '')
    .split('\n').map((l) => l.trim()).filter(Boolean);
  let text = lines.slice(0, 2).join('\n');
  if (text.length > 180) text = `${text.slice(0, 177).trimEnd()}…`;
  else if (lines.length > 2) text = `${text.replace(/[.…]+$/, '')}…`;
  return { replyToMessageId: id, who, text };
}

/** What gets sent and saved: the quote, a blank line, then what they wrote. */
export function withQuote(q: ReplyQuote, body: string): string {
  return `${HEAD}${q.who}:\n${q.text.split('\n').map((l) => `> ${l}`).join('\n')}\n\n${body}`;
}

/** Split a saved message back into its quote (if it has one) and what they wrote. */
export function splitQuote(content: string): { quote: ReplyQuote | null; body: string } {
  if (!content.startsWith(HEAD)) return { quote: null, body: content };
  const end = content.indexOf('\n\n');
  if (end < 0) return { quote: null, body: content };
  const lines = content.slice(0, end).split('\n');
  const who = lines[0].slice(HEAD.length).replace(/:$/, '').trim() || 'Authentic';
  const text = lines.slice(1).map((l) => l.replace(/^>\s?/, '')).join('\n');
  return { quote: { who, text }, body: content.slice(end + 2) };
}
