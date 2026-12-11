// Run: node --experimental-strip-types supabase/functions/ask/search.test.mjs
import assert from "node:assert/strict";
import { needsSearch, cleanQuery, webSearch, resultsBlock, duckduckgo, bing, googleNews } from "./search.ts";

// when to search
for (const q of ["What's the weather in Atlanta today?", "latest news on the Fed", "bitcoin price right now", "who won the Falcons game last night, score?"]) assert.ok(needsSearch(q), q);
for (const q of ["I feel sad", "write me a poem", "my sister's texts today", "/addbuild web search", "explain how loans work"]) assert.ok(!needsSearch(q), q);
// privacy
{ const c = cleanQuery("Hey can you check the weather for my sister Carrie in 30305 today? call me 404-555-1234 me@x.com"); assert.ok(!/Carrie|\d|@/.test(c) && /weather/.test(c), c); }
assert.ok(!/Megan|Alex|\d{3}/.test(cleanQuery("what's the latest news Megan Ansley and Alex said about 4045551234?", ["Megan Ansley", "Megan", "Alex"])));
assert.equal(cleanQuery("my", []), "");
// parsers
const rss = (t) => `<rss><channel><item><title>${t}</title><link>https://ex.com/a?x=1&amp;y=2</link><description><![CDATA[<b>Hi</b> there &amp; you]]></description></item></channel></rss>`;
const ddg = `<a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fnews.com%2Fstory&amp;rut=1">Big <b>story</b></a><a class="result__snippet" href="x">It happened &amp; more</a>`;
const mk = (map) => async (url) => { for (const [k, v] of Object.entries(map)) if (url.includes(k)) return v instanceof Error ? (() => { throw v; })() : new Response(v, { status: 200 }); return new Response("", { status: 500 }); };
assert.deepEqual((await duckduckgo(mk({ duckduckgo: ddg }), "q"))[0], { title: "Big story", url: "https://news.com/story", snippet: "It happened & more" });
assert.equal((await bing(mk({ bing: rss("T") }), "q"))[0].snippet, "Hi there & you");
assert.equal((await googleNews(mk({ "news.google": rss("G") }), "q"))[0].url, "https://ex.com/a?x=1&y=2");
// fallback chain: ddg blocked -> bing works; nothing works -> empty
let r = await webSearch("q", {}, mk({ duckduckgo: "captcha anomaly", bing: rss("B") }));
assert.equal(r.provider, "bing");
r = await webSearch("q", {}, mk({}));
assert.deepEqual(r, { results: [], provider: "none" });
r = await webSearch("q", { brave: "k" }, mk({ "api.search.brave": JSON.stringify({ web: { results: [{ title: "Br", url: "https://b.com", description: "d" }] } }) }));
assert.equal(r.provider, "brave");
// prompt block stays short
const big = Array.from({ length: 5 }, (_, i) => ({ title: "T" + i, url: "https://s" + i + ".com", snippet: "x".repeat(900) }));
assert.ok(resultsBlock(big, "Friday").length < 2400);
console.log("search tests passed");
