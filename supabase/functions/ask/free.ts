// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Authentic's free brain: answers without paid AI credits.
//
//   Groq   (free tier, no card) – main engine. Fast. Groq doesn't train on what's sent.
//   Gemini (free tier, no card) – photos, PDFs and questions that need live web facts (Google Search).
//                                  Google's free tier may use content to improve its products, so it
//                                  gets the bare prompt (no profile, memories, texts, calendar or contacts)
//                                  and only the newest message, never the chat history.
//
// When one model hits its free daily limit, the next one answers. Free tiers return a
// "rate limit" error when used up; they never charge.

import { NEEDS_FRESH, webSearch, resultsBlock } from "./web.ts";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const GEMINI_URL = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`;

// Best first. Each model has its own free daily allowance, so falling through multiplies the free answers.
const GROQ_MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"];
// Extra free engines (OpenAI-style, no card): Cerebras and OpenRouter's free models. Used only when keys are saved.
const CEREBRAS_URL = "https://api.cerebras.ai/v1/chat/completions";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const CEREBRAS_MODELS = ["gpt-oss-120b", "qwen-3-235b-a22b-instruct-2507"];
const OPENROUTER_MODELS = ["openai/gpt-oss-120b:free", "meta-llama/llama-3.3-70b-instruct:free", "google/gemma-3-27b-it:free"];
// xAI (paid key, used first for plain chat when saved). Model names can be changed with the AUTHENTIC_XAI_MODELS secret.
const XAI_URL = "https://api.x.ai/v1/chat/completions";
const XAI_MODELS = (Deno.env.get("AUTHENTIC_XAI_MODELS") ?? "grok-4.20-0309-non-reasoning,grok-4.7").split(",").map((x) => x.trim()).filter(Boolean);
const GEMINI_MODELS = ["gemini-flash-latest", "gemini-flash-lite-latest"];
// Groq model tried with photos when Gemini isn't set up or is busy (falls through if it can't see them).
const GROQ_VISION = "qwen/qwen3.8-27b";

type Source = { title: string; url: string; cited: boolean };
export type FreeResult = { text: string; sources: Source[]; usedWeb: boolean; engine: string };

// deno-lint-ignore no-explicit-any
type AnyMsg = { role: string; content: any };

// Questions about the world right now go to the engine that can search the web.

const NEEDS_WEB = NEEDS_FRESH;

function hasMedia(messages: AnyMsg[]) {
  const last = messages[messages.length - 1];
  return Array.isArray(last?.content) && last.content.some((p: { type: string }) => p.type === "image" || p.type === "document");
}

function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.filter((p) => p?.type === "text").map((p) => p.text).join("\n");
  return "";
}


// ---------- Hard size budget ----------
// Groq's free tier refuses any request over ~8,000 tokens a minute, so a prompt that's too long fails every
// time. Before sending, trim to a character budget: oldest chat turns go first, then the middle of the
// system prompt, then the middle of the newest message. The newest message's start and end are always kept.
const GROQ_MAX_CHARS = 15000; // ~4,700 tokens, leaves room for the answer inside Groq's 8k minute allowance
const BIG_MAX_CHARS = 60000; // Cerebras / OpenRouter / xAI / Gemini take far more
const LOCAL_MAX_CHARS = 9000; // a laptop reads prompts slowly, so keep it short
const squeeze = (t: string, max: number) => (t.length <= max ? t : t.slice(0, Math.floor(max * 0.6)) + "\n[…trimmed to fit…]\n" + t.slice(t.length - Math.floor(max * 0.4)));
function fitBudget(system: string, messages: AnyMsg[], maxChars: number): { system: string; messages: AnyMsg[] } {
  const len = (m: AnyMsg) => textOf(m.content).length;
  let msgs = messages.slice();
  const total = () => system.length + msgs.reduce((n, m) => n + len(m), 0);
  while (msgs.length > 1 && total() > maxChars) msgs.shift();
  while (msgs.length > 1 && msgs[0].role !== "user") msgs.shift();
  if (total() > maxChars) {
    // Keep Authentic's own voice (the system prompt) whole as long as possible: shrink the newest
    // message first (down to 3,000 characters), and only then the middle of the system prompt.
    const last = msgs[msgs.length - 1];
    const lastMax = Math.max(3000, maxChars - system.length);
    const trimLast = (room: number) => {
      if (typeof last.content === "string") msgs[msgs.length - 1] = { ...last, content: squeeze(last.content, room) };
      else if (Array.isArray(last.content)) {
        // deno-lint-ignore no-explicit-any
        msgs[msgs.length - 1] = { ...last, content: last.content.map((p: any) => (p?.type === "text" && typeof p.text === "string" ? { ...p, text: squeeze(p.text, room) } : p)) };
      }
    };
    trimLast(lastMax);
    if (total() > maxChars) system = squeeze(system, Math.max(6000, maxChars - len(msgs[msgs.length - 1])));
  }
  return { system, messages: msgs };
}

class RateLimited extends Error {
  retryAfter?: number;
  tooLarge?: boolean;
}
// Turn a refused request into a RateLimited error that knows why (too big, or wait N seconds).
async function refusal(label: string, res: Response) {
  const body = (await res.text()).slice(0, 400);
  const e = new RateLimited(`${label} ${res.status}: ${body}`);
  if (res.status === 413 || /Request too large|reduce your message size/i.test(body)) e.tooLarge = true;
  const m = body.match(/try again in ([\d.]+)s/i);
  if (m) e.retryAfter = Number(m[1]);
  return e;
}

// ---------- Groq (OpenAI-style streaming) ----------
// Depth: Deep, Deeper or Max. Each one reasons harder and is allowed to go longer.
export type Depth = "high" | "xhigh" | "max";
const DEPTH = {
  high: { reasoning: "medium", tokens: 6000, note: "" },
  xhigh: { reasoning: "high", tokens: 9000, note: "\n\nDEPTH: DEEPER. Go past the obvious answer on exactly what they asked: what most people miss, the trade-offs, the second-order effects. Stay on their question and their real situation; never pad with steps or topics they didn't ask about." },
  max: { reasoning: "high", tokens: 14000, note: "\n\nDEPTH: MAX. Think as hard as you can about exactly what they asked and their real situation, then give the sharpest expert answer: specifics, numbers, examples, risks and a clear recommendation. Depth means insight, not length or extra sections: never add tasks, templates, checklists or topics they didn't ask for (no legal paperwork, press posts or app-store steps unless they asked). If the question is simple, the answer stays simple and just goes deeper. If it's personal or emotional, talk to them like a person, not a framework." },
} as const;

// Groq's free tier counts the whole requested answer length against a per-minute allowance (8,000 on the
// small tiers). Keep prompt + answer under it, or every request is refused as "too large".
const GROQ_TPM_BUDGET = 7200;
function fitTokens(want: number, system: string, messages: AnyMsg[]): number {
  const chars = system.length + messages.reduce((n, m) => n + textOf(m.content).length, 0);
  const promptTokens = Math.ceil(chars / 3.2);
  return Math.max(700, Math.min(want, GROQ_TPM_BUDGET - promptTokens));
}

async function groq(key: string, model: string, system0: string, messages0: AnyMsg[], voice: boolean, onText: (t: string) => void, depth: Depth = "high") {
  const { system, messages } = fitBudget(system0, messages0, GROQ_MAX_CHARS);
  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      model,
      stream: true,
      temperature: 0.6,
      max_completion_tokens: voice ? 600 : fitTokens(DEPTH[depth].tokens, system, messages),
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
  if (!res.ok || !res.body) throw await refusal(`groq ${model}`, res);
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

// ---------- Cerebras / OpenRouter (OpenAI-style streaming, text only) ----------
async function oaiFree(label: string, url: string, key: string, model: string, system0: string, messages0: AnyMsg[], voice: boolean, onText: (t: string) => void, depth: Depth = "high") {
  const { system, messages } = fitBudget(system0, messages0, BIG_MAX_CHARS);
  const res = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      model, stream: true, temperature: 0.6,
      max_tokens: voice ? 600 : DEPTH[depth].tokens,
      messages: [{ role: "system", content: system }, ...messages.map((m) => ({ role: m.role, content: textOf(m.content) }))],
    }),
  });
  if (!res.ok || !res.body) throw await refusal(`${label} ${model}`, res);
  let text = "";
  await readSSE(res.body, (data) => {
    if (data === "[DONE]") return;
    // deno-lint-ignore no-explicit-any
    let ev: any;
    try { ev = JSON.parse(data); } catch { return; }
    if (ev.error) throw new RateLimited(`${label} stream: ${JSON.stringify(ev.error).slice(0, 300)}`);
    const t = ev.choices?.[0]?.delta?.content;
    if (t) { text += t; onText(t); }
  });
  return text.trim();
}

// ---------- Groq web search (gpt-oss + built-in browser search) on the same free Groq key ----------
// Used for live-fact questions when Gemini isn't set up (or is busy). Returns the sources it read.
async function groqWeb(key: string, system0: string, messages0: AnyMsg[], onText: (t: string) => void, depth: Depth = "high") {
  const { system, messages: fitted } = fitBudget(system0, messages0.slice(-8), GROQ_MAX_CHARS);
  messages0 = fitted;
  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: "openai/gpt-oss-120b",
      tools: [{ type: "browser_search" }],
      tool_choice: "auto",
      reasoning_effort: "medium",
      max_completion_tokens: fitTokens(DEPTH[depth].tokens, system, messages0),
      messages: [{ role: "system", content: system }, ...messages0.map((m) => ({ role: m.role, content: textOf(m.content) }))],
    }),
  });
  if (!res.ok) throw await refusal("groq web", res);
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
async function gemini(key: string, model: string, system0: string, messages0: AnyMsg[], web: boolean, voice: boolean, onText: (t: string) => void, depth: Depth = "high") {
  const { system, messages } = fitBudget(system0, messages0, BIG_MAX_CHARS);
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
// Each secret may hold several keys separated by commas (from different free accounts). Requests spread across
// them and fall through to the next one when one account's allowance is used up.
const KEYS: { groq?: string; gemini?: string; cerebras?: string; openrouter?: string; xai?: string; groqAll: string[]; geminiAll: string[]; cerebrasAll: string[]; openrouterAll: string[]; loadedAt?: number } =
  { groqAll: [], geminiAll: [], cerebrasAll: [], openrouterAll: [] };
const pool = (v?: string) => { const a = (v ?? "").split(/[,\s]+/).filter(Boolean); const i = a.length > 1 ? Math.floor(Math.random() * a.length) : 0; return [...a.slice(i), ...a.slice(0, i)]; };
// deno-lint-ignore no-explicit-any
export async function loadFreeKeys(admin: any) {
  if (KEYS.loadedAt && Date.now() - KEYS.loadedAt < 5 * 60_000) return;
  const fromVault = async (name: string) => {
    try { const { data } = await admin.rpc("get_app_secret", { secret_name: name }); return typeof data === "string" && data ? data : undefined; }
    catch { return undefined; }
  };
  KEYS.groq = Deno.env.get("GROQ_API_KEY") || await fromVault("GROQ_API_KEY");
  KEYS.gemini = Deno.env.get("GEMINI_API_KEY") || await fromVault("GEMINI_API_KEY");
  KEYS.cerebras = Deno.env.get("CEREBRAS_API_KEY") || await fromVault("CEREBRAS_API_KEY");
  KEYS.openrouter = Deno.env.get("OPENROUTER_API_KEY") || await fromVault("OPENROUTER_API_KEY");
  KEYS.xai = Deno.env.get("XAI_API_KEY") || await fromVault("XAI_API_KEY");
  KEYS.groqAll = pool(KEYS.groq); KEYS.geminiAll = pool(KEYS.gemini); KEYS.cerebrasAll = pool(KEYS.cerebras); KEYS.openrouterAll = pool(KEYS.openrouter);
  KEYS.groq = KEYS.groqAll[0]; KEYS.gemini = KEYS.geminiAll[0]; KEYS.cerebras = KEYS.cerebrasAll[0]; KEYS.openrouter = KEYS.openrouterAll[0];
  KEYS.loadedAt = Date.now();
}

/** Which free engines have a key (never the keys themselves). Used by the E-Way screen. */
export function freeStatus() {
  return { xai: !!KEYS.xai, groq: !!KEYS.groq, gemini: !!KEYS.gemini, cerebras: !!KEYS.cerebras, openrouter: !!KEYS.openrouter };
}

export function freeAvailable() {
  return !!(KEYS.xai || KEYS.groq || KEYS.gemini || KEYS.cerebras || KEYS.openrouter);
}

/**
 * Answer for free. `system` has all their context; `systemPrivate` is the same prompt without
 * their texts/calendar/contacts (used for Gemini). Streams through onText as it writes.
 */
export async function streamFree(
  system: string,
  systemPrivate: string,
  messages: AnyMsg[],
  opts: {
    voice: boolean; forceWeb?: boolean; depth?: Depth; onText: (t: string) => void; onStatus: (s: string) => void;
    slim?: { system: string; systemPrivate: string; messages: AnyMsg[] };
    /** Last resort: their own Mac (see local.ts). Only passed when that Mac is on and ready. */
    local?: (messages: { role: string; content: string }[], maxTokens: number, onText: (t: string) => void) => Promise<{ text: string; model: string }>;
  },
): Promise<FreeResult> {
  // Start slim if the full request is clearly bigger than the free tier allows (~4 characters per token).
  const size = (sys: string, msgs: AnyMsg[]) => sys.length + msgs.reduce((n, m) => n + textOf(m.content).length, 0);
  let slim = !!opts.slim && size(system, messages) > 24000;
  const S = () => (slim && opts.slim ? opts.slim.system : system);
  const SP = () => (slim && opts.slim ? opts.slim.systemPrivate : systemPrivate);
  const M = () => (slim && opts.slim ? opts.slim.messages : messages);
  const groqKey = KEYS.groq;
  const geminiKey = KEYS.gemini;
  const media = hasMedia(messages);
  const web = !opts.voice && (!!opts.forceWeb || NEEDS_WEB.test(textOf(messages[messages.length - 1]?.content)));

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
  const groqSteps: Step[] = groqKey ? GROQ_MODELS.flatMap((m) => KEYS.groqAll.map((gk, ki) => ({
    name: `groq:${m}${ki ? "#" + (ki + 1) : ""}`,
    run: async () => ({ text: await groq(gk, m, S() + deep + NO_WEB + NO_EYES, M(), opts.voice, emit, depth), sources: [], usedWeb: false }),
  }))) : [];
  const geminiSteps: Step[] = geminiKey ? GEMINI_MODELS.flatMap((m) => KEYS.geminiAll.map((gk, ki) => ({
    name: `gemini:${m}${ki ? "#" + (ki + 1) : ""}`,
    run: async () => {
      if (web) opts.onStatus("Searching the web…");
      // Only the newest message (plus its photo/file) goes to Google's free tier, never the chat history.
      const r = await gemini(gk, m, SP() + deep + (web ? "" : NO_WEB), M().slice(-1), web, opts.voice, emit, depth);
      return { ...r, usedWeb: web && r.sources.length > 0 };
    },
  }))) : [];

  const xaiSteps: Step[] = KEYS.xai && !media ? XAI_MODELS.map((m) => ({
    name: `xai:${m}`,
    run: async () => ({ text: await oaiFree("xai", XAI_URL, KEYS.xai!, m, S() + deep + NO_WEB, M(), opts.voice, emit, depth), sources: [], usedWeb: false }),
  })) : [];

  const extraSteps: Step[] = [
    ...(KEYS.cerebras ? CEREBRAS_MODELS.map((m) => ({
      name: `cerebras:${m}`,
      run: async () => ({ text: await oaiFree("cerebras", CEREBRAS_URL, KEYS.cerebras!, m, S() + deep + NO_WEB + NO_EYES, M(), opts.voice, emit, depth), sources: [], usedWeb: false }),
    })) : []),
    ...(KEYS.openrouter ? OPENROUTER_MODELS.map((m) => ({
      name: `openrouter:${m}`,
      run: async () => ({ text: await oaiFree("openrouter", OPENROUTER_URL, KEYS.openrouter!, m, S() + deep + NO_WEB + NO_EYES, M(), opts.voice, emit, depth), sources: [], usedWeb: false }),
    })) : []),
  ];

  // Photos: Groq's photo model as a backup to Gemini.
  const visionSteps: Step[] = groqKey && media ? [{
    name: `groq:${GROQ_VISION}`,
    run: async () => ({ text: await groq(groqKey, GROQ_VISION, S() + deep + NO_WEB + NO_PDF, M(), opts.voice, emit, depth), sources: [], usedWeb: false }),
  }] : [];

  // Live-fact questions without Gemini (or with Gemini busy): Groq's search model.
  const webSteps: Step[] = groqKey && web ? [{
    name: "groq:web",
    run: async () => {
      opts.onStatus("Searching the web…");
      const r = await groqWeb(groqKey, SP() + deep + "\n\nSearch the web for anything current, and name the sources you used. If the question doesn't need current facts, just answer it.", M(), emit, depth);
      return { ...r, usedWeb: r.sources.length > 0 };
    },
  }] : [];

  // Server-side search (Google via Gemini grounding first, then Brave/Tavily if set, else keyless), results handed to the free Groq models.
  // Only the cleaned search query leaves; their context never goes to the search provider.
  let fetched: Awaited<ReturnType<typeof webSearch>> | null = null;
  const searchedSteps: Step[] = groqKey && web && !media ? GROQ_MODELS.slice(0, 2).map((m) => ({
    name: `groq+web:${m}`,
    run: async () => {
      if (!fetched) { opts.onStatus("Searching the web…"); fetched = await webSearch(textOf(messages[messages.length - 1]?.content), { google: geminiKey }); }
      if (!fetched.hits.length) throw new RateLimited("no web results");
      const text = await groq(groqKey, m, S() + deep + resultsBlock(fetched.hits), M(), opts.voice, emit, depth);
      return { text, sources: fetched.hits.filter((h) => !h.summary).map((h) => ({ title: h.title, url: h.url, cited: true })), usedWeb: true };
    },
  })) : [];

  // Photos/PDFs and live-fact questions: Gemini first. Everything else: Groq first.
  // Small everyday asks go to the small model first: it has its own daily allowance, so the big one lasts longer.
  const lastText = textOf(messages[messages.length - 1]?.content);
  const small = !media && !web && depth === "high" && lastText.length < 240;
  const groqOrdered = small ? [...groqSteps].sort((a, b) => Number(b.name.includes("gpt-oss-20b")) - Number(a.name.includes("gpt-oss-20b"))) : groqSteps;
  // A long request (big paste, long chat) won't fit Groq's free minute allowance: try the roomy engines first.
  const big = size(S(), M()) > 12000;
  const roomy = [...extraSteps, ...geminiSteps];
  const order = big && !media && !web ? [...xaiSteps, ...roomy, ...groqOrdered] : media ? [...geminiSteps, ...visionSteps, ...groqOrdered, ...extraSteps] : web ? [...searchedSteps, ...geminiSteps, ...webSteps, ...groqOrdered, ...extraSteps] : [...xaiSteps, ...groqOrdered, ...extraSteps, ...geminiSteps];
  let lastErr: unknown = new Error("No free AI engine is set up.");
  let wait = Infinity;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < order.length; i++) {
      const step = order[i];
      try {
        const r = await step.run();
        if (r.text) return { ...r, engine: step.name };
      } catch (e) {
        lastErr = e;
        console.error("free engine fell through", step.name, slim ? "(slim)" : "", e instanceof Error ? e.message.slice(0, 200) : e);
        // If words were already shown, don't start over on another engine (it would repeat).
        if (emitted) { pass = 2; break; }
        // Couldn't reach that engine at all (network trouble): the next one may still be up.
        if (!(e instanceof RateLimited)) continue;
        // Too big: retry this same engine with the slimmer request.
        if (e.tooLarge && opts.slim && !slim) { slim = true; i--; continue; }
        if (e.retryAfter != null) wait = Math.min(wait, e.retryAfter);
      }
    }
    // Every engine was busy for a moment: wait (up to 15 s) and try once more.
    if (pass === 0 && !emitted && wait <= 15) {
      opts.onStatus("One moment…");
      await new Promise((r) => setTimeout(r, Math.ceil(wait * 1000) + 300));
      wait = Infinity;
    } else break;
  }
  // Every hosted engine is used up or down: the person's own Mac answers, if it's on.
  if (opts.local && !emitted) {
    try {
      opts.onStatus("Thinking on your Mac…");
      const base = opts.slim ?? { system, messages };
      const fit = fitBudget(base.system + NO_WEB + NO_EYES, base.messages, LOCAL_MAX_CHARS);
      const r = await opts.local(
        [{ role: "system", content: fit.system }, ...fit.messages.map((m) => ({ role: m.role, content: textOf(m.content) }))],
        opts.voice ? 300 : 900, emit,
      );
      return { text: r.text, sources: [], usedWeb: false, engine: `mac:${r.model}` };
    } catch (e) {
      console.error("free engine fell through", "mac", e instanceof Error ? e.message.slice(0, 200) : e);
    }
  }
  throw lastErr instanceof RateLimited ? new Error("free-limit: " + (lastErr as Error).message + (Number.isFinite(wait) ? ` | try again in ${Math.ceil(wait)}s` : "")) : lastErr;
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
