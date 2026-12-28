// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Public podcast RSS feed. GET /functions/v1/podcast-feed?show=<slug> -> RSS 2.0 with iTunes tags, which is
// what Apple Podcasts, Spotify and every other podcast app read. Audio files live in the public "podcast" bucket.
// Deploy: supabase functions deploy podcast-feed --no-verify-jwt
import { createClient } from "jsr:@supabase/supabase-js@2";

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
const dur = (s: number | null) => (s ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}` : "");

Deno.serve(async (req) => {
  const slug = (new URL(req.url).searchParams.get("show") ?? "").toLowerCase();
  if (!/^[a-z0-9-]{3,60}$/.test(slug)) return new Response("Missing or bad show", { status: 400 });
  const base = Deno.env.get("SUPABASE_URL")!;
  const sb = createClient(base, Deno.env.get("SUPABASE_ANON_KEY")!);
  const { data: show } = await sb.from("podcast_shows").select("*").eq("slug", slug).maybeSingle();
  if (!show) return new Response("No such show", { status: 404 });
  const { data: eps } = await sb.from("podcast_episodes").select("*").eq("show_id", show.id).eq("published", true).order("pub_date", { ascending: false }).limit(500);
  const pub = (p: string) => `${base}/storage/v1/object/public/podcast/${p}`;
  const self = `${base}/functions/v1/podcast-feed?show=${slug}`;
  const items = (eps ?? []).map((e) => `<item>
<title>${esc(e.title)}</title>
<description>${esc(e.description || e.title)}</description>
<pubDate>${new Date(e.pub_date).toUTCString()}</pubDate>
<guid isPermaLink="false">${e.id}</guid>
<enclosure url="${esc(pub(e.audio_path))}" length="${e.bytes}" type="${esc(e.mime)}"/>
<itunes:explicit>${show.explicit ? "true" : "false"}</itunes:explicit>${e.duration_s ? `\n<itunes:duration>${dur(e.duration_s)}</itunes:duration>` : ""}
</item>`).join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${esc(show.title)}</title>
<link>${esc(self)}</link>
<atom:link href="${esc(self)}" rel="self" type="application/rss+xml"/>
<language>en-us</language>
<description>${esc(show.description || show.title)}</description>
<itunes:author>${esc(show.author || show.title)}</itunes:author>
<itunes:owner><itunes:name>${esc(show.author || show.title)}</itunes:name>${show.email ? `<itunes:email>${esc(show.email)}</itunes:email>` : ""}</itunes:owner>
<itunes:explicit>${show.explicit ? "true" : "false"}</itunes:explicit>${show.cover_path ? `\n<itunes:image href="${esc(pub(show.cover_path))}"/>` : ""}
${items}
</channel>
</rss>`;
  return new Response(xml, { headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=300" } });
});
