// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Authentic — "delete-account": permanently deletes the signed-in person's account.
// Apple requires in-app account deletion for any app with sign-up (App Review 5.1.1(v)).
// Every table references auth.users with ON DELETE CASCADE, so all of their data
// (memories, Today board, synced calendar/contacts, iMessages, web-version docs) goes with it.
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  // Who is asking: checked with their own sign-in token.
  const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await asUser.auth.getUser();
  if (!user) return json({ error: "Not signed in" }, 401);

  let body: { confirm?: string } = {};
  try { body = await req.json(); } catch { /* empty body */ }
  if (body.confirm !== "DELETE") return json({ error: "Confirmation missing" }, 400);

  // Only the server's admin key can delete a user; it never leaves this function.
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Their uploaded photos and files live in storage, which doesn't cascade: remove them first.
  for (let round = 0; round < 50; round++) {
    const { data: items, error: listErr } = await admin.storage.from("files").list(user.id, { limit: 1000 });
    if (listErr || !items?.length) break;
    const { error: rmErr } = await admin.storage.from("files").remove(items.map((f) => `${user.id}/${f.name}`));
    if (rmErr) return json({ error: "Couldn't delete your files. Please try again." }, 500);
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return json({ error: error.message }, 500);
  return json({ deleted: true });
});
