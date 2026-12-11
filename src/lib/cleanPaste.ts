// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Pasted text should land in the chat box as plain words: no **bold**, __bold__ or <b>/<strong> tags
// carried over from wherever it was copied.

export function cleanPaste(text: string): string {
  return text
    .replace(/<\/?(b|strong)(\s[^>]*)?>/gi, '')
    .replace(/\*\*([\s\S]+?)\*\*/g, '$1')
    // __bold__ only when it wraps a phrase, so code like __init__ is left alone.
    .replace(/(^|[^\w])__(?=\S)([^_\n]*\s[^_\n]*?)(?<=\S)__(?!\w)/g, '$1$2')
    .replace(/\*\*/g, '');
}

/** What was typed or pasted between the old and new value of a text box. */
export function insertedText(prev: string, next: string): { start: number; end: number; text: string } {
  let start = 0;
  const max = Math.min(prev.length, next.length);
  while (start < max && prev[start] === next[start]) start++;
  let tail = 0;
  while (tail < max - start && prev[prev.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
  return { start, end: next.length - tail, text: next.slice(start, next.length - tail) };
}

/**
 * Run on every change of the chat box. If more than a couple of characters arrived at once (a paste,
 * or dictation), clean just that part. Returns the text to keep and whether it was a paste.
 */
export function cleanChange(prev: string, next: string): { text: string; pasted: boolean } {
  const ins = insertedText(prev, next);
  if (ins.text.length < 2) return { text: next, pasted: false };
  const cleaned = cleanPaste(ins.text);
  return { text: next.slice(0, ins.start) + cleaned + next.slice(ins.end), pasted: true };
}
