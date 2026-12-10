// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Authentic — "market": stock quotes and price history for the Invest tab.
// Public market data only (no personal data), so it needs no sign-in.
// Sources: Yahoo Finance chart data, with Stooq as a fallback. Prices may be delayed.
//
// GET ?symbols=AAPL,MSFT        → { quotes: [{ symbol, name, price, change, changePct, currency, time }] }
// GET ?symbol=AAPL&range=1y     → { symbol, name, currency, points: [{ t, c }] }   range: 1mo | 6mo | 1y | 5y

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "content-type": "application/json", "cache-control": "public, max-age=60" },
  });

const SYMBOL = /^[A-Z0-9.\-^=]{1,15}$/;
const RANGES: Record<string, string> = { "5d": "1d", "1mo": "1d", "6mo": "1d", "1y": "1d", "5y": "1wk" };
const UA = { "user-agent": "Mozilla/5.0 (Authentic app)" };

interface Point { t: number; c: number }
interface Chart { symbol: string; name: string; currency: string; price: number; prevClose: number; time: number; points: Point[] }

async function yahoo(symbol: string, range: string): Promise<Chart | null> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${RANGES[range] ?? "1d"}`;
  const r = await fetch(url, { headers: UA }).catch(() => null);
  if (!r?.ok) return null;
  // deno-lint-ignore no-explicit-any
  const j: any = await r.json().catch(() => null);
  const res = j?.chart?.result?.[0];
  if (!res?.meta) return null;
  const ts: number[] = res.timestamp ?? [];
  const cl: (number | null)[] = res.indicators?.quote?.[0]?.close ?? [];
  const points = ts.map((t, i) => ({ t: t * 1000, c: cl[i] as number })).filter((p) => typeof p.c === "number");
  const m = res.meta;
  return {
    symbol: m.symbol ?? symbol,
    name: m.longName ?? m.shortName ?? m.symbol ?? symbol,
    currency: m.currency ?? "USD",
    price: m.regularMarketPrice ?? points.at(-1)?.c ?? NaN,
    // Yesterday's close (daily change). chartPreviousClose is the close before the whole range, so not used.
    prevClose: m.previousClose ?? (RANGES[range] === "1d" ? points.at(-2)?.c : undefined) ?? NaN,
    time: (m.regularMarketTime ?? 0) * 1000,
    points,
  };
}

async function stooq(symbol: string): Promise<Chart | null> {
  const s = symbol.includes(".") ? symbol.toLowerCase() : `${symbol.toLowerCase()}.us`;
  const r = await fetch(`https://stooq.com/q/d/l/?s=${encodeURIComponent(s)}&i=d`, { headers: UA }).catch(() => null);
  if (!r?.ok) return null;
  const rows = (await r.text()).trim().split("\n").slice(1).map((l) => l.split(","));
  const points = rows.map((c) => ({ t: Date.parse(c[0]), c: Number(c[4]) })).filter((p) => !isNaN(p.t) && !isNaN(p.c));
  if (points.length < 2) return null;
  const last = points.at(-1)!, prev = points.at(-2)!;
  return { symbol, name: symbol, currency: "USD", price: last.c, prevClose: prev.c, time: last.t, points: points.slice(-260) };
}

async function chart(symbol: string, range = "1y") {
  return (await yahoo(symbol, range)) ?? (await stooq(symbol));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = new URL(req.url);

  const one = url.searchParams.get("symbol")?.toUpperCase();
  if (one) {
    if (!SYMBOL.test(one)) return json({ error: "Bad symbol" }, 400);
    const range = url.searchParams.get("range") ?? "1y";
    const c = await chart(one, RANGES[range] ? range : "1y");
    if (!c) return json({ error: `No data for ${one}` }, 404);
    return json({ symbol: c.symbol, name: c.name, currency: c.currency, price: c.price, prevClose: c.prevClose, points: c.points });
  }

  const list = (url.searchParams.get("symbols") ?? "").toUpperCase().split(",").map((s) => s.trim()).filter((s) => SYMBOL.test(s)).slice(0, 40);
  if (!list.length) return json({ error: "symbols is required" }, 400);
  const quotes = await Promise.all(list.map(async (s) => {
    const c = await chart(s, "5d");
    if (!c || isNaN(c.price)) return { symbol: s, error: "No data" };
    const change = c.price - c.prevClose;
    return { symbol: c.symbol, name: c.name, price: c.price, change, changePct: c.prevClose ? (change / c.prevClose) * 100 : 0, currency: c.currency, time: c.time };
  }));
  return json({ quotes });
});
