import { isDemo, todayISO, STATUSES } from "./api.js";
import { SLOTS } from "./roadmap.js";

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const fmtDate = (iso, o = { day: "numeric", month: "short" }) => iso ? new Date(iso.length === 10 ? iso + "T00:00:00" : iso).toLocaleDateString("en-IN", o) : "";
export const fmtWhen = iso => iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
export const daysBetween = (a, b) => Math.round((new Date(b + "T00:00:00Z") - new Date(a + "T00:00:00Z")) / 864e5);
export const statusLabel = s => (STATUSES.find(x => x[0] === s) || [s, s])[1];
export const slotInfo = slot => SLOTS.find(s => s.slot === slot) || { slot, name: slot, role: "", subsystem: "", color: "#888" };
export const isOpen = t => t.status !== "done";
export const isLate = (t, today = todayISO()) => isOpen(t) && t.status !== "review" && t.due_date < today;
export function weekOf(dateISO, start) { return Math.floor(daysBetween(start, dateISO) / 7) + 1; }

export function toast(msg, ms = 3800) {
  document.querySelectorAll(".toast").forEach(x => x.remove());
  const e = document.createElement("div"); e.className = "toast"; e.setAttribute("role", "status"); e.textContent = msg;
  document.body.appendChild(e); setTimeout(() => e.remove(), ms);
}

export function demoBanner() {
  if (!isDemo) return;
  const b = document.createElement("div"); b.className = "demo-banner";
  b.innerHTML = `<b>Demo mode</b> — sample data saved only in this browser. Add your Supabase keys in <code>assets/js/config.js</code> to go live.`;
  document.body.prepend(b);
}

export function starfield() {
  const c = document.createElement("canvas"); c.id = "stars"; document.body.prepend(c);
  const x = c.getContext("2d"); let W, H, stars = [], idle = false;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function size() {
    W = c.width = innerWidth * devicePixelRatio; H = c.height = innerHeight * devicePixelRatio;
    const n = Math.min(320, Math.floor(innerWidth * innerHeight / 5200));
    stars = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.3 * devicePixelRatio + .2, p: Math.random() * 6.28, s: Math.random() * .02 + .004 }));
  }
  function draw() {
    x.clearRect(0, 0, W, H);
    const g = x.createRadialGradient(W * .8, H * .1, 0, W * .8, H * .1, W * .7); g.addColorStop(0, "rgba(88,80,236,.16)"); g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const g2 = x.createRadialGradient(W * .1, H * .9, 0, W * .1, H * .9, W * .6); g2.addColorStop(0, "rgba(20,184,166,.08)"); g2.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g2; x.fillRect(0, 0, W, H);
    for (const s of stars) { s.p += s.s; x.globalAlpha = .35 + .65 * Math.abs(Math.sin(s.p)); x.fillStyle = "#fff"; x.beginPath(); x.arc(s.x, s.y, s.r, 0, 6.28); x.fill(); }
    x.globalAlpha = 1; if (!reduce && !document.documentElement.classList.contains("no-fx")) requestAnimationFrame(draw); else idle = true;
  }
  size(); addEventListener("resize", () => { size(); if (idle) draw(); }); draw();
  addEventListener("viyan:motion", () => { if (idle) { idle = false; draw(); } });
}

export function nav(right = "") {
  const n = $("#nav");
  n.innerHTML = `<div class="wrap"><a class="brand" href="index.html"><img src="assets/img/emblem-white.png" alt=""><span><b>VIYAN-1</b><small>CANSAT · CAN-7USAT 2027</small></span></a><div class="links">${right}</div></div>`;
  return n;
}

// Bottleneck detection (same rules as the nightly alert job)
export function bottlenecks(tasks, settings, activity, people) {
  const today = todayISO(), out = [];
  const nameOf = slot => (people.find(p => p.slot === slot)?.full_name) || slotInfo(slot).name;
  const bySlot = {};
  tasks.forEach(t => (bySlot[t.slot] ||= []).push(t));
  for (const s of SLOTS) {
    const list = bySlot[s.slot] || [];
    const od = list.filter(t => isLate(t, today) && daysBetween(t.due_date, today) >= settings.overdue_days);
    if (od.length) out.push({ type: "overdue", slot: s.slot, name: nameOf(s.slot), count: od.length, text: `${od.length} task(s) overdue by ${settings.overdue_days}+ day(s)`, tasks: od });
    const bl = list.filter(t => t.status === "blocked" && t.status_changed_at && daysBetween(t.status_changed_at.slice(0, 10), today) >= settings.blocked_days);
    if (bl.length) out.push({ type: "blocked", slot: s.slot, name: nameOf(s.slot), count: bl.length, text: `${bl.length} task(s) blocked for ${settings.blocked_days}+ day(s)`, tasks: bl });
    const last = activity[s.slot];
    const started = list.some(t => t.due_date <= today);
    if (started && (!last || daysBetween(last.slice(0, 10), today) >= settings.inactive_days))
      out.push({ type: "inactive", slot: s.slot, name: nameOf(s.slot), count: 1, text: last ? `No task update for ${daysBetween(last.slice(0, 10), today)} day(s)` : "No task updates yet", tasks: [] });
    const open = list.filter(t => isOpen(t) && t.due_date >= today && t.due_date <= addDaysLocal(today, 6));
    if (open.length > settings.max_open) out.push({ type: "load", slot: s.slot, name: nameOf(s.slot), count: open.length, text: `${open.length} open tasks due in the next 7 days (limit ${settings.max_open})`, tasks: open });
  }
  return out;
}
function addDaysLocal(iso, n) { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

export function fillTemplate(tpl, name, tasks) {
  const list = tasks.slice(0, 8).map(t => `- ${t.title} (due ${fmtDate(t.due_date)})`).join("\n") + (tasks.length > 8 ? `\n- and ${tasks.length - 8} more` : "") || "- nothing pending";
  return String(tpl).replace(/\{name\}/g, name).replace(/\{count\}/g, tasks.length).replace(/\{list\}/g, list);
}
export const waNumber = p => { let d = String(p || "").replace(/\D/g, ""); if (d.length === 10) d = "91" + d; return d; };

// In-page dialogs (browser prompt/confirm are blocked in some embeds)
export function ask({ title, text = "", input = false, value = "", ok = "OK", danger = false }) {
  return new Promise(res => {
    const m = document.createElement("div"); m.className = "modal";
    m.innerHTML = `<form class="box" role="dialog" aria-modal="true"><h2>${esc(title)}</h2>${text ? `<p class="muted" style="margin:0">${esc(text)}</p>` : ""}${input ? `<textarea class="inp" rows="3" style="min-height:90px">${esc(value)}</textarea>` : ""}<div style="display:flex;gap:8px"><button class="btn ${danger ? "danger" : "pri"}" type="submit">${esc(ok)}</button><button class="btn" type="button" data-x>Cancel</button></div></form>`;
    document.body.appendChild(m);
    const f = m.querySelector("form"), ta = m.querySelector("textarea");
    const done = v => { m.remove(); res(v); };
    (ta || f.querySelector("button")).focus();
    f.onsubmit = e => { e.preventDefault(); done(input ? ta.value : true); };
    m.querySelector("[data-x]").onclick = () => done(input ? null : false);
    m.onclick = e => { if (e.target === m) done(input ? null : false); };
    m.onkeydown = e => { if (e.key === "Escape") { e.stopPropagation(); done(input ? null : false); } };
  });
}

export async function copyText(text, ok = "Copied") {
  try { await navigator.clipboard.writeText(text); toast(ok); }
  catch { await ask({ title: "Copy this text", input: true, value: text, ok: "Done" }); }
}
export function download(name, text, type = "text/plain") {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const noticeHTML = h => `<div class="notice${h.data.pinned ? " pinned" : ""}"><b>${h.data.pinned ? "📌 " : ""}${esc(h.data.title)}</b>${h.data.text ? `<p>${esc(h.data.text)}</p>` : ""}<small class="dim">${esc(h.updated_name)} · ${fmtWhen(h.updated_at)}</small></div>`;
export const sortNotices = l => l.slice().sort((a, b) => (b.data.pinned ? 1 : 0) - (a.data.pinned ? 1 : 0) || b.created_at.localeCompare(a.created_at));
