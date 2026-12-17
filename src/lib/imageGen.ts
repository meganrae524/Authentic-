// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Real image generation, free and keyless (Pollinations). Only the words of the request are sent
// to the provider: never memories, profile, chat history or your photo.

/** "make me an image of…", "generate a headshot…", "draw…", "/image …" → the picture prompt, or null. */
export function imageRequest(text: string): string | null {
  const t = text.trim();
  if (!t || t.length > 1200) return null;
  const slash = t.match(/^\/(?:image|img|imagine|draw)\b\s*(.*)$/is);
  if (slash) return slash[1].trim();
  const verb = /^(?:please\s+|can you\s+|could you\s+|i want you to\s+|i need you to\s+)?(?:generate|create|make|draw|paint|render|design|produce|imagine)\b/i;
  const noun = /\b(images?|pictures?|photos?|headshots?|portraits?|illustrations?|artwork|logos?|posters?|wallpapers?|avatars?|drawings?|paintings?|renders?)\b/i;
  if (verb.test(t) && noun.test(t) && !/\b(code|script|function|app|spreadsheet|document|essay|email|plan)\b/i.test(t.split(noun)[0] ?? '')) {
    return t.replace(/^(?:please\s+|can you\s+|could you\s+)/i, '').replace(/\?$/, '');
  }
  return null;
}

/** Adds a quality nudge unless the user already asked for a specific style. */
function boost(prompt: string): string {
  const p = prompt.trim();
  if (/\b(sketch|cartoon|anime|pixel|watercolor|oil painting|3d|vector|flat|logo)\b/i.test(p)) return p;
  return `${p}, highly detailed, sharp focus, natural lighting, professional quality`;
}

/** Wide scenes get a landscape frame, portraits/people a tall one, everything else square. */
function frame(prompt: string): { w: number; h: number } {
  if (/\b(landscape|wallpaper|banner|scene|skyline|cityscape|panorama)\b/i.test(prompt)) return { w: 1344, h: 768 };
  if (/\b(portrait|headshot|selfie|person|woman|man|model|poster|avatar)\b/i.test(prompt)) return { w: 832, h: 1216 };
  return { w: 1024, h: 1024 };
}

export function imageUrl(prompt: string, seed = Math.floor(Math.random() * 1e6)): string {
  const { w, h } = frame(prompt);
  const p = encodeURIComponent(boost(prompt).slice(0, 900));
  // flux = Pollinations' best free model; enhance lets it expand short prompts into richer ones.
  return `https://image.pollinations.ai/prompt/${p}?model=flux&width=${w}&height=${h}&enhance=true&nologo=true&seed=${seed}`;
}

/** The chat answer for an image request: a markdown image the chat renders as a real picture. */
export function imageAnswer(prompt: string, hadPhoto: boolean): string {
  const alt = prompt.replace(/[\[\]()\n]/g, ' ').slice(0, 120).trim() || 'Generated image';
  const note = hadPhoto
    ? "\n\nHeads up: the free image engine makes a brand-new picture from your words. It can't copy your face from the photo you attached, so describe the look you want (hair, outfit, setting) and I'll keep refining."
    : '';
  return `![${alt}](${imageUrl(prompt)})\n\nHere you go. Tap the picture to open it bigger. Want a different one? Tell me what to change.${note}`;
}
