// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Last-resort engine: the person's own Mac, running Ollama through the Authentic helper.
// The Mac picks jobs up over its own sign-in, so nothing on the Mac is exposed to the internet.
// Only that person's questions ever go to that person's Mac.

const FRESH_MS = 90_000;       // the helper checks in every 30 s
const FIRST_WORD_MS = 75_000;  // reading the prompt is the slow part on an older Mac
const TOTAL_MS = 110_000;      // stay inside the function's time limit
const POLL_MS = 700;

type Msg = { role: string; content: string };
export type LocalAnswer = { text: string; model: string };

/** The model ready on this person's Mac right now, or null. */
// deno-lint-ignore no-explicit-any
export async function localModel(admin: any, userId: string): Promise<string | null> {
  const { data } = await admin.from("agent_devices").select("local_model").eq("user_id", userId)
    .not("local_model", "is", null).gte("local_seen", new Date(Date.now() - FRESH_MS).toISOString())
    .order("local_seen", { ascending: false }).limit(1).maybeSingle();
  return data?.local_model ?? null;
}

export async function askLocal(
  // deno-lint-ignore no-explicit-any
  admin: any, userId: string, messages: Msg[], maxTokens: number, onText: (t: string) => void,
  timing = { first: FIRST_WORD_MS, total: TOTAL_MS, poll: POLL_MS },
): Promise<LocalAnswer> {
  // Leftovers from a crashed run hold their words: clear them.
  await admin.from("local_ai_jobs").delete().eq("user_id", userId).lt("created_at", new Date(Date.now() - 10 * 60_000).toISOString());
  const { data: job, error } = await admin.from("local_ai_jobs").insert({ user_id: userId, messages, max_tokens: maxTokens }).select("id").single();
  if (error || !job) throw new Error(`mac: couldn't queue (${error?.message ?? "no row"})`);
  const start = Date.now();
  let text = "";
  let model = "ollama";
  try {
    while (Date.now() - start < timing.total) {
      await new Promise((r) => setTimeout(r, timing.poll));
      const { data: row } = await admin.from("local_ai_jobs").select("status,text,model,error").eq("id", job.id).maybeSingle();
      if (!row) continue;
      if (row.model) model = row.model;
      if (row.text.length > text.length) { onText(row.text.slice(text.length)); text = row.text; }
      if (row.status === "done") break;
      if (row.status === "failed") { if (text) break; throw new Error(`mac: ${row.error ?? "failed"}`); }
      if (!text && Date.now() - start > timing.first) throw new Error("mac: no answer in time");
    }
    if (!text.trim()) throw new Error("mac: empty answer");
    return { text: text.trim(), model };
  } finally {
    // Deleting the row also tells the Mac to stop writing if we gave up on it.
    await admin.from("local_ai_jobs").delete().eq("id", job.id);
  }
}
