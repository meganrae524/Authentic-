// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Authentic — Stripe webhook: turns payments into plans.
//
// Flow: Settings → "Get Plus" opens a Stripe Payment Link with ?client_reference_id=<user id>.
// When they pay, Stripe calls this function, and their plan becomes Plus or Max.
// When they cancel or a payment fails, they go back to Free at the end of what they paid for.
//
// Deploy (no JWT, Stripe calls it):  supabase functions deploy stripe-webhook --no-verify-jwt
// Secrets:
//   STRIPE_WEBHOOK_SECRET = whsec_...        (Stripe → Developers → Webhooks → your endpoint → Signing secret)
//   STRIPE_LINK_GO / _PLUS / _MAX = plink_... (optional; otherwise the plan is matched by price: $7.99 / $19.99 / $99.99)
// Events to send: checkout.session.completed, customer.subscription.updated, customer.subscription.deleted

import { createClient } from "jsr:@supabase/supabase-js@2";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOLERANCE_SEC = 300;

async function verify(payload: string, header: string | null, secret: string): Promise<boolean> {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=", 2) as [string, string]));
  const t = parts["t"];
  const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > TOLERANCE_SEC) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${payload}`));
  const expected = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return sigs.some((s) => s.length === expected.length && timingSafeEqual(s, expected));
}

function timingSafeEqual(a: string, b: string) {
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Which plan they bought: by Payment Link id if set, otherwise by monthly price (in cents).
const BY_PRICE: Record<number, "go" | "plus" | "max"> = { 799: "go", 1999: "plus", 9999: "max" };
function tierFor(link: string | null, cents: number | null): "go" | "plus" | "max" | null {
  if (link && link === Deno.env.get("STRIPE_LINK_MAX")) return "max";
  if (link && link === Deno.env.get("STRIPE_LINK_GO")) return "go";
  if (link && link === Deno.env.get("STRIPE_LINK_PLUS")) return "plus";
  return cents != null ? BY_PRICE[cents] ?? null : null;
}

// deno-lint-ignore no-explicit-any
function periodEnd(sub: any): string | null {
  const ts = sub?.items?.data?.[0]?.current_period_end ?? sub?.current_period_end;
  return typeof ts === "number" ? new Date(ts * 1000).toISOString() : null;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!secret) return new Response("STRIPE_WEBHOOK_SECRET is not set", { status: 500 });

  const payload = await req.text();
  if (!(await verify(payload, req.headers.get("stripe-signature"), secret))) {
    return new Response("Bad signature", { status: 400 });
  }

  const event = JSON.parse(payload);
  const obj = event.data?.object ?? {};
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  try {
    if (event.type === "checkout.session.completed") {
      const userId = obj.client_reference_id;
      const tier = tierFor(obj.payment_link, obj.amount_subtotal ?? null);
      if (!userId || !UUID.test(userId) || !tier) {
        console.warn("Checkout without a known user or plan", { userId, link: obj.payment_link });
        return new Response("ignored", { status: 200 });
      }
      const { error } = await admin.from("plans").upsert({
        user_id: userId,
        tier,
        source: "stripe",
        stripe_customer_id: obj.customer ?? null,
        stripe_subscription_id: obj.subscription ?? null,
        current_period_end: null,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    }

    if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
      const active = event.type === "customer.subscription.updated" && ["active", "trialing"].includes(obj.status);
      const update = active
        // Still paying. If they canceled, keep access until the paid period ends.
        ? { current_period_end: obj.cancel_at_period_end ? periodEnd(obj) : null, updated_at: new Date().toISOString() }
        : { tier: "free", current_period_end: null, updated_at: new Date().toISOString() };
      const { error } = await admin.from("plans").update(update).eq("stripe_subscription_id", obj.id);
      if (error) throw error;
    }

    return new Response("ok", { status: 200 });
  } catch (e) {
    console.error(e);
    return new Response("error", { status: 500 }); // Stripe retries
  }
});
