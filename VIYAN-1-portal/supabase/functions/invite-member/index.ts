// VIYAN-1 — invite a team member (admin only). Sends a Supabase invite email; the member sets a password on login.html.
import { createClient } from "jsr:@supabase/supabase-js@2";

const env = (k: string) => Deno.env.get(k) ?? "";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: { user } } = await admin.auth.getUser(jwt);
    if (!user) return json({ error: "Not signed in" }, 401);
    const { data: me } = await admin.from("profiles").select("role").eq("id", user.id).single();
    if (me?.role !== "admin") return json({ error: "Only the admin can invite members" }, 403);

    const { email, full_name, phone = "", slot = null, role = "member" } = await req.json();
    if (!email || !full_name) return json({ error: "Name and email are required" }, 400);
    if (!["member", "coordinator"].includes(role)) return json({ error: "Invalid role" }, 400);
    if (slot) {
      const { data: taken } = await admin.from("profiles").select("id").eq("slot", slot).maybeSingle();
      if (taken) return json({ error: `Slot ${slot} is already linked to someone` }, 400);
    }
    const site = env("SITE_URL").replace(/\/$/, "");
    const { error } = await admin.auth.admin.inviteUserByEmail(email, { data: { full_name, phone, slot, role }, redirectTo: site ? `${site}/login.html` : undefined });
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  } catch (e) { return json({ error: String(e) }, 500); }
});
