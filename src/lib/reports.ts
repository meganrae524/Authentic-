// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Let a person flag an Authentic answer that was wrong, harmful, or off.
// Apple requires a way to report objectionable AI content (App Store Guideline 1.2).
import { DEMO, supabase } from './supabase';

export const REPORT_REASONS = [
  { key: 'wrong', label: 'This is wrong or made up' },
  { key: 'harmful', label: 'Harmful or unsafe' },
  { key: 'offensive', label: 'Offensive or hateful' },
  { key: 'sexual', label: 'Sexual or inappropriate' },
  { key: 'other', label: 'Something else' },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]['key'];

// Record a report of one answer. Keeps the person's own row (RLS); never blocks the UI on failure.
export async function reportAnswer(content: string, reason: ReportReason, note?: string): Promise<boolean> {
  if (DEMO) return true;
  const { data: u } = await supabase.auth.getUser();
  const { error } = await supabase.from('reports').insert({
    content: content.slice(0, 8000),
    reason,
    note: note?.slice(0, 2000) || null,
    user_id: u.user?.id,
  });
  return !error;
}
