// VIYAN-1 — add a team member (admin only).
// • Without a password: sends a Supabase invite email; the person sets a password on login.html.
// • With a password: creates the account straight away (email already confirmed) so they can log in now.
// Every admin has the same power, so any admin can add members, coordinators or other admins.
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
    if (me?.role !== "admin") return json({ error: "Only an admin can add people" }, 403);

    const { email, full_name, phone = "", slot = null, role = "member", password = "" } = await req.json();
    if (!email || !full_name) return json({ error: "Name and email are required" }, 400);
    if (!["member", "coordinator", "admin"].includes(role)) return json({ error: "Invalid role" }, 400);
    if (password && String(password).length < 8) return json({ error: "Password must be at least 8 characters" }, 400);
    if (slot) {
      const { data: taken } = await admin.from("profiles").select("id").eq("slot", slot).maybeSingle();
      if (taken) return json({ error: `Slot ${slot} is already linked to someone` }, 400);
    }
    const meta = { full_name, phone, slot: slot || "", role };

    if (password) {
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: meta });
      if (error) return json({ error: error.message }, 400);
      // The signup trigger already made the profile; make sure role/slot are exactly what was asked.
      const { error: pe } = await admin.from("profiles").upsert({ id: data.user.id, email, full_name, phone, slot: slot || null, role });
      if (pe) return json({ error: "Account made, but role/slot not saved: " + pe.message }, 500);
      return json({ ok: true, created: true });
    }
    const site = env("SITE_URL").replace(/\/$/, "");
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: meta, redirectTo: site ? `${site}/login.html` : undefined });
    if (error) return json({ error: error.message }, 400);
    // New accounts start as plain members, so set the role and slot the admin chose.
    const { error: pe } = await admin.from("profiles").upsert({ id: data.user.id, email, full_name, phone, slot: slot || null, role });
    if (pe) return json({ error: "Account made, but role/slot not saved: " + pe.message }, 500);
    return json({ ok: true, invited: true });
  } catch (e) { return json({ error: String(e) }, 500); }
});
