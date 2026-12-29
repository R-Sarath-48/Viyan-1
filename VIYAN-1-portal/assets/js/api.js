// Data layer. Talks to Supabase when configured, otherwise runs an in-browser demo.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
import { SLOTS, PLAN_SLOTS, expandTasks, addDays, START_DATE } from "./roadmap.js";

export const isDemo = !SUPABASE_URL || !SUPABASE_ANON_KEY;
export const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const STATUSES = [["todo", "To do"], ["in_progress", "In progress"], ["blocked", "Blocked"], ["review", "Under review"], ["done", "Done"]];
export const DEFAULT_SETTINGS = {
  overdue_days: 1, blocked_days: 2, inactive_days: 2, max_open: 8, alert_hour: 20,
  email_enabled: true, whatsapp_enabled: false, start_date: START_DATE,
  email_subject: "VIYAN-1: {count} pending task(s) for {name}",
  email_template: "Hi {name},\n\nYou have {count} pending task(s) on the VIYAN-1 tracker:\n{list}\n\nPlease update them on the portal today, or tell us what is blocking you.\n\n— VIYAN-1 team lead",
  wa_template: "Hi {name}, you have {count} pending VIYAN-1 task(s):\n{list}\nPlease update the portal today.",
};

let sb = null;
async function client() {
  if (isDemo) return null;
  if (!sb) {
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, detectSessionInUrl: true } });
  }
  return sb;
}
const chk = ({ data, error }) => { if (error) throw new Error(error.message || String(error)); return data; };

/* ───────────────────────── demo store ───────────────────────── */
const DKEY = "viyan-demo-v2";
let demo = null;
function demoLoad() {
  if (demo) return demo;
  try { demo = JSON.parse(localStorage.getItem(DKEY) || "null"); } catch { demo = null; }
  if (!demo) demo = demoSeed();
  return demo;
}
function demoSave() { try { localStorage.setItem(DKEY, JSON.stringify(demo)); } catch {} }
function demoSeed() {
  // Shift the plan so "today" falls in week 3, making the demo realistic.
  const t = new Date(todayISO() + "T00:00:00Z"); const dow = (t.getUTCDay() + 6) % 7;
  const start = addDays(todayISO(), -dow - 14);
  const today = todayISO();
  const names = ["Bhuvi", "Arun", "Divya", "Karthik", "Meena", "Sarath", "Priya"];
  const profiles = PLAN_SLOTS.map((s, i) => ({ id: "u-" + s.slot, full_name: names[i], email: names[i].toLowerCase() + "@example.com",
    phone: "98765432" + String(10 + i), slot: s.slot, role: i === 0 ? "coordinator" : "member", photo_url: "", is_public: true }));
  profiles.push({ id: "u-admin", full_name: "Team Lead", email: "lead@example.com", phone: "", slot: null, role: "admin", photo_url: "", is_public: false });
  let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const lazy = { M2: .45, E3: .6 }; const updates = [];
  const tasks = expandTasks(start).map((r, i) => {
    const t = { ...r, id: i + 1, status: "todo", note: "", proof_urls: [], status_changed_at: null, completed_at: null, created_at: start, updated_at: start };
    if (r.due_date < today) {
      const p = rnd();
      if (p < (lazy[r.slot] ?? .9)) { t.status = r.kind === "weekly" && p > .8 ? "review" : "done"; t.completed_at = r.due_date; }
      else if (p < (lazy[r.slot] ?? .9) + .08) { t.status = "blocked"; t.note = "Waiting for parts / help"; }
    } else if (r.due_date === today && rnd() < .5) t.status = "in_progress";
    t.status_changed_at = t.status === "todo" ? null : (t.completed_at || addDays(today, -3)) + "T12:00:00Z";
    if (t.status !== "todo") updates.push({ id: updates.length + 1, task_id: t.id, slot: t.slot, user_id: "u-" + t.slot, new_status: t.status, note: t.note, created_at: t.status_changed_at });
    return t;
  });
  return { start, tasks, profiles, slots: PLAN_SLOTS.map(s => ({ slot: s.slot, default_name: s.name, role: s.role, subsystem: s.subsystem })),
    settings: { ...DEFAULT_SETTINGS, start_date: start }, updates, alerts: [], session: null, nextId: tasks.length + 1 };
}
export function demoReset() { localStorage.removeItem(DKEY); demo = null; }

/* ───────────────────────── auth ───────────────────────── */
export async function getSession() {
  if (isDemo) { const d = demoLoad(); if (!d.session) return null; const p = d.profiles.find(x => x.id === d.session); return p ? { user: { id: p.id, email: p.email }, profile: p } : null; }
  const c = await client();
  const { data: { session } } = await c.auth.getSession();
  if (!session) return null;
  const { data: profile, error } = await c.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
  if (error) throw new Error("Can't read your profile: " + error.message);
  c.from("profiles").update({ last_seen: new Date().toISOString() }).eq("id", session.user.id).then(() => {});
  return { user: session.user, profile: profile || { id: session.user.id, email: session.user.email, role: "member", slot: null, full_name: "" } };
}
export async function signIn(email, password) {
  if (isDemo) throw new Error("Demo mode: use the demo buttons below.");
  const c = await client(); chk(await c.auth.signInWithPassword({ email, password }));
}
export function demoSignIn(id) { const d = demoLoad(); d.session = id; demoSave(); }
export async function signOut() {
  if (isDemo) { const d = demoLoad(); d.session = null; demoSave(); return; }
  const c = await client(); await c.auth.signOut();
}
export async function resetPassword(email) {
  const c = await client(); chk(await c.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname.replace(/[^/]*$/, "") + "login.html" }));
}
export async function setPassword(password) { const c = await client(); chk(await c.auth.updateUser({ password })); }
export async function onAuthEvent(cb) { if (isDemo) return; const c = await client(); c.auth.onAuthStateChange((ev, s) => cb(ev, s)); }

/* ───────────────────────── public ───────────────────────── */
export async function publicProgress() {
  if (isDemo) {
    const d = demoLoad(); const weeks = {};
    d.tasks.forEach(t => { const w = weeks[t.week_no] ||= { week_no: t.week_no, total: 0, done: 0 }; w.total++; if (t.status === "done") w.done++; });
    const total = d.tasks.length, done = d.tasks.filter(t => t.status === "done").length;
    return { total, done, start_date: d.settings.start_date, weeks: Object.values(weeks) };
  }
  const c = await client(); return chk(await c.rpc("public_progress"));
}
export async function publicTeam() {
  if (isDemo) { const d = demoLoad(); return d.slots.map(s => { const p = d.profiles.find(x => x.slot === s.slot); return { slot: s.slot, name: p?.is_public ? p.full_name : s.default_name, role: s.role, photo_url: p?.photo_url || "" }; }); }
  const c = await client(); return chk(await c.rpc("public_team"));
}

/* ───────────────────────── tasks ───────────────────────── */
export async function listTasks(filter = {}) {
  if (isDemo) {
    const d = demoLoad();
    return d.tasks.filter(t => (!filter.slot || t.slot === filter.slot) && (!filter.week_no || t.week_no === +filter.week_no)).sort(byDue);
  }
  const c = await client(); let out = [], from = 0;
  for (;;) {
    let q = c.from("tasks").select("*").order("due_date").order("kind").order("id").range(from, from + 999);
    if (filter.slot) q = q.eq("slot", filter.slot);
    if (filter.week_no) q = q.eq("week_no", filter.week_no);
    const rows = chk(await q); out = out.concat(rows); if (rows.length < 1000) break; from += 1000;
  }
  return out;
}
const byDue = (a, b) => a.due_date.localeCompare(b.due_date) || a.kind.localeCompare(b.kind) || a.id - b.id;

export async function updateTask(id, patch, me) {
  if (isDemo) {
    const d = demoLoad(); const t = d.tasks.find(x => x.id === id); if (!t) throw new Error("Task not found");
    if (patch.status && patch.status !== t.status) {
      patch.status_changed_at = new Date().toISOString();
      patch.completed_at = patch.status === "done" ? new Date().toISOString() : null;
      d.updates.unshift({ id: Date.now(), task_id: id, slot: t.slot, user_id: me?.id, old_status: t.status, new_status: patch.status, note: patch.note ?? t.note, created_at: new Date().toISOString() });
    } else if (patch.note !== undefined && patch.note !== t.note) {
      d.updates.unshift({ id: Date.now(), task_id: id, slot: t.slot, user_id: me?.id, old_status: t.status, new_status: t.status, note: patch.note, created_at: new Date().toISOString() });
    }
    Object.assign(t, patch, { updated_at: new Date().toISOString() }); demoSave(); return t;
  }
  const c = await client(); return chk(await c.from("tasks").update(patch).eq("id", id).select().single());
}
export async function createTask(row) {
  if (isDemo) { const d = demoLoad(); const t = { status: "todo", note: "", proof_urls: [], ...row, id: d.nextId++, created_at: new Date().toISOString() }; d.tasks.push(t); demoSave(); return t; }
  const c = await client(); return chk(await c.from("tasks").insert(row).select().single());
}
export async function deleteTask(id) {
  if (isDemo) { const d = demoLoad(); d.tasks = d.tasks.filter(t => t.id !== id); demoSave(); return; }
  const c = await client(); chk(await c.from("tasks").delete().eq("id", id));
}
export async function uploadProof(task, file, me) {
  if (isDemo) {
    const url = await new Promise((res, rej) => { if (file.size > 1.5e6) return rej(new Error("Demo mode keeps files under 1.5 MB")); const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
    return updateTask(task.id, { proof_urls: [...(task.proof_urls || []), url] }, me);
  }
  const c = await client();
  if (file.size > 10e6) throw new Error("Files must be under 10 MB");
  const path = `${me.id}/${task.id}-${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
  chk(await c.storage.from("proof").upload(path, file, { upsert: false }));
  const saved = await updateTask(task.id, { proof_urls: [...(task.proof_urls || []), path] }, me);
  // Copy to the team Google Drive in the background (never blocks or fails the upload)
  saved._drive = driveCopy({ mode: "file", task_id: task.id, path }).catch(e => ({ error: e.message }));
  return saved;
}
export async function proofLink(path) {
  if (isDemo || path.startsWith("data:")) return path;
  const c = await client(); const { data } = await c.storage.from("proof").createSignedUrl(path, 600); return data?.signedUrl;
}

/* ───────────────────────── team ───────────────────────── */
export async function listProfiles() {
  if (isDemo) return demoLoad().profiles;
  const c = await client(); return chk(await c.from("profiles").select("*").order("slot"));
}
export async function updateProfile(id, patch) {
  if (isDemo) { const d = demoLoad(); Object.assign(d.profiles.find(p => p.id === id), patch); demoSave(); return; }
  const c = await client(); chk(await c.from("profiles").update(patch).eq("id", id));
}
export async function inviteMember(body) {
  if (isDemo) { const { password, ...rest } = body; const d = demoLoad(); d.profiles.push({ id: "u-" + Date.now(), photo_url: "", is_public: true, ...rest }); demoSave(); return; }
  const c = await client(); const { data, error } = await c.functions.invoke("invite-member", { body });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error || error.message); return data;
}
// Removes the member's login, contact details and proof files. Their slot's tasks stay.
export async function deleteMember(id) {
  if (isDemo) { const d = demoLoad(); d.profiles = d.profiles.filter(p => p.id !== id); demoSave(); return; }
  const c = await client(); const { data, error } = await c.functions.invoke("delete-member", { body: { id } });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error || error.message); return data;
}
export async function listSlots() {
  if (isDemo) return demoLoad().slots;
  const c = await client(); return chk(await c.from("team_slots").select("*").order("sort"));
}
export async function updateSlot(slot, patch) {
  if (isDemo) { const d = demoLoad(); Object.assign(d.slots.find(s => s.slot === slot), patch); demoSave(); return; }
  const c = await client(); chk(await c.from("team_slots").update(patch).eq("slot", slot));
}

const NEEDS_SQL = "the database isn't updated yet. Run supabase/migration-2026-12-more-members.sql in Supabase first";
export async function createSlot(row) {
  if (isDemo) { const d = demoLoad(); d.slots.push(row); demoSave(); return row; }
  const c = await client(); const { data, error } = await c.from("team_slots").insert(row).select().single();
  if (error) throw new Error(error.code === "42501" ? NEEDS_SQL : error.message); return data;
}
export async function deleteSlot(slot) {
  if (isDemo) { const d = demoLoad(); d.slots = d.slots.filter(s => s.slot !== slot); demoSave(); return; }
  const c = await client(); const { error, count } = await c.from("team_slots").delete({ count: "exact" }).eq("slot", slot);
  if (error) throw new Error(error.message); if (!count) throw new Error(NEEDS_SQL);
}

/* ───────────────────────── settings, activity, alerts ───────────────────────── */
export async function getSettings() {
  if (isDemo) return { ...DEFAULT_SETTINGS, ...demoLoad().settings };
  const c = await client(); const s = chk(await c.from("settings").select("*").eq("id", 1).maybeSingle()); return { ...DEFAULT_SETTINGS, ...(s || {}) };
}
export async function saveSettings(patch) {
  if (isDemo) { const d = demoLoad(); Object.assign(d.settings, patch); demoSave(); return; }
  const c = await client(); chk(await c.from("settings").update(patch).eq("id", 1));
}
// Move every task's due date (used when the plan start date changes)
export async function shiftPlan(days) {
  if (!days) return;
  if (isDemo) { const d = demoLoad(); d.tasks.forEach(t => { t.due_date = addDays(t.due_date, days); }); demoSave(); return; }
  const c = await client(); chk(await c.rpc("shift_plan", { days }));
}
export async function recentUpdates(limit = 80) {
  if (isDemo) { const d = demoLoad(); return d.updates.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit).map(u => ({ ...u, task: d.tasks.find(t => t.id === u.task_id) })); }
  const c = await client();
  return chk(await c.from("task_updates").select("*, task:tasks(title, slot, kind, week_no)").order("created_at", { ascending: false }).limit(limit)).map(u => ({ ...u, slot: u.slot || u.task?.slot }));
}
// Delete one activity entry, or every entry when no id is given. Tasks themselves are not touched.
export async function deleteUpdates(id) {
  if (isDemo) {
    const d = demoLoad(), gone = d.updates.filter(u => id == null || u.id === id); d.lastActivity ||= {};
    gone.forEach(u => { if (!(d.lastActivity[u.slot] >= u.created_at)) d.lastActivity[u.slot] = u.created_at; });
    d.updates = d.updates.filter(u => !gone.includes(u)); demoSave(); return;
  }
  const c = await client(); const q = c.from("task_updates").delete({ count: "exact" });
  const { error, count } = await (id == null ? q.gt("id", 0) : q.eq("id", id));
  if (error) throw new Error(error.message); if (!count) throw new Error(NEEDS_SQL);
}
export async function slotActivity() {
  if (isDemo) { const out = { ...(demoLoad().lastActivity || {}) }; demoLoad().updates.forEach(u => { if (!out[u.slot] || u.created_at > out[u.slot]) out[u.slot] = u.created_at; }); return out; }
  const c = await client(); const rows = chk(await c.rpc("slot_activity")); return Object.fromEntries(rows.map(r => [r.slot, r.last_update]));
}
export async function alertLog(limit = 60) {
  if (isDemo) return demoLoad().alerts.slice(0, limit);
  const c = await client(); return chk(await c.from("alert_log").select("*").order("created_at", { ascending: false }).limit(limit));
}
export async function logAlert(row) {
  if (isDemo) { const d = demoLoad(); d.alerts.unshift({ id: Date.now(), created_at: new Date().toISOString(), ...row }); demoSave(); return; }
  const c = await client(); await c.from("alert_log").insert(row);
}
// mode: "single" {slot, channel} or "daily" (runs the same check as the nightly job)
export async function sendAlert(body) {
  if (isDemo) {
    const rows = body.mode === "daily" ? SLOTS.map(s => s.slot) : [body.slot];
    rows.forEach(slot => logAlert({ slot, channel: body.channel || "email", status: "demo", detail: "Demo mode — nothing was really sent" }));
    return { sent: rows.length, demo: true };
  }
  const c = await client(); const { data, error } = await c.functions.invoke("alerts", { body });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error || error.message); return data;
}

/* ───────────────────────── GitHub (team repo) ───────────────────────── */
// The team repo ("owner/name") is stored once in settings; every signed-in member can read it.
export async function getTeamRepo() {
  if (isDemo) return demoLoad().settings.github_repo || "";
  const c = await client(); return chk(await c.rpc("team_repo")) || "";
}
export async function setTeamRepo(repo) {
  if (isDemo) { const d = demoLoad(); d.settings.github_repo = repo; demoSave(); return; }
  const c = await client(); chk(await c.rpc("set_team_repo", { repo }));
}

/* ───────────────────────── Google Drive copy ───────────────────────── */
// mode: "file" {task_id, path} copies one upload · "sync" copies every upload not yet in Drive + writes a data snapshot · "status"
export async function driveCopy(body) {
  if (isDemo) return { demo: true, configured: false };
  const c = await client(); const { data, error } = await c.functions.invoke("drive-sync", { body });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error || error.message); return data;
}

/* ───────────────────────── Team hub (notices, compliance, mass, parts, tests, go/no-go) ───────────────────────── */
export const HUB_SQL = "supabase/migration-2026-12-team-hub.sql";
const hubErr = e => ["42P01", "PGRST205"].includes(e.code) ? Object.assign(new Error("The Team hub table isn't set up yet"), { setup: true }) : new Error(e.code === "42501" ? "You don't have permission for this" : e.message);
export async function listHub(kind) {
  if (isDemo) return (demoLoad().hub || []).filter(h => !kind || h.kind === kind).slice().sort((a, b) => b.created_at.localeCompare(a.created_at));
  const c = await client(); let q = c.from("hub_items").select("*").order("created_at", { ascending: false }).limit(1000);
  if (kind) q = q.eq("kind", kind);
  const { data, error } = await q; if (error) throw hubErr(error); return data;
}
// Give an id to edit an entry, or a fixed ref (such as "R01") to create-or-update the entry for that item
export async function saveHub({ id, kind, ref, data }, me) {
  if (isDemo) {
    const d = demoLoad(); d.hub ||= []; const now = new Date().toISOString();
    let h = d.hub.find(x => id ? x.id === id : ref && x.kind === kind && x.ref === ref);
    if (!h) { h = { id: Date.now() + Math.random(), kind, ref: ref || String(Math.random()), created_by: me?.id, created_at: now }; d.hub.push(h); }
    Object.assign(h, { data, updated_by: me?.id, updated_name: me?.full_name || "Team member", updated_at: now }); demoSave(); return h;
  }
  const c = await client(), t = c.from("hub_items");
  const { data: row, error } = await (id ? t.update({ data }).eq("id", id) : ref ? t.upsert({ kind, ref, data }, { onConflict: "kind,ref" }) : t.insert({ kind, data })).select().single();
  if (error) throw hubErr(error); return row;
}
export async function deleteHub({ id, kind }) {
  if (isDemo) { const d = demoLoad(); d.hub = (d.hub || []).filter(h => id ? h.id !== id : h.kind !== kind); demoSave(); return; }
  const c = await client(); const q = c.from("hub_items").delete({ count: "exact" });
  const { error, count } = await (id ? q.eq("id", id) : q.eq("kind", kind));
  if (error) throw hubErr(error); if (id && !count) throw new Error("Only the person who added this, or the team lead, can delete it");
}
