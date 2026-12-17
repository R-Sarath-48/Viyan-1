// VIYAN-1 — copy uploads and tracker data to Google Drive.
//
// Files go into the Drive of the Google account that created GOOGLE_REFRESH_TOKEN (the team lead's, e.g. mrsarath1311@gmail.com),
// in a folder "VIYAN-1 Portal" that is shared as Editor with everyone in DRIVE_SHARE_WITH (e.g. sharunsparkz@gmail.com).
//
//   VIYAN-1 Portal/
//     Uploads/Week 03/P1 – Bhuvi/2027-01-20 Antenna test – photo.jpg   ← every proof file, with task details in the description
//     Data/Tasks · Task history · Team · Uploads                        ← Google Sheets, rewritten on every sync
//
// Calls:
//   {mode:"file", task_id, path}  after a member uploads (copies that one file, refreshes the Uploads sheet)
//   {mode:"sync"}                 admin/coordinator button or nightly cron: copies anything missing (25 per call) + rewrites all sheets
//   {mode:"status"}               admin tab: is Drive set up, folder link, counts
// Secrets: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN, DRIVE_SHARE_WITH (comma list), optional DRIVE_FOLDER_NAME, CRON_SECRET.
import { createClient } from "jsr:@supabase/supabase-js@2";

const env = (k: string) => Deno.env.get(k) ?? "";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
const configured = () => !!(env("GOOGLE_CLIENT_ID") && env("GOOGLE_CLIENT_SECRET") && env("GOOGLE_REFRESH_TOKEN"));
const FOLDER = "application/vnd.google-apps.folder", SHEET = "application/vnd.google-apps.spreadsheet";
const BATCH = 25;

type Task = { id: number; slot: string; title: string; description: string; subsystem: string; priority: string; kind: string; week_no: number | null;
  due_date: string; status: string; note: string; proof_urls: string[]; completed_at: string | null; updated_at: string };
type Profile = { id: string; full_name: string; email: string; slot: string | null; role: string };

/* ───────────── Google auth + Drive helpers ───────────── */
let accessToken = "", tokenExp = 0;
async function token() {
  if (accessToken && Date.now() < tokenExp - 60_000) return accessToken;
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), refresh_token: env("GOOGLE_REFRESH_TOKEN"), grant_type: "refresh_token" }) });
  const j = await r.json();
  if (!r.ok) throw new Error(`Google sign-in failed (${j.error || r.status}). ${j.error === "invalid_grant" ? "The refresh token expired or was revoked — make a new one (see README, Google Drive step 4)." : ""}`);
  accessToken = j.access_token; tokenExp = Date.now() + j.expires_in * 1000;
  return accessToken;
}
async function drive(path: string, init: RequestInit = {}, upload = false) {
  const r = await fetch(`https://www.googleapis.com/${upload ? "upload/" : ""}drive/v3/${path}`, { ...init, headers: { Authorization: `Bearer ${await token()}`, ...(init.headers || {}) } });
  if (!r.ok) { const t = await r.text(); const e = new Error(`Drive ${r.status}: ${t.slice(0, 300)}`) as Error & { status?: number }; e.status = r.status; throw e; }
  return r.status === 204 ? null : r.json();
}
const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
const safe = (s: string) => s.replace(/[\/\\:*?"<>|\n\r]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);

async function getState(key: string) { const { data } = await db.from("drive_state").select("value").eq("key", key).maybeSingle(); return data?.value as string | undefined; }
async function setState(key: string, value: string) { await db.from("drive_state").upsert({ key, value, updated_at: new Date().toISOString() }); }

const folderCache = new Map<string, string>();
async function folder(name: string, parent: string) {
  const k = parent + "/" + name; if (folderCache.has(k)) return folderCache.get(k)!;
  const found = await drive(`files?q=${encodeURIComponent(`name='${q(name)}' and '${parent}' in parents and mimeType='${FOLDER}' and trashed=false`)}&fields=files(id)&pageSize=1`);
  const id = found.files?.[0]?.id || (await drive("files?fields=id", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent] }) })).id;
  folderCache.set(k, id); return id;
}
// Root folder: remembered in drive_state, re-created if someone deleted it; shared with DRIVE_SHARE_WITH.
async function root() {
  let id = await getState("root_id");
  if (id) {
    try { const f = await drive(`files/${id}?fields=id,trashed`); if (f.trashed) id = undefined; } catch { id = undefined; }
  }
  if (!id) {
    id = (await drive("files?fields=id", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: env("DRIVE_FOLDER_NAME") || "VIYAN-1 Portal", mimeType: FOLDER }) })).id as string;
    await setState("root_id", id); await setState("shared_with", "");
  }
  await share(id);
  return id;
}
async function share(id: string) {
  const want = env("DRIVE_SHARE_WITH").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const done = ((await getState("shared_with")) || "").split(",").filter(Boolean);
  const todo = want.filter((e) => !done.includes(e));
  for (const email of todo) {
    await drive(`files/${id}/permissions?sendNotificationEmail=true&emailMessage=${encodeURIComponent("VIYAN-1 portal uploads and tracker data are copied here automatically.")}`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "user", role: "writer", emailAddress: email }) });
    done.push(email);
  }
  if (todo.length) await setState("shared_with", done.join(","));
}
function multipart(meta: Record<string, unknown>, bytes: Uint8Array, type: string) {
  const b = "viyan" + crypto.randomUUID().replace(/-/g, "");
  const te = new TextEncoder();
  const head = te.encode(`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${type}\r\n\r\n`);
  const tail = te.encode(`\r\n--${b}--`);
  const body = new Uint8Array(head.length + bytes.length + tail.length); body.set(head); body.set(bytes, head.length); body.set(tail, head.length + bytes.length);
  return { body, type: `multipart/related; boundary=${b}` };
}
// Create or overwrite a Google Sheet from CSV
async function writeSheet(key: string, name: string, parent: string, csv: string) {
  const bytes = new TextEncoder().encode(csv);
  const id = await getState(key);
  if (id) {
    try { const r = await drive(`files/${id}?uploadType=media&fields=id,webViewLink`, { method: "PATCH", headers: { "Content-Type": "text/csv" }, body: bytes }, true); return r.webViewLink as string; }
    catch (e) { if ((e as { status?: number }).status !== 404) throw e; }
  }
  const m = multipart({ name, mimeType: SHEET, parents: [parent] }, bytes, "text/csv");
  const r = await drive("files?uploadType=multipart&fields=id,webViewLink", { method: "POST", headers: { "Content-Type": m.type }, body: m.body }, true);
  await setState(key, r.id); return r.webViewLink as string;
}
const csv = (rows: Record<string, unknown>[]) => {
  if (!rows.length) return "No data yet\n";
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => { const s = v == null ? "" : Array.isArray(v) ? v.join(" | ") : String(v); return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : s; };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n") + "\n";
};
const ist = (iso?: string | null) => iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

/* ───────────── copy one proof file ───────────── */
async function copyFile(task: Task, path: string, people: Profile[]) {
  const { data: have } = await db.from("drive_files").select("drive_url").eq("storage_path", path).maybeSingle();
  if (have) return { skipped: true, url: have.drive_url };
  const { data: blob, error } = await db.storage.from("proof").download(path);
  if (error || !blob) throw new Error(`Can't read ${path} from storage: ${error?.message || "missing"}`);
  const uploader = people.find((p) => p.id === path.split("/")[0]);
  const owner = people.find((p) => p.slot === task.slot);
  const who = owner?.full_name || uploader?.full_name || task.slot;
  const original = path.split("/").pop()!.replace(/^\d+-\d+-/, "");
  const r = await root();
  const up = await folder("Uploads", r);
  const wk = await folder(task.week_no ? `Week ${String(task.week_no).padStart(2, "0")}` : "No week", up);
  const mem = await folder(safe(`${task.slot} – ${who}`), wk);
  const stamp = new Date(+(path.split("/").pop()!.split("-")[1]) || Date.now()).toISOString().slice(0, 10);
  const name = safe(`${stamp} ${task.title}`).slice(0, 80) + " – " + safe(original);
  const description = [`Task: ${task.title}`, `Member: ${who} (${task.slot})`, `Uploaded by: ${uploader?.full_name || uploader?.email || "unknown"}`,
    `Week: ${task.week_no ?? "—"} · Due: ${task.due_date} · Type: ${task.kind} · Priority: ${task.priority}`, `Status: ${task.status}`,
    task.note ? `Note: ${task.note}` : "", task.description ? `Details: ${task.description}` : "", `Portal task id: ${task.id}`].filter(Boolean).join("\n");
  const m = multipart({ name, parents: [mem], description }, new Uint8Array(await blob.arrayBuffer()), blob.type || "application/octet-stream");
  const f = await drive("files?uploadType=multipart&fields=id,webViewLink", { method: "POST", headers: { "Content-Type": m.type }, body: m.body }, true);
  await db.from("drive_files").insert({ storage_path: path, task_id: task.id, slot: task.slot, drive_id: f.id, drive_url: f.webViewLink, file_name: name, uploaded_by: uploader?.id ?? null });
  return { copied: true, url: f.webViewLink as string };
}

/* ───────────── data sheets ───────────── */
async function allTasks() {
  let out: Task[] = [], from = 0;
  for (;;) { const { data, error } = await db.from("tasks").select("*").order("due_date").order("id").range(from, from + 999); if (error) throw error; out = out.concat(data as Task[]); if (data.length < 1000) break; from += 1000; }
  return out;
}
async function uploadsSheet(dataFolder: string, people: Profile[]) {
  const { data } = await db.from("drive_files").select("*, task:tasks(title, week_no, status)").order("created_at", { ascending: false }).limit(5000);
  const nameOf = (slot: string) => people.find((p) => p.slot === slot)?.full_name || slot;
  return writeSheet("sheet_uploads", "Uploads", dataFolder, csv((data || []).map((d) => ({
    "Copied to Drive": ist(d.created_at), Member: nameOf(d.slot), Slot: d.slot, Week: d.task?.week_no ?? "", Task: d.task?.title ?? "", "Task status": d.task?.status ?? "",
    File: d.file_name, "Drive link": d.drive_url }))));
}
async function writeAllSheets(people: Profile[], tasks: Task[]) {
  const r = await root(); const dataFolder = await folder("Data", r);
  const nameOf = (slot: string) => people.find((p) => p.slot === slot)?.full_name || slot;
  const { data: links } = await db.from("drive_files").select("storage_path, drive_url");
  const linkOf = new Map((links || []).map((l) => [l.storage_path, l.drive_url]));
  await writeSheet("sheet_tasks", "Tasks", dataFolder, csv(tasks.map((t) => ({
    ID: t.id, Week: t.week_no ?? "", Due: t.due_date, Member: nameOf(t.slot), Slot: t.slot, Type: t.kind, Subsystem: t.subsystem, Priority: t.priority,
    Task: t.title, Details: t.description, Status: t.status, Note: t.note, Completed: ist(t.completed_at), "Last change": ist(t.updated_at),
    Files: (t.proof_urls || []).map((p) => linkOf.get(p) || "(not copied yet)") }))));
  const { data: hist } = await db.from("task_updates").select("*, task:tasks(title, week_no)").order("created_at", { ascending: false }).limit(5000);
  const byId = new Map(people.map((p) => [p.id, p.full_name || p.email]));
  await writeSheet("sheet_history", "Task history", dataFolder, csv((hist || []).map((u) => ({
    When: ist(u.created_at), Member: nameOf(u.slot), "Changed by": byId.get(u.user_id) || "", Week: u.task?.week_no ?? "", Task: u.task?.title ?? "",
    From: u.old_status || "", To: u.new_status || "", Note: u.note || "" }))));
  await writeSheet("sheet_team", "Team", dataFolder, csv(people.map((p) => ({ Name: p.full_name, Email: p.email, Slot: p.slot || "", Access: p.role }))));
  await uploadsSheet(dataFolder, people);
  await setState("last_sync", new Date().toISOString());
}

/* ───────────── handler ───────────── */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const mode = body.mode || "status";
    const cron = !!env("CRON_SECRET") && req.headers.get("x-cron-secret") === env("CRON_SECRET");
    let me: Profile | null = null;
    if (!cron) {
      const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
      const { data: { user } } = await db.auth.getUser(jwt);
      if (!user) return json({ error: "Not signed in" }, 401);
      const { data } = await db.from("profiles").select("*").eq("id", user.id).single();
      me = data as Profile;
    }
    const staff = cron || ["admin", "coordinator"].includes(me?.role || "");
    if (mode !== "file" && !staff) return json({ error: "Only the team lead or coordinator can do this" }, 403);
    if (!configured()) return json({ configured: false, copied: false, message: "Google Drive isn't set up yet (see README → Google Drive)." });

    const { data: people } = await db.from("profiles").select("id, full_name, email, slot, role");
    const team = (people || []) as Profile[];

    if (mode === "status") {
      const r = await root();
      const { count } = await db.from("drive_files").select("storage_path", { count: "exact", head: true });
      const tasks = await allTasks();
      const total = tasks.reduce((a, t) => a + (t.proof_urls?.length || 0), 0);
      return json({ configured: true, folder_url: `https://drive.google.com/drive/folders/${r}`, copied_files: count ?? 0, total_files: total,
        shared_with: env("DRIVE_SHARE_WITH"), last_sync: await getState("last_sync") || null });
    }

    if (mode === "file") {
      const { task_id, path } = body;
      if (!task_id || !path) return json({ error: "task_id and path are required" }, 400);
      if (!staff && !String(path).startsWith(me!.id + "/")) return json({ error: "You can only copy your own uploads" }, 403);
      const { data: task } = await db.from("tasks").select("*").eq("id", task_id).single();
      if (!task || !(task as Task).proof_urls?.includes(path)) return json({ error: "That file isn't attached to this task" }, 400);
      try {
        const r = await copyFile(task as Task, path, team);
        try { await uploadsSheet(await folder("Data", await root()), team); } catch (_) { /* sheet refresh is best-effort */ }
        return json({ configured: true, ...r });
      } catch (e) { return json({ configured: true, copied: false, error: String((e as Error).message || e) }); }
    }

    if (mode === "sync") {
      const tasks = await allTasks();
      const { data: done } = await db.from("drive_files").select("storage_path");
      const have = new Set((done || []).map((d) => d.storage_path));
      const missing = tasks.flatMap((t) => (t.proof_urls || []).filter((p) => !p.startsWith("data:") && !have.has(p)).map((p) => ({ t, p })));
      const errors: string[] = []; let copied = 0;
      for (const { t, p } of missing.slice(0, BATCH)) {
        try { const r = await copyFile(t, p, team); if (r.copied) copied++; } catch (e) { errors.push(`${p}: ${(e as Error).message}`); }
      }
      const remaining = Math.max(0, missing.length - BATCH);
      // Rewrite the sheets when everything is copied, or when this batch made no progress (so a broken file can't block them forever)
      const writeNow = !remaining || !copied;
      if (writeNow) await writeAllSheets(team, await allTasks());
      return json({ configured: true, copied, remaining: remaining + errors.length, failed: errors.length, errors: errors.slice(0, 5), sheets_updated: writeNow });
    }
    return json({ error: "Unknown mode" }, 400);
  } catch (e) { return json({ error: String((e as Error).message || e) }, 500); }
});
