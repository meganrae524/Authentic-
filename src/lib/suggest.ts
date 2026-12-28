// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Follow-up chips: up to 3 short next things to say, made from the last answer. One cheap call; any failure means no chips.
import { askAuthentic } from './ask';

export async function suggestFollowUps(question: string, answer: string): Promise<string[]> {
  if (answer.trim().length < 80) return [];
  try {
    const r = await askAuthentic(
      `Give 3 very short follow-ups (max 7 words each) the user might tap next, based on this exchange. Reply with ONLY a JSON array of 3 strings.\n\nUser: ${question.slice(0, 400)}\n\nAnswer: ${answer.slice(0, 1200)}`,
      [], { model: 'quick', effort: 'high' },
    );
    const raw = r.answer;
    const arr = JSON.parse(raw.slice(raw.indexOf('['), raw.lastIndexOf(']') + 1));
    return Array.isArray(arr) ? arr.filter((s) => typeof s === 'string' && s.trim().length > 2 && s.length < 70).slice(0, 3) : [];
  } catch { return []; }
}
