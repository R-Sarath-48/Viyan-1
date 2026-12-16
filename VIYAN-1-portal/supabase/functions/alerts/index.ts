// VIYAN-1 alerts — Supabase Edge Function
// • Called every hour by pg_cron (header x-cron-secret). Runs the daily check only at settings.alert_hour (IST).
// • Called by admins/coordinators from the dashboard: {mode:"single", slot, channel} or {mode:"daily"} (runs now).
// Email: Resend (RESEND_API_KEY + ALERT_FROM) or Gmail SMTP (GMAIL_USER + GMAIL_APP_PASSWORD).
// WhatsApp (optional): WhatsApp Cloud API (WA_TOKEN + WA_PHONE_NUMBER_ID + WA_TEMPLATE, approved template with 3 body params).
import { createClient } from "jsr:@supabase/supabase-js@2";

const env = (k: string) => Deno.env.get(k) ?? "";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));

const istNow = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour };
};
const days = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
const fmt = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const fill = (tpl: string, name: string, list: Task[]) => {
  const lines = list.slice(0, 8).map((t) => `- ${t.title} (due ${fmt(t.due_date)}${t.status === "blocked" ? ", blocked" : ""})`).join("\n") + (list.length > 8 ? `\n- and ${list.length - 8} more` : "");
  return tpl.replaceAll("{name}", name).replaceAll("{count}", String(list.length)).replaceAll("{list}", lines || "- nothing pending");
};
type Task = { id: number; slot: string; title: string; due_date: string; status: string; kind: string; status_changed_at: string | null };
type Profile = { id: string; full_name: string; email: string; phone: string; slot: string | null; role: string };

async function sendEmail(to: string[], subject: string, text: string) {
  if (env("RESEND_API_KEY")) {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env("ALERT_FROM") || "VIYAN-1 <onboarding@resend.dev>", to, subject, text }) });
    if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
    return;
  }
  if (env("GMAIL_USER") && env("GMAIL_APP_PASSWORD")) {
    const nodemailer = (await import("npm:nodemailer@6.9.14")).default;
    const tx = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: env("GMAIL_USER"), pass: env("GMAIL_APP_PASSWORD") } });
    await tx.sendMail({ from: `VIYAN-1 Tracker <${env("GMAIL_USER")}>`, to: to.join(","), subject, text });
    return;
  }
  throw new Error("No email provider configured (set RESEND_API_KEY or GMAIL_USER + GMAIL_APP_PASSWORD)");
}
async function sendWhatsApp(phone: string, name: string, list: Task[]) {
  if (!env("WA_TOKEN") || !env("WA_PHONE_NUMBER_ID") || !env("WA_TEMPLATE")) throw new Error("WhatsApp Cloud API not configured");
  let to = phone.replace(/\D/g, ""); if (to.length === 10) to = "91" + to;
  const short = list.slice(0, 3).map((t) => t.title).join("; ").slice(0, 900) || "—";
  const r = await fetch(`https://graph.facebook.com/v21.0/${env("WA_PHONE_NUMBER_ID")}/messages`, {
    method: "POST", headers: { Authorization: `Bearer ${env("WA_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "template", template: { name: env("WA_TEMPLATE"), language: { code: env("WA_LANG") || "en" },
      components: [{ type: "body", parameters: [{ type: "text", text: name }, { type: "text", text: String(list.length) }, { type: "text", text: short }] }] } }) });
  if (!r.ok) throw new Error(`WhatsApp ${r.status}: ${await r.text()}`);
}
const log = (slot: string | null, channel: string, status: string, detail: string, sent_by: string | null) =>
  admin.from("alert_log").insert({ slot, channel, status, detail: detail.slice(0, 500), sent_by });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const fromCron = env("CRON_SECRET") && req.headers.get("x-cron-secret") === env("CRON_SECRET");
    let caller: string | null = null;
    if (!fromCron) {
      const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
      const { data: { user } } = await admin.auth.getUser(jwt);
      if (!user) return json({ error: "Not signed in" }, 401);
      const { data: p } = await admin.from("profiles").select("role").eq("id", user.id).single();
      if (!p || !["admin", "coordinator"].includes(p.role)) return json({ error: "Only the team lead or coordinator can send alerts" }, 403);
      caller = user.id;
    }
    const { data: settings } = await admin.from("settings").select("*").eq("id", 1).single();
    const now = istNow(), today = now.date;
    if (fromCron && now.hour !== settings.alert_hour) return json({ skipped: `not ${settings.alert_hour}:00 IST` });

    const [{ data: tasks }, { data: people }, { data: acts }] = await Promise.all([
      admin.from("tasks").select("id,slot,title,due_date,status,kind,status_changed_at").neq("status", "done").order("due_date"),
      admin.from("profiles").select("id,full_name,email,phone,slot,role"),
      admin.rpc("slot_activity_all"),
    ]);
    const lastBySlot: Record<string, string> = Object.fromEntries((acts ?? []).map((a: { slot: string; last_update: string }) => [a.slot, a.last_update]));
    const T = (tasks ?? []) as Task[], P = (people ?? []) as Profile[];
    const late = (t: Task) => t.status !== "review" && t.due_date < today;

    // ── one member, on demand ──
    if (body.mode === "single") {
      const p = P.find((x) => x.slot === body.slot);
      if (!p) return json({ error: "Nobody is linked to that slot" }, 400);
      const list = T.filter((t) => t.slot === p.slot && (late(t) || t.status === "blocked"));
      try {
        if (body.channel === "whatsapp") await sendWhatsApp(p.phone, p.full_name, list);
        else await sendEmail([p.email], fill(settings.email_subject, p.full_name, list), fill(settings.email_template, p.full_name, list));
        await log(p.slot, body.channel || "email", "sent", `${list.length} pending (manual)`, caller);
        return json({ sent: 1 });
      } catch (e) { await log(p.slot, body.channel || "email", "failed", String(e), caller); return json({ error: String(e) }, 500); }
    }

    // ── daily check ──
    let sent = 0; const digest: string[] = [];
    for (const p of P.filter((x) => x.slot)) {
      const mine = T.filter((t) => t.slot === p.slot);
      const od = mine.filter((t) => late(t) && days(t.due_date, today) >= settings.overdue_days);
      const bl = mine.filter((t) => t.status === "blocked" && t.status_changed_at && days(t.status_changed_at.slice(0, 10), today) >= settings.blocked_days);
      const last = lastBySlot[p.slot!];
      const inactive = mine.some((t) => t.due_date <= today) && (!last || days(last.slice(0, 10), today) >= settings.inactive_days);
      const soon = mine.filter((t) => t.due_date >= today && days(today, t.due_date) <= 6).length;
      const list = [...od, ...bl.filter((t) => !od.includes(t))];
      const issues = [od.length && `${od.length} overdue`, bl.length && `${bl.length} blocked`, inactive && "no recent updates", soon > settings.max_open && `${soon} due this week`].filter(Boolean);
      if (issues.length) digest.push(`• ${p.full_name || p.slot} (${p.slot}): ${issues.join(", ")}`);
      if (!list.length && !inactive) continue;
      if (settings.email_enabled && p.email) {
        try { await sendEmail([p.email], fill(settings.email_subject, p.full_name, list), fill(settings.email_template, p.full_name, list)); sent++; await log(p.slot, "email", "sent", issues.join(", "), caller); }
        catch (e) { await log(p.slot, "email", "failed", String(e), caller); }
      }
      if (settings.whatsapp_enabled && p.phone) {
        try { await sendWhatsApp(p.phone, p.full_name, list); sent++; await log(p.slot, "whatsapp", "sent", issues.join(", "), caller); }
        catch (e) { await log(p.slot, "whatsapp", "failed", String(e), caller); }
      }
    }
    // summary for admins + coordinators
    const staff = P.filter((x) => ["admin", "coordinator"].includes(x.role) && x.email).map((x) => x.email);
    if (settings.email_enabled && staff.length) {
      const text = digest.length ? `Bottlenecks on ${fmt(today)}:\n\n${digest.join("\n")}\n\nOpen the dashboard to follow up.` : `No bottlenecks on ${fmt(today)} — everyone is on track.`;
      try { await sendEmail(staff, `VIYAN-1 daily summary: ${digest.length} member(s) flagged`, text); await log(null, "email", "sent", "Daily summary to admins", caller); }
      catch (e) { await log(null, "email", "failed", "Summary: " + String(e), caller); }
    }
    return json({ sent, flagged: digest.length });
  } catch (e) { return json({ error: String(e) }, 500); }
});
