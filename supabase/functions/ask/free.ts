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
const GROQ_MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"];
const GEMINI_MODELS = ["gemini-flash-latest", "gemini-flash-lite-latest"];
// Groq model tried with photos when Gemini isn't set up or is busy (falls through if it can't see them).
const GROQ_VISION = "qwen/qwen3.8-27b";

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
      // Qwen thinks out loud unless told not to show it.
      ...(model.startsWith("qwen/") ? { reasoning_format: "hidden" } : {}),
      messages: [{ role: "system", content: system }, ...messages.map((m, i) => ({
        role: m.role,
        // The photo model gets the photos themselves (last message only); others get the text.
        content: model === GROQ_VISION && i === messages.length - 1 && Array.isArray(m.content)
          // deno-lint-ignore no-explicit-any
          ? m.content.flatMap((p: { type: string; text?: string; source?: { media_type: string; data: string } }): any[] =>
              p.type === "text" ? [{ type: "text", text: p.text }]
              : p.type === "image" && p.source ? [{ type: "image_url", image_url: { url: `data:${p.source.media_type};base64,${p.source.data}` } }]
              : [])
          : textOf(m.content),
      }))],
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

// ---------- Groq web search (gpt-oss + built-in browser search) on the same free Groq key ----------
// Used for live-fact questions when Gemini isn't set up (or is busy). Returns the sources it read.
async function groqWeb(key: string, system: string, messages: AnyMsg[], onText: (t: string) => void, depth: Depth = "high") {
  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: "openai/gpt-oss-120b",
      tools: [{ type: "browser_search" }],
      tool_choice: "required",
      reasoning_effort: "medium",
      max_completion_tokens: DEPTH[depth].tokens,
      messages: [{ role: "system", content: system }, ...messages.slice(-8).map((m) => ({ role: m.role, content: textOf(m.content) }))],
    }),
  });
  if (!res.ok) throw new RateLimited(`groq web ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const d = await res.json();
  const msg = d.choices?.[0]?.message ?? {};
  const text = String(msg.content ?? "").trim();
  if (!text) console.error("groq web empty", JSON.stringify(d).slice(0, 600));
  const sources: Source[] = [];
  for (const t of msg.executed_tools ?? []) {
    for (const r of t?.search_results?.results ?? []) {
      if (r?.url && !sources.some((s) => s.url === r.url)) sources.push({ title: r.title ?? r.url, url: r.url, cited: true });
    }
  }
  if (text) onText(text);
  return { text, sources: sources.slice(0, 10) };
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

// Keys come from the function's secrets, or from the server-only vault (private.app_secrets,
// read through get_app_secret, which only the service role can call). Never from the app.
const KEYS: { groq?: string; gemini?: string; loadedAt?: number } = {};
// deno-lint-ignore no-explicit-any
export async function loadFreeKeys(admin: any) {
  if (KEYS.loadedAt && Date.now() - KEYS.loadedAt < 5 * 60_000) return;
  const fromVault = async (name: string) => {
    try { const { data } = await admin.rpc("get_app_secret", { secret_name: name }); return typeof data === "string" && data ? data : undefined; }
    catch { return undefined; }
  };
  KEYS.groq = Deno.env.get("GROQ_API_KEY") || await fromVault("GROQ_API_KEY");
  KEYS.gemini = Deno.env.get("GEMINI_API_KEY") || await fromVault("GEMINI_API_KEY");
  KEYS.loadedAt = Date.now();
}

export function freeAvailable() {
  return !!(KEYS.groq || KEYS.gemini);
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
  const groqKey = KEYS.groq;
  const geminiKey = KEYS.gemini;
  const media = hasMedia(messages);
  const web = !opts.voice && NEEDS_WEB.test(textOf(messages[messages.length - 1]?.content));

  // Engines without live web access must not pretend they searched.
  const NO_WEB = web
    ? "\n\nFOR THIS ANSWER: you do NOT have live web access, and this question is about something current. Start by saying plainly, in one short line, that you can't check live news or prices right now. NEVER state recent events, scores, records, trades, firings, prices or headlines as fact, and never invent sources or links. You may give background you're sure of (clearly labeled as background, not current) and tell them exactly where to check."
    : "\n\nFOR THIS ANSWER: you do not have live web access. Don't claim you searched or make up links. For facts that change (prices, news, who holds a role), say what you know and that they should double-check it.";
  const NO_PDF = "\n\nIf they attached a scanned PDF (a picture of pages, no text inside), you can't read that one right now: say so in one line and ask for a photo of the page or the text pasted in.";
  const depth: Depth = opts.voice ? "high" : opts.depth ?? "high";
  const deep = DEPTH[depth].note;
  let emitted = false;
  const emit = (t: string) => { emitted = true; opts.onText(t); };
  type Step = { name: string; run: () => Promise<{ text: string; sources: Source[]; usedWeb: boolean }> };
  // Text-only models reached with a photo attached means photo reading is busy: be honest about it.
  const NO_EYES = media ? "\n\nThey attached a photo or file, but photo and file reading is busy for a moment. Say that in one short line and ask them to send it again in a minute. Don't guess what it shows and don't say you can never see images." : "";
  const groqSteps: Step[] = groqKey ? GROQ_MODELS.map((m) => ({
    name: `groq:${m}`,
    run: async () => ({ text: await groq(groqKey, m, system + deep + NO_WEB + NO_EYES, messages, opts.voice, emit, depth), sources: [], usedWeb: false }),
  })) : [];
  const geminiSteps: Step[] = geminiKey ? GEMINI_MODELS.map((m) => ({
    name: `gemini:${m}`,
    run: async () => {
      if (web) opts.onStatus("Searching the web…");
      const r = await gemini(geminiKey, m, systemPrivate + deep + (web ? "" : NO_WEB), messages, web, opts.voice, emit, depth);
      return { ...r, usedWeb: web && r.sources.length > 0 };
    },
  })) : [];

  // Photos: Groq's photo model as a backup to Gemini.
  const visionSteps: Step[] = groqKey && media ? [{
    name: `groq:${GROQ_VISION}`,
    run: async () => ({ text: await groq(groqKey, GROQ_VISION, system + deep + NO_WEB + NO_PDF, messages, opts.voice, emit, depth), sources: [], usedWeb: false }),
  }] : [];

  // Live-fact questions without Gemini (or with Gemini busy): Groq's search model.
  const webSteps: Step[] = groqKey && web ? [{
    name: "groq:web",
    run: async () => {
      opts.onStatus("Searching the web…");
      const r = await groqWeb(groqKey, systemPrivate + deep + "\n\nSearch the web for anything current, and name the sources you used.", messages, emit, depth);
      return { ...r, usedWeb: r.sources.length > 0 };
    },
  }] : [];

  // Photos/PDFs and live-fact questions: Gemini first. Everything else: Groq first.
  const order = media ? [...geminiSteps, ...visionSteps, ...groqSteps] : web ? [...geminiSteps, ...webSteps, ...groqSteps] : [...groqSteps, ...geminiSteps];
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
  const groqKey = KEYS.groq;
  if (!groqKey) return "";
  for (const model of ["openai/gpt-oss-20b", "qwen/qwen3.8-27b"]) {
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
