import { isDemo, getSession, signOut, listTasks, getSettings, saveSettings, listProfiles, updateProfile, inviteMember, deleteMember, listSlots, updateSlot, createSlot, deleteSlot,
  recentUpdates, deleteUpdates, slotActivity, shiftPlan, alertLog, logAlert, sendAlert, createTask, updateTask, deleteTask, todayISO, STATUSES, DEFAULT_SETTINGS, driveCopy } from "./api.js";
import { SLOTS, PLAN_SLOTS, applySlots, SUBSYSTEMS, PHASES, GATES, WEEKS, addDays } from "./roadmap.js";
import { $, $$, esc, fmtDate, fmtWhen, isLate, isOpen, slotInfo, starfield, nav, demoBanner, toast, daysBetween, bottlenecks, fillTemplate, waNumber, statusLabel, ask, copyText } from "./ui.js";
import { taskHTML, wireTasks } from "./tasks.js";

starfield(); demoBanner();
const session = await getSession();
if (!session) { location.replace("login.html"); throw new Error("Not signed in"); }
const me = session.profile;
if (!["admin", "coordinator"].includes(me.role)) { location.replace("member.html"); throw new Error("Not staff"); }
const isAdmin = me.role === "admin";
nav(`${me.slot ? `<a class="btn sm" href="member.html">My tasks</a>` : ""}<a class="btn sm" href="hub.html">Team hub</a><a class="btn sm" href="github.html">GitHub</a><a href="index.html" class="hide-sm">Homepage</a><button class="btn sm ghost" id="out">Log out</button>`);
$("#out").onclick = async () => { await signOut(); location.href = "login.html"; };
$("#roleLine").textContent = isAdmin ? `Admin · ${me.full_name || "Team lead"}` : `Project coordinator (co-admin) · ${me.full_name || ""}`;
$("#dateLine").textContent = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });

let tasks = [], people = [], slots = [], settings = { ...DEFAULT_SETTINGS }, activity = {}, updates = [], alerts = [], flags = [];
let tab = "overview", f = { week: "", slot: "", status: "open", kind: "", q: "" }, repWeek = 0;
const today = todayISO();
const curWeek = () => Math.min(16, Math.max(1, Math.floor(daysBetween(settings.start_date, today) / 7) + 1));
const nameOf = slot => people.find(p => p.slot === slot)?.full_name || slots.find(s => s.slot === slot)?.default_name || slotInfo(slot).name;
const personOf = slot => people.find(p => p.slot === slot);

async function load() {
  [tasks, people, slots, settings, activity, updates, alerts] = await Promise.all([
    listTasks(), listProfiles(), listSlots(), getSettings(), slotActivity(), recentUpdates(80), alertLog(60)]);
  applySlots(slots);
  flags = bottlenecks(tasks, settings, activity, people);
  if (!repWeek) repWeek = curWeek();
  render();
}
$("#refresh").onclick = () => load().then(() => toast("Updated"));

const TABS = () => [
  ["overview", "Overview", new Set(flags.map(f => f.slot)).size],
  ["review", "Review queue", tasks.filter(t => t.status === "review").length],
  ["standup", "Standup"], ["tasks", "Tasks"], ["report", "Weekly report"], ["timeline", "Timeline"], ["team", "Team"], ["drive", "Google Drive"], ["alerts", "Alerts" + (isAdmin ? " & settings" : "")],
];

function tiles() {
  const wk = tasks.filter(t => t.week_no === curWeek());
  const done = tasks.filter(t => t.status === "done").length;
  const od = tasks.filter(t => isLate(t)).length, bl = tasks.filter(t => t.status === "blocked").length, rv = tasks.filter(t => t.status === "review").length;
  $("#tiles").innerHTML = [
    ["", `${tasks.length ? Math.round(done / tasks.length * 100) : 0}%`, `overall (${done}/${tasks.length})`],
    ["ok", `${wk.length ? Math.round(wk.filter(t => t.status === "done").length / wk.length * 100) : 0}%`, `week ${curWeek()} done`],
    [od ? "bad" : "ok", od, "overdue tasks"], [bl ? "warn" : "ok", bl, "blocked"], ["rev", rv, "waiting for review"], [flags.length ? "bad" : "ok", new Set(flags.map(f => f.slot)).size, "members flagged"],
  ].map(([c, v, l]) => `<div class="tile ${c}"><b>${v}</b><span>${l}</span></div>`).join("");
}

function render() {
  tiles();
  $("#tabs").innerHTML = TABS().map(([k, l, n]) => `<button role="tab" data-t="${k}" aria-selected="${tab === k}">${l}${n ? `<span class="ct">${n}</span>` : ""}</button>`).join("");
  ({ overview, review, standup, tasksTab, report, timeline, team, alertsTab, driveTab })[{ tasks: "tasksTab", alerts: "alertsTab", drive: "driveTab" }[tab] || tab]();
}
$("#tabs").onclick = e => { const b = e.target.closest("button"); if (b) { tab = b.dataset.t; render(); } };

/* ───────────── contact helpers ───────────── */
function contactButtons(slot) {
  const p = personOf(slot), pending = tasks.filter(t => t.slot === slot && isLate(t));
  const wa = p?.phone ? `<a class="btn sm wa" target="_blank" rel="noopener" data-wa="${slot}" href="https://wa.me/${waNumber(p.phone)}?text=${encodeURIComponent(fillTemplate(settings.wa_template, p.full_name || nameOf(slot), pending))}">WhatsApp</a>` : `<span class="dim" title="Add a phone number in the Team tab">no phone</span>`;
  const em = p?.email ? `<button class="btn sm" data-mail="${slot}">Email</button>` : `<span class="dim">no email</span>`;
  return `<span style="display:inline-flex;gap:6px;flex-wrap:wrap">${em}${wa}</span>`;
}
document.addEventListener("click", async e => {
  const wa = e.target.closest("[data-wa]");
  if (wa) logAlert({ slot: wa.dataset.wa, channel: "whatsapp", status: "opened", detail: "WhatsApp chat opened by " + (me.full_name || me.role), sent_by: me.id }).catch(() => {});
  const m = e.target.closest("[data-mail]");
  if (m) { m.disabled = true; try { const r = await sendAlert({ mode: "single", slot: m.dataset.mail, channel: "email" }); toast(r?.demo ? "Demo mode: email logged, not sent" : `Email sent to ${nameOf(m.dataset.mail)}`); } catch (err) { toast("Email failed: " + err.message); } m.disabled = false; }
});

/* ───────────── OVERVIEW ───────────── */
const activityHTML = () => updates.slice(0, 25).map(u => `<div style="display:flex;gap:10px;align-items:start;padding:8px 0;border-bottom:1px solid var(--line);font-size:14px"><div style="flex:1"><span class="dim mono" style="font-size:12px">${fmtWhen(u.created_at)}</span><br><b>${esc(nameOf(u.slot))}</b> → <span class="st-${u.new_status}">${statusLabel(u.new_status)}</span> · ${esc(u.task?.title || "")}${u.note ? `<br><span class="muted">“${esc(u.note)}”</span>` : ""}</div>${isAdmin ? `<button class="btn sm danger" data-delu="${u.id}" aria-label="Delete this activity entry">Delete</button>` : ""}</div>`).join("") || `<p class="muted">No updates yet.</p>`;
async function removeActivity(id) {
  const all = id == null;
  if (!(await ask({ title: all ? "Delete all recent activity?" : "Delete this activity entry?", text: `${all ? "The whole activity history, including older entries not shown here, is" : "It is"} removed permanently. Tasks, their status and notes stay as they are.`, ok: all ? "Delete all" : "Delete", danger: true }))) return;
  try { await deleteUpdates(id); updates = await recentUpdates(80); toast(all ? "Activity cleared" : "Entry deleted"); } catch (e) { toast("Not deleted: " + e.message); }
  if ($("#actList")) { $("#actList").innerHTML = activityHTML(); if ($("#actClear")) $("#actClear").hidden = !updates.length; }
}
function overview() {
  const wkN = curWeek(), icons = { overdue: "!", blocked: "■", inactive: "z", load: "≡" };
  const rows = SLOTS.map(s => {
    const mine = tasks.filter(t => t.slot === s.slot), wk = mine.filter(t => t.week_no === wkN);
    const d = wk.filter(t => t.status === "done").length, od = mine.filter(t => isLate(t)).length;
    const bl = mine.filter(t => t.status === "blocked").length, rv = mine.filter(t => t.status === "review").length;
    const all = mine.length ? Math.round(mine.filter(t => t.status === "done").length / mine.length * 100) : 0;
    return `<tr><td><b>${esc(nameOf(s.slot))}</b><br><small class="dim">${s.slot} · ${esc(s.subsystem)}</small></td>
      <td><div style="display:flex;gap:8px;align-items:center"><div class="bar" style="flex:1"><i style="width:${wk.length ? d / wk.length * 100 : 0}%"></i></div><span class="mono">${d}/${wk.length}</span></div></td>
      <td class="num">${all}%</td><td class="num ${od ? "b-bad" : ""}">${od}</td><td class="num ${bl ? "b-warn" : ""}">${bl}</td><td class="num">${rv}</td>
      <td>${activity[s.slot] ? fmtWhen(activity[s.slot]) : `<span class="dim">never</span>`}</td><td>${contactButtons(s.slot)}</td></tr>`;
  }).join("");
  const sub = SUBSYSTEMS.map(n => { const ts = tasks.filter(t => t.subsystem === n && t.due_date <= addDays(settings.start_date, wkN * 7 - 1)); const d = ts.filter(t => t.status === "done").length; const p = ts.length ? Math.round(d / ts.length * 100) : 0; return `<div class="r"><span>${n}</span><div class="bar"><i style="width:${p}%"></i></div><span class="mono">${p}%</span></div>`; }).join("");
  $("#panel").innerHTML = `
  <div class="card"><h3>Bottlenecks today</h3><p class="muted" style="margin:0 0 14px">Rules: overdue ≥ ${settings.overdue_days} day · blocked ≥ ${settings.blocked_days} days · no update for ≥ ${settings.inactive_days} days · more than ${settings.max_open} open tasks due this week. ${isAdmin ? "Change them under Alerts & settings." : ""}</p>
    <div class="flags">${flags.length ? SLOTS.filter(s => flags.some(f => f.slot === s.slot)).map(s => { const fs = flags.filter(f => f.slot === s.slot); const worst = ["overdue", "blocked", "inactive", "load"].find(k => fs.some(f => f.type === k)); const ex = fs.flatMap(f => f.tasks).filter((t, i, a) => a.indexOf(t) === i).slice(0, 3);
      return `<div class="flag"><span class="ic ${worst}">${icons[worst]}</span><div><b>${esc(nameOf(s.slot))}</b> ${fs.map(f => `<span class="tag">${f.type.toUpperCase()}</span>`).join(" ")}<p>${fs.map(f => esc(f.text)).join(" · ")}${ex.length ? `<br><span class="dim">e.g. ${ex.map(t => esc(t.title)).join(" · ")}</span>` : ""}</p></div>${contactButtons(s.slot)}</div>`; }).join("") : `<div class="empty">No bottlenecks. Everyone is on track.</div>`}</div></div>
  <div class="card"><h3>Members — week ${wkN}</h3>
    <div class="tbl-wrap" style="margin-top:10px"><table class="tbl"><thead><tr><th>Member</th><th style="min-width:160px">This week</th><th>Overall</th><th>Overdue</th><th>Blocked</th><th>Review</th><th>Last update</th><th>Remind</th></tr></thead><tbody>${rows}</tbody></table></div></div>
  <div class="grid2" style="margin-top:14px;align-items:start">
    <div class="card" style="margin:0"><h3>Subsystems — done so far</h3><p class="muted" style="margin:0 0 12px;font-size:13px">Tasks due up to the end of this week.</p><div class="subsys">${sub}</div></div>
    <div class="card" style="margin:0"><div style="display:flex;gap:10px;align-items:center;justify-content:space-between"><h3 style="margin:0">Recent activity</h3>${isAdmin ? `<button class="btn sm danger" id="actClear"${updates.length ? "" : " hidden"}>Delete all</button>` : ""}</div><div id="actList" style="max-height:340px;overflow:auto;margin-top:6px">${activityHTML()}</div></div>
  </div>`;
  if (!isAdmin) return;
  $("#actClear").onclick = () => removeActivity();
  $("#actList").onclick = e => { const b = e.target.closest("[data-delu]"); if (b) removeActivity(+b.dataset.delu); };
}

/* ───────────── REVIEW ───────────── */
function review() {
  const rv = tasks.filter(t => t.status === "review");
  $("#panel").innerHTML = rv.length ? `<p class="muted">Weekly deliverables submitted by members. Approve to mark them done, or send them back with a note.</p><div class="tasks" id="tl">${rv.map(t => taskHTML(t, { staff: true, showOwner: true, people })).join("")}</div>` : `<div class="empty">Nothing waiting for review.</div>`;
}

/* ───────────── STANDUP ───────────── */
function standup() {
  const prev = addDays(today, new Date(today + "T00:00:00Z").getUTCDay() === 1 ? -2 : -1); // on Monday look back to Saturday
  const dayOf = iso => iso ? new Date(new Date(iso) - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10) : "";
  const rows = SLOTS.map(s => { const m = tasks.filter(t => t.slot === s.slot); return { s, done: m.filter(t => t.status === "done" && dayOf(t.completed_at) >= prev), now: m.filter(t => isOpen(t) && t.due_date === today), late: m.filter(t => isLate(t)), blocked: m.filter(t => t.status === "blocked") }; });
  const li = (a, f = t => esc(t.title)) => a.length ? `<ul>${a.slice(0, 5).map(t => `<li>${f(t)}</li>`).join("")}${a.length > 5 ? `<li class="dim">and ${a.length - 5} more</li>` : ""}</ul>` : `<span class="dim">—</span>`;
  const text = `VIYAN-1 standup, ${fmtDate(today, { weekday: "short", day: "numeric", month: "short" })}\n` + rows.map(r => `\n*${nameOf(r.s.slot)}* (${r.s.slot})\n` + ([...r.now.map(t => `- Today: ${t.title}`), ...r.blocked.map(t => `- Blocked: ${t.title}${t.note ? ` (${t.note})` : ""}`), ...(r.late.length ? [`- Overdue: ${r.late.length}`] : [])].join("\n") || "- Nothing due today")).join("\n");
  $("#panel").innerHTML = `<div class="toolbar no-print"><p class="muted" style="margin:0;flex:1">For the 15-minute morning meeting. “Finished” counts from ${fmtDate(prev, { weekday: "long" })}.</p><button class="btn" id="suCopy">Copy for team chat</button><a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">Share on WhatsApp</a></div>
    <div class="tbl-wrap"><table class="tbl standup"><thead><tr><th>Member</th><th>Finished</th><th>Today</th><th>Blocked</th><th>Overdue</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${esc(nameOf(r.s.slot))}</b><br><small class="dim">${r.s.slot} · ${esc(r.s.subsystem)}</small></td><td>${li(r.done)}</td><td>${li(r.now)}</td><td>${li(r.blocked, t => `${esc(t.title)}${t.note ? `<br><span class="b-warn">${esc(t.note)}</span>` : ""}`)}</td><td>${li(r.late)}</td></tr>`).join("")}</tbody></table></div>`;
  $("#suCopy").onclick = () => copyText(text, "Standup copied");
}

/* ───────────── TASKS ───────────── */
function tasksTab() {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = tasks.filter(t => words.every(w => `${t.title} ${t.description || ""} ${t.note || ""}`.toLowerCase().includes(w)) && (!f.week || t.week_no === +f.week) && (!f.slot || t.slot === f.slot) && (!f.kind || t.kind === f.kind)
    && (f.status === "" || (f.status === "open" ? isOpen(t) : f.status === "late" ? isLate(t) : t.status === f.status)));
  const shown = list.slice(0, 150);
  $("#panel").innerHTML = `<div class="toolbar">
    <label class="field">Week<select id="fw"><option value="">All weeks</option>${WEEKS.map((w, i) => `<option value="${i + 1}"${+f.week === i + 1 ? " selected" : ""}>Week ${i + 1}</option>`).join("")}</select></label>
    <label class="field">Member<select id="fs"><option value="">Everyone</option>${SLOTS.map(s => `<option value="${s.slot}"${f.slot === s.slot ? " selected" : ""}>${esc(nameOf(s.slot))}</option>`).join("")}</select></label>
    <label class="field">Status<select id="fst">${[["", "Any"], ["open", "Not done"], ["late", "Overdue"], ...STATUSES].map(([v, l]) => `<option value="${v}"${f.status === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>
    <label class="field">Type<select id="fk"><option value="">Daily + weekly</option><option value="daily"${f.kind === "daily" ? " selected" : ""}>Daily</option><option value="weekly"${f.kind === "weekly" ? " selected" : ""}>Weekly deliverables</option></select></label>
    <label class="field">Search<input type="search" id="fq" value="${esc(f.q)}" placeholder="Type and press Enter"></label>
    <button class="btn pri" id="newT" style="margin-left:auto">+ New task</button></div>
    <p class="muted" style="font-size:13px">${list.length} task(s)${list.length > 150 ? " — showing the first 150, narrow the filters to see more" : ""}</p>
    <div class="tasks" id="tl">${shown.map(t => taskHTML(t, { staff: true, showOwner: true, people })).join("") || `<div class="empty">No tasks match.</div>`}</div>`;
  const bind = (id, k) => $(id).onchange = e => { f[k] = e.target.value; render(); };
  bind("#fw", "week"); bind("#fs", "slot"); bind("#fst", "status"); bind("#fk", "kind"); bind("#fq", "q");
  $("#newT").onclick = () => editTask(null);
}
function editTask(t) {
  const n = t || { title: "", description: "", slot: f.slot || "P1", kind: "daily", due_date: today, priority: "medium", status: "todo" };
  $("#mbox").innerHTML = `<h2>${t ? "Edit task" : "New task"}</h2>
    <label class="field">Title<input id="eT" value="${esc(n.title)}" required></label>
    <label class="field">Description<textarea id="eD">${esc(n.description || "")}</textarea></label>
    <div class="grid2">
      <label class="field">Assigned to<select id="eS">${SLOTS.map(s => `<option value="${s.slot}"${s.slot === n.slot ? " selected" : ""}>${esc(nameOf(s.slot))} (${s.slot})</option>`).join("")}</select></label>
      <label class="field">Type<select id="eK"><option value="daily"${n.kind === "daily" ? " selected" : ""}>Daily task</option><option value="weekly"${n.kind === "weekly" ? " selected" : ""}>Weekly deliverable</option></select></label>
      <label class="field">Due date<input id="eDue" type="date" value="${n.due_date}"></label>
      <label class="field">Priority<select id="eP">${["low", "medium", "high", "critical"].map(p => `<option${p === n.priority ? " selected" : ""}>${p}</option>`).join("")}</select></label>
      <label class="field">Status<select id="eSt">${STATUSES.map(([v, l]) => `<option value="${v}"${v === n.status ? " selected" : ""}>${l}</option>`).join("")}</select></label>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" id="eSave">${t ? "Save changes" : "Create task"}</button><button class="btn" id="eCancel">Cancel</button>${t ? `<button class="btn danger" id="eDel" style="margin-left:auto">Delete</button>` : ""}</div>`;
  $("#modal").hidden = false; $("#eT").focus();
  $("#eCancel").onclick = closeModal;
  $("#eSave").onclick = async () => {
    const due = $("#eDue").value, slot = $("#eS").value;
    if (!$("#eT").value.trim() || !due) return toast("Title and due date are required");
    const row = { title: $("#eT").value.trim(), description: $("#eD").value.trim(), slot, subsystem: slotInfo(slot).subsystem, kind: $("#eK").value, due_date: due,
      week_no: Math.max(1, Math.floor(daysBetween(settings.start_date, due) / 7) + 1), priority: $("#eP").value, status: $("#eSt").value };
    try {
      if (t) Object.assign(t, await updateTask(t.id, row, me)); else { row.created_by = isDemo ? undefined : me.id; tasks.push(await createTask(row)); }
      closeModal(); flags = bottlenecks(tasks, settings, activity, people); render(); toast(t ? "Task saved" : "Task created");
    } catch (e) { toast("Not saved: " + e.message); }
  };
  if (t) $("#eDel").onclick = async () => { if (!(await ask({ title: "Delete this task?", text: t.title, ok: "Delete", danger: true }))) return; try { await deleteTask(t.id); tasks = tasks.filter(x => x !== t); closeModal(); render(); toast("Deleted"); } catch (e) { toast(e.message); } };
}
function closeModal() { $("#modal").hidden = true; }
$("#modal").onclick = e => { if (e.target.id === "modal") closeModal(); };
addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });
wireTasks($("#panel"), { getTask: id => tasks.find(t => t.id === id), me, staff: true, onEdit: editTask, onChange: () => { flags = bottlenecks(tasks, settings, activity, people); render(); } });

/* ───────────── WEEKLY REPORT ───────────── */
function reportRows(w) {
  return SLOTS.map(s => {
    const wk = tasks.filter(t => t.slot === s.slot && t.week_no === w), daily = wk.filter(t => t.kind === "daily"), del = wk.find(t => t.kind === "weekly");
    return { slot: s.slot, name: nameOf(s.slot), role: s.role, daily_done: daily.filter(t => t.status === "done").length, daily_total: daily.length,
      deliverable: del?.title || "—", deliverable_status: del ? statusLabel(del.status) : "—", blocked: wk.filter(t => t.status === "blocked").length,
      late: wk.filter(t => isLate(t)).length, notes: wk.filter(t => t.note).map(t => `${t.title}: ${t.note}`).join(" | ") };
  });
}
function report() {
  const w = repWeek, rows = reportRows(w), meta = WEEKS[w - 1], ws = addDays(settings.start_date, (w - 1) * 7);
  const tot = rows.reduce((a, r) => a + r.daily_total + (r.deliverable !== "—"), 0), dn = tasks.filter(t => t.week_no === w && t.status === "done").length;
  $("#panel").innerHTML = `<div class="toolbar no-print"><div class="weeknav"><button class="btn sm" id="rp" ${w <= 1 ? "disabled" : ""}>←</button><b>Week ${w}</b><button class="btn sm" id="rn" ${w >= 16 ? "disabled" : ""}>→</button></div>
    <button class="btn" id="xls" style="margin-left:auto">Export Excel</button><button class="btn" id="pdf">Print / save PDF</button></div>
    <div class="card"><p class="eyebrow">VIYAN-1 · weekly progress report</p><h3 style="font-size:24px;margin-top:8px">Week ${w}${meta ? ` — ${esc(meta[0])}` : ""}</h3>
      <p class="muted" style="margin:4px 0 0">${fmtDate(ws, { day: "numeric", month: "short", year: "numeric" })} – ${fmtDate(addDays(ws, 5), { day: "numeric", month: "short", year: "numeric" })} · ${meta ? `Team goal: ${esc(meta[2])}` : ""}</p>
      <p style="margin:10px 0 0"><b>${dn}/${tot}</b> tasks done (${tot ? Math.round(dn / tot * 100) : 0}%) · ${rows.reduce((a, r) => a + r.late, 0)} overdue · ${rows.reduce((a, r) => a + r.blocked, 0)} blocked</p></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Member</th><th>Daily tasks</th><th>Weekly deliverable</th><th>Status</th><th>Overdue</th><th>Blocked</th><th>Notes</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td><b>${esc(r.name)}</b><br><small class="dim">${esc(r.role)}</small></td><td class="num">${r.daily_done}/${r.daily_total}</td><td>${esc(r.deliverable)}</td><td>${esc(r.deliverable_status)}</td><td class="num ${r.late ? "b-bad" : ""}">${r.late}</td><td class="num ${r.blocked ? "b-warn" : ""}">${r.blocked}</td><td style="font-size:13px;max-width:280px">${esc(r.notes) || "<span class='dim'>—</span>"}</td></tr>`).join("")}
    </tbody></table></div><p class="print-only" style="font-size:11px;margin-top:10px">Generated ${new Date().toLocaleString("en-IN")} from the VIYAN-1 tracker.</p>`;
  $("#rp").onclick = () => { repWeek--; render(); }; $("#rn").onclick = () => { repWeek++; render(); };
  $("#pdf").onclick = () => { try { print(); } catch { toast("Printing is blocked here — open the site directly to save a PDF"); } };
  $("#xls").onclick = async () => {
    try {
      const XLSX = await import("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm");
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map(r => ({ Member: r.name, Role: r.role, "Daily done": r.daily_done, "Daily total": r.daily_total, Deliverable: r.deliverable, "Deliverable status": r.deliverable_status, Overdue: r.late, Blocked: r.blocked, Notes: r.notes }))), "Summary");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tasks.filter(t => t.week_no === w).map(t => ({ Member: nameOf(t.slot), Type: t.kind, Task: t.title, Due: t.due_date, Status: statusLabel(t.status), Priority: t.priority, Note: t.note || "" }))), "Tasks");
      XLSX.writeFile(wb, `VIYAN-1 week ${w} report.xlsx`);
    } catch (e) { toast("Export failed: " + e.message); }
  };
}

/* ───────────── TIMELINE ───────────── */
function timeline() {
  const start = settings.start_date, dIn = daysBetween(start, today);
  const byWeek = WEEKS.map((w, i) => { const ts = tasks.filter(t => t.week_no === i + 1); return { w: i + 1, total: ts.length, done: ts.filter(t => t.status === "done").length, late: ts.filter(t => isLate(t)).length }; });
  $("#panel").innerHTML = `<div class="card"><h3>Phases and review gates</h3><p class="muted" style="margin:0 0 16px">Week 1 starts ${fmtDate(start, { day: "numeric", month: "short", year: "numeric" })}. Gate dates are planned Saturdays until IN-SPACe publishes official PDR/CDR deadlines.</p>
    <div class="gantt" style="margin:0;padding:0;border:0;background:none"><div class="gantt-grid" id="gg">
    ${PHASES.map(p => `<div class="g-row"><span>${esc(p[0])}</span><div class="g-track"><i class="g-bar" style="left:${(p[2] - 1) / 16 * 100}%;width:${(p[3] - p[2] + 1) / 16 * 100}%;background:${p[1]}">W${p[2]}–${p[3]}</i></div></div>`).join("")}
    <div class="g-row"><span>Tasks done per week</span><div class="g-track" style="height:60px;display:grid;grid-template-columns:repeat(16,1fr);gap:3px;align-items:end;padding:4px;background:var(--bg2)">${byWeek.map(b => `<div title="Week ${b.w}: ${b.done}/${b.total} done, ${b.late} overdue" style="height:${b.total ? Math.max(4, b.done / b.total * 52) : 4}px;background:${b.late ? "var(--bad)" : b.done === b.total && b.total ? "var(--ok)" : "var(--acc)"};border-radius:3px"></div>`).join("")}</div></div>
    <div class="g-axis"><span></span>${byWeek.map(b => `<span>${b.w}</span>`).join("")}</div></div></div>
    <div class="gates">${GATES.map(([w, n]) => { const d = addDays(start, (w - 1) * 7 + 5); const wt = byWeek[w - 1]; return `<div class="gate${d < today ? " done" : ""}"><b>WEEK ${w}</b>${esc(n)}<small>${fmtDate(d, { weekday: "short", day: "numeric", month: "short" })} · week ${wt.done}/${wt.total}</small></div>`; }).join("")}</div></div>`;
  if (dIn >= 0 && dIn < 112) { const grid = $("#gg"), track = grid.querySelector(".g-track"); const r = track.getBoundingClientRect(), gr = grid.getBoundingClientRect(); const t = document.createElement("div"); t.className = "g-today"; t.style.left = (r.left - gr.left + r.width * dIn / 112) + "px"; grid.appendChild(t); }
}

/* ───────────── TEAM ───────────── */
// Extra slots (beyond the 7 in the plan) let the team grow to any size. Codes continue the series: M3, E4, C2 …
const PREFIX = { Systems: "P", Mechanical: "M", Electronics: "E", Firmware: "F", Communication: "C" };
async function addSlot(role, subsystem) {
  const rows = await listSlots(), nums = rows.map(s => s.slot).filter(c => new RegExp(`^${PREFIX[subsystem]}\\d+$`).test(c)).map(c => +c.slice(1));
  const code = PREFIX[subsystem] + (Math.max(0, ...nums) + 1);
  await createSlot({ slot: code, default_name: `${subsystem} ${rows.filter(s => s.subsystem === subsystem).length + 1}`, role, subsystem, sort: Math.max(rows.length, ...rows.map(s => (s.sort ?? 0) + 1)) });
  return code;
}
async function reloadSlots() { slots = await listSlots(); applySlots(slots); }
const isExtra = slot => !PLAN_SLOTS.some(s => s.slot === slot);
function team() {
  const unlinked = SLOTS.filter(s => !people.some(p => p.slot === s.slot));
  $("#panel").innerHTML = `<div class="card"><h3>Team accounts</h3><p class="muted" style="margin:0 0 6px">Admins (${people.filter(p => p.role === "admin").map(p => esc(p.full_name || p.email)).join(", ") || "none"}) all have the same power.</p><p class="muted" style="margin:0 0 12px">Each account is linked to one plan slot (P1, M1 …). Tasks belong to the slot. The first 7 slots already have the 16-week plan; add as many extra members as you like below, then give them tasks in the Tasks tab. Email and phone are visible only to admins.</p>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Email</th><th>WhatsApp</th><th>Slot</th><th>Access</th><th>Public</th><th>Last seen</th>${isAdmin ? "<th>Actions</th>" : ""}</tr></thead><tbody>
    ${people.map(p => `<tr data-id="${esc(p.id)}"><td>${isAdmin ? `<input class="inp" data-f="full_name" value="${esc(p.full_name || "")}">` : esc(p.full_name)}</td><td style="font-size:13px">${esc(p.email || "")}</td>
      <td>${isAdmin ? `<input class="inp" data-f="phone" value="${esc(p.phone || "")}" placeholder="+91…">` : esc(p.phone || "—")}</td>
      <td>${isAdmin ? `<select class="inp" data-f="slot"><option value="">— none —</option>${SLOTS.map(s => `<option value="${s.slot}"${p.slot === s.slot ? " selected" : ""}>${s.slot} · ${esc(s.subsystem)}</option>`).join("")}</select>` : esc(p.slot || "—")}</td>
      <td>${isAdmin && p.id !== me.id ? `<select class="inp" data-f="role">${["member", "coordinator", "admin"].map(r => `<option${p.role === r ? " selected" : ""}>${r}</option>`).join("")}</select>` : esc(p.role) + (p.id === me.id ? ' <span class="dim">(you)</span>' : "")}</td>
      <td>${isAdmin ? `<input type="checkbox" data-f="is_public"${p.is_public ? " checked" : ""} aria-label="Show on public page">` : (p.is_public ? "yes" : "no")}</td>
      <td style="font-size:13px">${p.last_seen ? fmtWhen(p.last_seen) : "—"}</td>${isAdmin ? `<td style="white-space:nowrap"><button class="btn sm" data-savep>Save</button> ${p.id !== me.id ? `<button class="btn sm danger" data-delp>Delete</button>` : ""}</td>` : ""}</tr>`).join("")}
    </tbody></table></div>
    ${unlinked.length ? `<p class="b-warn" style="font-size:14px;margin-top:12px">Slots with nobody linked yet: ${unlinked.map(s => `${s.slot} (${esc(s.role)})`).join(", ")}</p>` : ""}</div>
    ${isAdmin ? `<div class="card"><h3>Add a member or admin</h3><p class="muted" style="margin:0 0 12px">They get an email invite and choose a password — or set a password here so they can log in right away.</p>
      <div class="grid2"><label class="field">Full name<input id="iN"></label><label class="field">Email<input id="iE" type="email"></label><label class="field">WhatsApp number<input id="iP" inputmode="tel" placeholder="+91 98765 43210"></label>
      <label class="field">Plan slot<select id="iS"><option value="+"${unlinked.length ? "" : " selected"}>+ New slot (extra member)</option><option value="">— no slot —</option>${SLOTS.filter(s => !personOf(s.slot)).map(s => `<option value="${s.slot}"${unlinked[0]?.slot === s.slot ? " selected" : ""}>${s.slot} · ${esc(s.role)}</option>`).join("")}</select></label>
      <label class="field" data-newslot>Their role in the team<input id="iRole" placeholder="e.g. Mechanical: 3D printing"></label>
      <label class="field" data-newslot>Subsystem<select id="iSub">${SUBSYSTEMS.map(n => `<option>${n}</option>`).join("")}</select></label>
      <label class="field">Access<select id="iR"><option value="member">Member</option><option value="coordinator">Coordinator (co-admin)</option><option value="admin">Admin (same power as you)</option></select></label>
      <label class="field">Password (optional)<input id="iW" type="password" autocomplete="new-password" placeholder="Leave empty to email an invite"></label></div>
      <p class="muted" style="font-size:13px;margin:10px 0 0">Admins can do everything you can, including adding and removing other admins. An admin doesn't need a plan slot — choose “— no slot —”. If you set a password, share it privately and ask them to change it after first login (Log in → Forgot password).</p>
      <button class="btn pri" id="iGo" style="margin-top:12px">Add person</button></div>` : ""}
    <div class="card"><h3>Slot names on the public page</h3><p class="muted" style="margin:0 0 12px">Shown when a slot has no linked member yet.${isAdmin ? " Extra slots can be removed once nobody is linked and they have no tasks." : ""}</p><div class="grid2">${slots.map(s => `<label class="field">${s.slot} · ${esc(s.role)}<input class="inp" data-slotname="${s.slot}" value="${esc(s.default_name || "")}"${isAdmin ? "" : " disabled"}>${isAdmin && isExtra(s.slot) && !personOf(s.slot) ? `<button class="btn sm danger" data-delslot="${s.slot}" style="justify-self:start">Remove slot ${s.slot}</button>` : ""}</label>`).join("")}</div>${isAdmin ? `<button class="btn" id="slotSave" style="margin-top:12px">Save slot names</button>` : ""}</div>`;
  if (!isAdmin) return;
  $$("[data-savep]").forEach(b => b.onclick = async () => {
    const tr = b.closest("tr"), patch = {}; tr.querySelectorAll("[data-f]").forEach(i => patch[i.dataset.f] = i.type === "checkbox" ? i.checked : (i.value.trim() || (i.dataset.f === "slot" ? null : "")));
    if (patch.slot && people.some(p => p.slot === patch.slot && p.id !== tr.dataset.id)) return toast(`Slot ${patch.slot} is already linked to someone else`);
    const cur = people.find(p => p.id === tr.dataset.id);
    if (cur.role === "admin" && patch.role && patch.role !== "admin" && people.filter(p => p.role === "admin").length <= 1) return toast("This is the last admin — make someone else admin first");
    if (patch.role === "admin" && cur.role !== "admin" && !(await ask({ title: `Make ${cur.full_name || cur.email} an admin?`, text: "They get the same full control you have.", ok: "Make admin" }))) return;
    try { await updateProfile(tr.dataset.id, patch); Object.assign(people.find(p => p.id === tr.dataset.id), patch); toast("Saved"); render(); } catch (e) { toast("Not saved: " + e.message); }
  });
  $$("[data-delp]").forEach(b => b.onclick = async () => {
    const id = b.closest("tr").dataset.id, p = people.find(x => x.id === id);
    if (p.role === "admin" && people.filter(x => x.role === "admin").length <= 1) return toast("This is the last admin — make someone else admin first");
    const n = tasks.filter(t => t.slot === p.slot).length;
    const ok = await ask({ title: `Delete ${p.full_name || p.email}?`, danger: true, ok: "Delete member",
      text: `This removes their login, email, phone and uploaded files. ${p.slot ? `The ${n} tasks of slot ${p.slot} stay as they are, so you can link someone new to ${p.slot}.` : ""} This can't be undone.` });
    if (!ok) return;
    b.disabled = true;
    try { await deleteMember(id); people = people.filter(x => x.id !== id); toast(`${p.full_name || p.email} deleted — slot tasks kept`); render(); }
    catch (e) { toast("Delete failed: " + e.message); b.disabled = false; }
  });
  const showNew = () => $$("[data-newslot]").forEach(x => x.hidden = $("#iS").value !== "+");
  $("#iS").onchange = showNew; showNew();
  // Access "Admin" doesn't need a slot, so don't make a new one unless it is chosen on purpose
  $("#iR").onchange = e => { if (e.target.value === "admin" && $("#iS").value === "+") { $("#iS").value = ""; showNew(); } };
  $$("[data-delslot]").forEach(b => b.onclick = async e => {
    e.preventDefault(); const slot = b.dataset.delslot, n = tasks.filter(t => t.slot === slot).length;
    if (n) return toast(`${slot} still has ${n} task(s) — reassign or delete them in the Tasks tab first`);
    if (!(await ask({ title: `Remove slot ${slot}?`, text: "It disappears from the dashboard and the public team page.", ok: "Remove slot", danger: true }))) return;
    try { await deleteSlot(slot); if (f.slot === slot) f.slot = ""; await reloadSlots(); toast(`Slot ${slot} removed`); render(); } catch (err) { toast("Not removed: " + err.message); }
  });
  $("#iGo").onclick = async () => {
    const body = { full_name: $("#iN").value.trim(), email: $("#iE").value.trim(), phone: $("#iP").value.trim(), slot: $("#iS").value || null, role: $("#iR").value, password: $("#iW").value };
    const fresh = body.slot === "+", newRole = $("#iRole").value.trim(), newSub = $("#iSub").value;
    if (!body.full_name || !body.email) return toast("Name and email are required");
    if (fresh && !newRole) return toast("Write their role in the team");
    if (body.password && body.password.length < 8) return toast("Password must be at least 8 characters");
    if (body.slot && people.some(p => p.slot === body.slot)) return toast(`Slot ${body.slot} is already linked — unlink it first`);
    if (people.some(p => (p.email || "").toLowerCase() === body.email.toLowerCase())) return toast(`${body.email} already has an account — change their Access in the table above`);
    if (body.role === "admin" && !(await ask({ title: `Make ${body.full_name} an admin?`, text: "Admins have full control: tasks, settings, alerts, GitHub, Google Drive, and adding or deleting people (including you).", ok: "Yes, add admin" }))) return;
    $("#iGo").disabled = true;
    let made = null;
    try { if (fresh) body.slot = made = await addSlot(newRole, newSub); await inviteMember(body); made = null; toast(isDemo ? "Demo: person added" : body.password ? `Account created — ${body.email} can log in now` : `Invite sent to ${body.email}`); people = await listProfiles(); await reloadSlots(); render(); }
    catch (e) { toast("Not added: " + e.message); if (made) await deleteSlot(made).catch(() => {}); }
    if ($("#iGo")) $("#iGo").disabled = false;
  };
  $("#slotSave").onclick = async () => { try { for (const i of $$("[data-slotname]")) await updateSlot(i.dataset.slotname, { default_name: i.value.trim() }); await reloadSlots(); toast("Slot names saved"); } catch (e) { toast(e.message); } };
}

/* ───────────── GOOGLE DRIVE ───────────── */
async function driveTab() {
  const P = $("#panel");
  P.innerHTML = `<div class="empty">Checking Google Drive…</div>`;
  let st;
  try { st = await driveCopy({ mode: "status" }); } catch (e) { st = { error: e.message }; }
  if (tab !== "drive") return;
  if (st.demo) { P.innerHTML = `<div class="empty">Demo mode — the Google Drive copy works once the site is connected to Supabase.</div>`; return; }
  if (st.error || !st.configured) {
    P.innerHTML = `<div class="card"><h3>Google Drive copy is not switched on yet</h3>
      <p class="muted">${st.error ? `The server said: <span class="b-bad">${esc(st.error)}</span><br>If it says the function wasn't found, the <span class="mono">drive-sync</span> function isn't deployed yet.` : "The drive-sync function is running but has no Google keys yet."}</p>
      <p>Once it's set up, every photo or file a member uploads is also saved in Google Drive (folder <b>VIYAN-1 Portal</b>, sorted by week and member), together with Google Sheets of all tasks, task history, team and uploads. The folder is shared with the people listed in <span class="mono">DRIVE_SHARE_WITH</span>.</p>
      <p class="muted" style="margin-bottom:0">Setup steps: README → <b>Google Drive</b> (about 15 minutes, once).</p></div>`;
    return;
  }
  const pct = st.total_files ? Math.round(st.copied_files / st.total_files * 100) : 100;
  P.innerHTML = `<div class="card"><h3>Google Drive copy <span class="tag" style="color:var(--ok);border-color:var(--ok)">ON</span></h3>
    <p class="muted" style="margin:0 0 14px">New uploads are copied the moment they're attached. Use <i>Sync now</i> to copy anything older and refresh the Data sheets${st.last_sync ? ` (last full sync ${fmtWhen(st.last_sync)})` : ""}.</p>
    <div class="tiles" style="margin:0 0 14px"><div class="tile ${pct === 100 ? "ok" : "warn"}"><b>${st.copied_files}/${st.total_files}</b><span>uploads in Drive</span></div><div class="tile"><b style="font-size:16px">${esc(st.shared_with || "nobody")}</b><span>shared with (editor)</span></div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn pri" href="${esc(st.folder_url)}" target="_blank" rel="noopener">Open Drive folder ↗</a><button class="btn" id="dSync">Sync now</button></div>
    <p class="muted" id="dMsg" style="font-size:14px;margin:12px 0 0"></p></div>
    <div class="card"><h3>What's in the folder</h3><p class="muted" style="margin:0;font-size:14px"><b>Uploads / Week NN / Slot – Name /</b> — every proof file, named with the date and task. The file's description in Drive holds the task, member, status, note and due date.<br>
    <b>Data /</b> — Google Sheets: <i>Tasks</i> (all tasks with status, notes and links to their files), <i>Task history</i> (every status change), <i>Team</i>, <i>Uploads</i>.</p></div>`;
  $("#dSync").onclick = async e => {
    const b = e.target; b.disabled = true; let total = 0, r;
    try {
      do { $("#dMsg").textContent = `Copying… ${total} file(s) so far`; r = await driveCopy({ mode: "sync" }); total += r.copied || 0; } while (r.remaining > 0 && r.copied > 0 && tab === "drive");
      $("#dMsg").innerHTML = `Done — ${total} file(s) copied${r.sheets_updated ? ", Data sheets refreshed" : ""}.${r.failed ? ` <span class="b-bad">${r.failed} file(s) failed: ${esc((r.errors || []).join(" · "))}</span>` : ""}`;
      toast("Google Drive is up to date");
    } catch (err) { $("#dMsg").innerHTML = `<span class="b-bad">Sync failed: ${esc(err.message)}</span>`; }
    b.disabled = false;
  };
}

/* ───────────── ALERTS & SETTINGS ───────────── */
function alertsTab() {
  const s = settings;
  $("#panel").innerHTML = `<div class="card"><h3>Automatic alerts</h3>
    <p class="muted" style="margin:0 0 12px">Every day at <b>${String(s.alert_hour).padStart(2, "0")}:00 IST</b> the server checks the bottleneck rules. Each member with overdue or blocked work gets ${s.email_enabled ? "an email" : ""}${s.email_enabled && s.whatsapp_enabled ? " and " : ""}${s.whatsapp_enabled ? "a WhatsApp message" : ""}${!s.email_enabled && !s.whatsapp_enabled ? "<b>nothing (both channels are off)</b>" : ""}, and admins get a summary email.${isDemo ? " <b>(Demo mode: nothing is really sent.)</b>" : ""}</p>
    <button class="btn pri" id="runNow">Run the check now</button></div>
    ${isAdmin ? `<div class="card"><h3>Settings <span class="tag">ADMIN ONLY</span></h3>
      <div class="grid2">
        <label class="field">Overdue alert after (days late)<input type="number" min="0" id="sOd" value="${s.overdue_days}"></label>
        <label class="field">Blocked alert after (days)<input type="number" min="0" id="sBl" value="${s.blocked_days}"></label>
        <label class="field">No-update alert after (days)<input type="number" min="1" id="sIn" value="${s.inactive_days}"></label>
        <label class="field">Max open tasks due within a week<input type="number" min="1" id="sMx" value="${s.max_open}"></label>
        <label class="field">Daily alert time (hour, IST)<input type="number" min="0" max="23" id="sHr" value="${s.alert_hour}"></label>
        <label class="field">Week 1 starts (Monday)<input type="date" id="sSt" value="${s.start_date}"></label>
        <label class="field">Email alerts<select id="sEm"><option value="1"${s.email_enabled ? " selected" : ""}>On</option><option value="0"${s.email_enabled ? "" : " selected"}>Off</option></select></label>
        <label class="field">Automatic WhatsApp<select id="sWa"><option value="1"${s.whatsapp_enabled ? " selected" : ""}>On (needs WhatsApp Cloud API keys)</option><option value="0"${s.whatsapp_enabled ? "" : " selected"}>Off (use the WhatsApp buttons)</option></select></label>
      </div>
      <label class="field" style="margin-top:12px">Email subject<input id="sSu" value="${esc(s.email_subject)}"></label>
      <label class="field" style="margin-top:12px">Email message — placeholders {name} {count} {list}<textarea id="sEt" rows="7">${esc(s.email_template)}</textarea></label>
      <label class="field" style="margin-top:12px">WhatsApp message (used by the WhatsApp buttons)<textarea id="sWt">${esc(s.wa_template)}</textarea></label>
      <p class="muted" style="font-size:13px">Changing the alert hour here updates the message text; the server schedule itself is set once in Supabase (see README).</p>
      <button class="btn pri" id="sSave">Save settings</button></div>` : ""}
    <div class="card"><h3>Alert history</h3><div class="tbl-wrap" style="margin-top:10px"><table class="tbl"><thead><tr><th>When</th><th>Member</th><th>Channel</th><th>Result</th><th>Detail</th></tr></thead><tbody>
    ${alerts.map(a => `<tr><td style="font-size:13px">${fmtWhen(a.created_at)}</td><td>${esc(a.slot ? nameOf(a.slot) : "Admins")}</td><td>${esc(a.channel)}</td><td class="${a.status === "sent" ? "b-ok" : a.status === "failed" ? "b-bad" : ""}">${esc(a.status)}</td><td style="font-size:13px">${esc(a.detail || "")}</td></tr>`).join("") || `<tr><td colspan="5" class="muted">No alerts yet.</td></tr>`}
    </tbody></table></div></div>`;
  $("#runNow").onclick = async e => { e.target.disabled = true; try { const r = await sendAlert({ mode: "daily" }); toast(r?.demo ? "Demo: check run, nothing sent" : `Check done — ${r?.sent ?? 0} message(s) sent`); alerts = await alertLog(60); render(); } catch (err) { toast("Failed: " + err.message); } e.target.disabled = false; };
  if (!isAdmin) return;
  $("#sSave").onclick = async () => {
    const patch = { overdue_days: +$("#sOd").value, blocked_days: +$("#sBl").value, inactive_days: +$("#sIn").value, max_open: +$("#sMx").value, alert_hour: +$("#sHr").value,
      start_date: $("#sSt").value, email_enabled: $("#sEm").value === "1", whatsapp_enabled: $("#sWa").value === "1",
      email_subject: $("#sSu").value, email_template: $("#sEt").value, wa_template: $("#sWt").value };
    const delta = daysBetween(settings.start_date, patch.start_date);
    if (delta && !(await ask({ title: "Move the whole plan?", text: `Week 1 moves by ${delta} day(s). Every task's due date will move by the same amount.`, ok: "Move plan" }))) return;
    try { await saveSettings(patch); if (delta) { await shiftPlan(delta); tasks = await listTasks(); } Object.assign(settings, patch); flags = bottlenecks(tasks, settings, activity, people); toast("Settings saved"); render(); } catch (e) { toast("Not saved: " + e.message); }
  };
}

load().catch(e => { $("#panel").innerHTML = `<div class="empty">Could not load data: ${esc(e.message)}</div>`; });
