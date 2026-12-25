// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Authentic's builder endpoint. The GitHub builder robot (.github/workflows/authentic-builder.yml)
// calls this to take requests off the build list and report back. Locked with BUILDER_KEY
// (server-only vault + GitHub secret); the app never calls it.
//
//   POST { action: "next" }      → claims the oldest new request: { request: {id, request, source_message} | null }
//   POST { action: "approved" }  → requests the person said "ship it" to: { requests: [{id, pr_url}] }
//   POST { action: "report", id, status: "ready"|"failed"|"shipped", summary?, preview_url?, pr_url? }
import { createClient } from "jsr:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5";

// GitHub Actions proves who it is with a short-lived OIDC token (no stored secret needed). Only this
// repo's workflows on main are accepted.
const JWKS = createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));
async function fromGitHub(token: string) {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, JWKS, { issuer: "https://token.actions.githubusercontent.com", audience: "authentic-builder" });
    return String(payload.repository).toLowerCase() === "meganrae524/authentic-" && payload.ref === "refs/heads/main";
  } catch { return false; }
}

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b) + "\n", { status, headers: { "content-type": "application/json" } });

function same(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: key } = await admin.rpc("get_app_secret", { secret_name: "BUILDER_KEY" });
  const keyOk = typeof key === "string" && same(req.headers.get("x-builder-key") ?? "", key);
  const oidcOk = keyOk ? false : await fromGitHub(req.headers.get("x-github-oidc") ?? "");
  if (!keyOk && !oidcOk) return json({ error: "not allowed" }, 401);

  const body = await req.json().catch(() => ({}));
  const now = new Date().toISOString();

  // The AI keys the builder writes code with (kept in the private vault, handed only to this repo's own workflow).
  if (body.action === "keys") {
    if (!oidcOk) return json({ error: "not allowed" }, 401);
    const out: Record<string, string> = {};
    for (const n of ["GROQ_API_KEY", "GEMINI_API_KEY"]) {
      const { data: v } = await admin.rpc("get_app_secret", { secret_name: n });
      if (typeof v === "string" && v) out[n] = v;
    }
    return json(out);
  }

  if (body.action === "next") {
    // Anything stuck in "building" for over 2 hours goes back on the list.
    await admin.from("app_requests").update({ status: "new", updated_at: now }).eq("status", "building").lt("updated_at", new Date(Date.now() - 2 * 3600_000).toISOString());
    // Only the OWNER account's requests are built (they go live automatically once every check passes).
    const { data: owners } = await admin.from("plans").select("user_id").eq("tier", "owner");
    const ownerIds = (owners ?? []).map((o) => o.user_id as string);
    if (!ownerIds.length) return json({ request: null });
    const { data: next } = await admin.from("app_requests").select("id, request, source_message").eq("status", "new").in("user_id", ownerIds).order("created_at").limit(1).maybeSingle();
    if (!next) return json({ request: null });
    const { data: claimed } = await admin.from("app_requests").update({ status: "building", updated_at: now }).eq("id", next.id).eq("status", "new").select("id").maybeSingle();
    return json({ request: claimed ? next : null });
  }

  if (body.action === "approved") {
    const { data } = await admin.from("app_requests").select("id, pr_url").eq("status", "approved").order("updated_at").limit(5);
    return json({ requests: data ?? [] });
  }

  if (body.action === "report") {
    const ok = ["ready", "failed", "shipped"];
    if (typeof body.id !== "string" || !ok.includes(body.status)) return json({ error: "bad report" }, 400);
    const clip = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : undefined);
    const patch: Record<string, unknown> = { status: body.status, updated_at: now };
    for (const [k, n] of [["summary", 1500], ["preview_url", 300], ["pr_url", 300]] as const) {
      const v = clip(body[k], n);
      if (v !== undefined) patch[k] = v;
    }
    const { error } = await admin.from("app_requests").update(patch).eq("id", body.id);
    return error ? json({ error: error.message }, 500) : json({ ok: true });
  }

  return json({ error: "unknown action" }, 400);
});
