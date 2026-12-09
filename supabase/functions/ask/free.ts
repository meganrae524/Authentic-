// Authentic's free brain: answers without paid AI credits.
//
//   Groq   (free tier, no card) – main engine. Fast. Groq doesn't train on what's sent.
//   Gemini (free tier, no card) – photos, PDFs and questions that need live web facts (Google Search).
//                                  Google's free tier may use content to improve its products, so it
//                                  gets the version of the prompt WITHOUT their texts/calendar/contacts.
//
// When one model hits its free daily limit, the next one answers. Free tiers return a
// "rate limit" error when used up; they never charge.

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const GEMINI_URL = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`;

// Best first. Each model has its own free daily allowance, so falling through multiplies the free answers.
const GROQ_MODELS = ["openai/gpt-oss-120b", "llama-3.3-70b-versatile", "openai/gpt-oss-20b", "llama-3.1-8b-instant"];
const GEMINI_MODELS = ["gemini-flash-latest", "gemini-flash-lite-latest"];

type Source = { title: string; url: string; cited: boolean };
export type FreeResult = { text: string; sources: Source[]; usedWeb: boolean; engine: string };

// deno-lint-ignore no-explicit-any
type AnyMsg = { role: string; content: any };

// Questions about the world right now go to the engine that can search the web.
const NEEDS_WEB = /\b(today|tonight|tomorrow|yesterday|this week|latest|current|currently|right now|news|price|prices|cost|costs|stock|stocks|weather|score|election|who is|who won|open now|hours|near me|2025|2026|2027|look up|search|update[sd]?|release[sd]?)\b/i;

function hasMedia(messages: AnyMsg[]) {
  const last = messages[messages.length - 1];
  return Array.isArray(last?.content) && last.content.some((p: { type: string }) => p.type === "image" || p.type === "document");
}

function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.filter((p) => p?.type === "text").map((p) => p.text).join("\n");
  return "";
}

class RateLimited extends Error {}

// ---------- Groq (OpenAI-style streaming) ----------
// Depth: Deep, Deeper or Max. Each one reasons harder and is allowed to go longer.
export type Depth = "high" | "xhigh" | "max";
const DEPTH = {
  high: { reasoning: "medium", tokens: 6000, note: "" },
  xhigh: { reasoning: "high", tokens: 9000, note: "\n\nDEPTH: DEEPER. Go past the obvious answer: look at it from several angles, include what most people miss, the trade-offs and the second-order effects." },
  max: { reasoning: "high", tokens: 14000, note: "\n\nDEPTH: MAX. Give the most thorough, expert answer you can: every relevant angle, specifics, numbers, examples, risks and a clear recommendation, organized so it's easy to follow." },
} as const;

async function groq(key: string, model: string, system: string, messages: AnyMsg[], voice: boolean, onText: (t: string) => void, depth: Depth = "high") {
  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      model,
      stream: true,
      temperature: 0.6,
      max_completion_tokens: voice ? 600 : DEPTH[depth].tokens,
      ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: voice ? "low" : DEPTH[depth].reasoning } : {}),
      messages: [{ role: "system", content: system }, ...messages.map((m) => ({ role: m.role, content: textOf(m.content) }))],
    }),
  });
  // Any refusal before the answer starts (limit used up, model retired, bad key): try the next engine.
  if (!res.ok || !res.body) throw new RateLimited(`groq ${model} ${res.status}: ${(await res.text()).slice(0, 300)}`);
  let text = "";
  await readSSE(res.body, (data) => {
    if (data === "[DONE]") return;
    // deno-lint-ignore no-explicit-any
    let ev: any;
    try { ev = JSON.parse(data); } catch { return; }
    if (ev.error) throw new RateLimited(`groq stream: ${JSON.stringify(ev.error).slice(0, 300)}`);
    const t = ev.choices?.[0]?.delta?.content;
    if (t) { text += t; onText(t); }
  });
  return text.trim();
}

// ---------- Gemini (native API: photos, PDFs, Google Search) ----------
async function gemini(key: string, model: string, system: string, messages: AnyMsg[], web: boolean, voice: boolean, onText: (t: string) => void, depth: Depth = "high") {
  const contents = messages.map((m) => {
    // deno-lint-ignore no-explicit-any
    const parts: any[] = [];
    if (typeof m.content === "string") parts.push({ text: m.content });
    else for (const p of m.content ?? []) {
      if (p.type === "text") parts.push({ text: p.text });
      else if ((p.type === "image" || p.type === "document") && p.source?.data) parts.push({ inline_data: { mime_type: p.source.media_type, data: p.source.data } });
    }
    return { role: m.role === "assistant" ? "model" : "user", parts: parts.length ? parts : [{ text: " " }] };
  });
  const res = await fetch(GEMINI_URL(model), {
    method: "POST",
    headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: system }] },
      contents,
      ...(web ? { tools: [{ google_search: {} }] } : {}),
      generationConfig: { maxOutputTokens: voice ? 600 : DEPTH[depth].tokens, temperature: 0.6 },
    }),
  });
  if (!res.ok || !res.body) throw new RateLimited(`gemini ${model} ${res.status}: ${(await res.text()).slice(0, 300)}`);
  let text = "";
  const sources: Source[] = [];
  await readSSE(res.body, (data) => {
    // deno-lint-ignore no-explicit-any
    let ev: any;
    try { ev = JSON.parse(data); } catch { return; }
    if (ev.error) throw new RateLimited(`gemini stream: ${JSON.stringify(ev.error).slice(0, 300)}`);
    const cand = ev.candidates?.[0];
    for (const p of cand?.content?.parts ?? []) {
      if (p.text && !p.thought) { text += p.text; onText(p.text); }
    }
    for (const c of cand?.groundingMetadata?.groundingChunks ?? []) {
      if (c.web?.uri && !sources.some((s) => s.url === c.web.uri)) sources.push({ title: c.web.title ?? c.web.uri, url: c.web.uri, cited: true });
    }
  });
  return { text: text.trim(), sources: sources.slice(0, 10) };
}

async function readSSE(body: ReadableStream<Uint8Array>, onData: (data: string) => void) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line.startsWith("data:")) onData(line.slice(5).trim());
    }
  }
  const rest = buf.trim();
  if (rest.startsWith("data:")) onData(rest.slice(5).trim());
}

export function freeAvailable() {
  return !!(Deno.env.get("GROQ_API_KEY") || Deno.env.get("GEMINI_API_KEY"));
}

/**
 * Answer for free. `system` has all their context; `systemPrivate` is the same prompt without
 * their texts/calendar/contacts (used for Gemini). Streams through onText as it writes.
 */
export async function streamFree(
  system: string,
  systemPrivate: string,
  messages: AnyMsg[],
  opts: { voice: boolean; depth?: Depth; onText: (t: string) => void; onStatus: (s: string) => void },
): Promise<FreeResult> {
  const groqKey = Deno.env.get("GROQ_API_KEY");
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  const media = hasMedia(messages);
  const web = !opts.voice && NEEDS_WEB.test(textOf(messages[messages.length - 1]?.content));

  // Engines without live web access must not pretend they searched.
  const NO_WEB = "\n\nFOR THIS ANSWER: you do not have live web access. Don't claim you searched or make up links. For facts that change (prices, news, who holds a role), say what you know and that they should double-check it.";
  const depth: Depth = opts.voice ? "high" : opts.depth ?? "high";
  const deep = DEPTH[depth].note;
  let emitted = false;
  const emit = (t: string) => { emitted = true; opts.onText(t); };
  type Step = { name: string; run: () => Promise<{ text: string; sources: Source[]; usedWeb: boolean }> };
  const groqSteps: Step[] = groqKey ? GROQ_MODELS.map((m) => ({
    name: `groq:${m}`,
    run: async () => ({ text: await groq(groqKey, m, system + deep + NO_WEB, messages, opts.voice, emit, depth), sources: [], usedWeb: false }),
  })) : [];
  const geminiSteps: Step[] = geminiKey ? GEMINI_MODELS.map((m) => ({
    name: `gemini:${m}`,
    run: async () => {
      if (web) opts.onStatus("Searching the web…");
      const r = await gemini(geminiKey, m, systemPrivate + deep + (web ? "" : NO_WEB), messages, web, opts.voice, emit, depth);
      return { ...r, usedWeb: web && r.sources.length > 0 };
    },
  })) : [];

  // Photos/PDFs and live-fact questions: Gemini first. Everything else: Groq first.
  const order = media || web ? [...geminiSteps, ...groqSteps] : [...groqSteps, ...geminiSteps];
  let lastErr: unknown = new Error("No free AI engine is set up.");
  for (const step of order) {
    try {
      const r = await step.run();
      if (r.text) return { ...r, engine: step.name };
    } catch (e) {
      lastErr = e;
      console.error("free engine fell through", step.name, e instanceof Error ? e.message : e);
      // If words were already shown, don't start over on another engine (it would repeat).
      if (emitted || !(e instanceof RateLimited)) break;
    }
  }
  throw lastErr instanceof RateLimited ? new Error("free-limit: " + (lastErr as Error).message) : lastErr;
}

/** One short non-streamed answer (used for learning about the person). */
export async function freeComplete(system: string, user: string): Promise<string> {
  const groqKey = Deno.env.get("GROQ_API_KEY");
  if (!groqKey) return "";
  for (const model of ["llama-3.1-8b-instant", "openai/gpt-oss-20b"]) {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${groqKey}`, "content-type": "application/json" },
      body: JSON.stringify({ model, temperature: 0.2, max_completion_tokens: 600, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    });
    if (!res.ok) continue;
    const data = await res.json();
    return data.choices?.[0]?.message?.content ?? "";
  }
  return "";
}
