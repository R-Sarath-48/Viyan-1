// VIYAN-1 — delete a team member's account (admin only).
// Removes their login, profile (email, phone) and the proof files they uploaded. Their slot's tasks stay.
// An admin can't delete themselves, and the last remaining admin can't be deleted.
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
    if (me?.role !== "admin") return json({ error: "Only an admin can delete members" }, 403);

    const { id } = await req.json();
    if (!id) return json({ error: "Missing member id" }, 400);
    if (id === user.id) return json({ error: "You can't delete your own account" }, 400);
    const { data: target } = await admin.from("profiles").select("role").eq("id", id).maybeSingle();
    if (target?.role === "admin") {
      const { count } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin");
      if ((count ?? 0) <= 1) return json({ error: "This is the last admin — make someone else admin first" }, 400);
    }

    // Remove their uploaded proof files (stored under "<user id>/...")
    for (;;) {
      const { data: files } = await admin.storage.from("proof").list(id, { limit: 100 });
      if (!files?.length) break;
      await admin.storage.from("proof").remove(files.map((f) => `${id}/${f.name}`));
      if (files.length < 100) break;
    }
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  } catch (e) { return json({ error: String(e) }, 500); }
});
