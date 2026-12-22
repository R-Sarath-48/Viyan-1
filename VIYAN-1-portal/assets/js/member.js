import { getSession, signOut, listTasks, listSlots, getSettings, updateProfile, todayISO } from "./api.js";
import { WEEKS, DAY_NAMES, addDays, applySlots } from "./roadmap.js";
import { $, $$, esc, fmtDate, isLate, isOpen, slotInfo, starfield, nav, demoBanner, toast, daysBetween } from "./ui.js";
import { taskHTML, wireTasks } from "./tasks.js";

starfield(); demoBanner();
const session = await getSession();
if (!session) { location.replace("login.html"); throw new Error("Not signed in"); }
const me = session.profile;
const staff = ["admin", "coordinator"].includes(me.role);
nav(`${staff ? `<a class="btn sm" href="admin.html">Team dashboard</a>` : ""}<a class="btn sm" href="github.html">GitHub</a><a href="index.html" class="hide-sm">Homepage</a><button class="btn sm ghost" id="out">Log out</button>`);
$("#out").onclick = async () => { await signOut(); location.href = "login.html"; };

if (!me.slot) {
  $("#hello").textContent = "No team slot linked yet";
  $("#panel").innerHTML = `<div class="empty">Your account is active, but the team lead hasn't linked it to a team role yet.<br>Ask them to assign you a slot on the admin page${staff ? " — or open the Team tab yourself" : ""}.</div>`;
  $("#tiles").remove(); $("#tabs").remove();
} else {
  const settings = await getSettings();
  applySlots(await listSlots().catch(() => []));
  const start = settings.start_date;
  let tasks = await listTasks({ slot: me.slot });
  const today = todayISO();
  const curWeek = Math.min(16, Math.max(1, Math.floor(daysBetween(start, today) / 7) + 1));
  let tab = "today", viewWeek = curWeek;
  const s = slotInfo(me.slot);
  $("#hello").textContent = `Hi ${me.full_name || "there"}`;
  $("#roleLine").textContent = `${s.slot} · ${s.role}`;
  $("#dateLine").textContent = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  function tiles() {
    const t0 = tasks.filter(t => t.due_date === today), wk = tasks.filter(t => t.week_no === curWeek);
    const od = tasks.filter(t => isLate(t)), done = tasks.filter(t => t.status === "done").length;
    const rev = tasks.filter(t => t.status === "review").length;
    $("#tiles").innerHTML = [
      ["", `${t0.filter(isOpen).length}`, "open tasks due today"],
      ["ok", `${wk.filter(t => t.status === "done").length}/${wk.length}`, `done in week ${curWeek}`],
      [od.length ? "bad" : "ok", od.length, "overdue"],
      ["rev", rev, "waiting for review"],
      ["", `${tasks.length ? Math.round(done / tasks.length * 100) : 0}%`, "of my 16-week plan done"],
    ].map(([c, v, l]) => `<div class="tile ${c}"><b>${v}</b><span>${l}</span></div>`).join("");
    $("#tabs [data-t=overdue]").innerHTML = `Overdue${od.length ? `<span class="ct" style="color:var(--bad)">${od.length}</span>` : ""}`;
  }
  const list = arr => arr.length ? `<div class="tasks">${arr.map(t => taskHTML(t)).join("")}</div>` : "";

  function render() {
    tiles();
    $$("#tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.t === tab));
    const P = $("#panel");
    if (tab === "today") {
      const t0 = tasks.filter(t => t.due_date === today);
      const wkDeliv = tasks.find(t => t.week_no === curWeek && t.kind === "weekly");
      P.innerHTML = (daysBetween(start, today) < 0 ? `<div class="empty" style="margin-bottom:14px">The 16-week plan starts on <b>${fmtDate(start, { weekday: "long", day: "numeric", month: "long" })}</b>. Your first tasks are under <i>This week</i> and <i>All weeks</i>.</div>` : "")
        + (t0.length ? `<div class="daygroup"><h3>Today · ${fmtDate(today, { weekday: "long", day: "numeric", month: "short" })}</h3>${list(t0.filter(t => t.kind === "daily"))}</div>` : `<div class="empty">Nothing is due today. 🎉</div>`)
        + (wkDeliv && wkDeliv.due_date !== today ? `<div class="daygroup"><h3>This week's deliverable</h3>${list([wkDeliv])}</div>` : (t0.find(t => t.kind === "weekly") ? `<div class="daygroup"><h3>This week's deliverable — due today</h3>${list(t0.filter(t => t.kind === "weekly"))}</div>` : ""));
    }
    if (tab === "week") {
      const wk = tasks.filter(t => t.week_no === viewWeek), meta = WEEKS[viewWeek - 1];
      const wStart = addDays(start, (viewWeek - 1) * 7);
      P.innerHTML = `<div class="toolbar"><div class="weeknav"><button class="btn sm" id="prev" ${viewWeek <= 1 ? "disabled" : ""}>←</button><b>Week ${viewWeek}</b><button class="btn sm" id="next" ${viewWeek >= 16 ? "disabled" : ""}>→</button></div>
        <span class="muted">${fmtDate(wStart)} – ${fmtDate(addDays(wStart, 5))}${meta ? ` · ${esc(meta[0])}` : ""}</span></div>
        ${meta ? `<div class="card" style="margin-bottom:14px"><span class="eyebrow">Team goal this week</span><p style="margin:6px 0 0">${esc(meta[2])}</p></div>` : ""}
        <div class="daygroup"><h3>Weekly deliverable</h3>${list(wk.filter(t => t.kind === "weekly")) || `<div class="empty">No deliverable set.</div>`}</div>
        ${DAY_NAMES.map((d, i) => { const day = addDays(wStart, i), ts = wk.filter(t => t.kind === "daily" && t.due_date === day); return ts.length ? `<div class="daygroup"><h3>${d} · ${fmtDate(day)}${day === today ? " · today" : ""}</h3>${list(ts)}</div>` : ""; }).join("")}
        ${list(wk.filter(t => t.kind === "daily" && (t.due_date < wStart || t.due_date > addDays(wStart, 5))))}`;
      $("#prev").onclick = () => { viewWeek--; render(); }; $("#next").onclick = () => { viewWeek++; render(); };
    }
    if (tab === "overdue") {
      const od = tasks.filter(t => isLate(t));
      P.innerHTML = od.length ? `<p class="muted">Finish these or mark them <b>Blocked</b> with a reason, so the team lead knows what's stopping you.</p>${list(od)}` : `<div class="empty">Nothing overdue — great work.</div>`;
    }
    if (tab === "all") {
      P.innerHTML = WEEKS.map((w, i) => {
        const wk = tasks.filter(t => t.week_no === i + 1); if (!wk.length) return "";
        const d = wk.filter(t => t.status === "done").length;
        return `<details class="card" ${i + 1 === curWeek ? "open" : ""}><summary style="cursor:pointer;display:flex;gap:12px;align-items:center;justify-content:space-between"><span><b>Week ${i + 1}</b> · ${esc(w[0])}</span><span class="mono muted">${d}/${wk.length}</span></summary><div style="margin-top:12px">${list(wk)}</div></details>`;
      }).join("");
    }
    if (tab === "profile") {
      P.innerHTML = `<div class="card" style="max-width:560px"><h3>My profile</h3><p class="muted" style="margin-top:0">Your WhatsApp number is used only for task reminders from the team lead.</p>
        <div class="grid2"><label class="field">Name<input id="pfName" value="${esc(me.full_name || "")}"></label><label class="field">WhatsApp number<input id="pfPhone" inputmode="tel" value="${esc(me.phone || "")}" placeholder="+91 98765 43210"></label></div>
        <label class="field" style="margin-top:12px">Photo URL for the public team page (optional)<input id="pfPhoto" value="${esc(me.photo_url || "")}" placeholder="https://…"></label>
        <p class="muted" style="font-size:13px">Email: ${esc(me.email || session.user.email || "")} · Role: ${esc(s.role)}</p>
        <button class="btn pri" id="pfSave">Save profile</button></div>`;
      $("#pfSave").onclick = async () => {
        const patch = { full_name: $("#pfName").value.trim(), phone: $("#pfPhone").value.trim(), photo_url: $("#pfPhoto").value.trim() };
        try { await updateProfile(me.id, patch); Object.assign(me, patch); toast("Profile saved"); $("#hello").textContent = `Hi ${me.full_name}`; } catch (e) { toast("Not saved: " + e.message); }
      };
    }
  }
  $("#tabs").onclick = e => { const b = e.target.closest("button"); if (b) { tab = b.dataset.t; render(); } };
  wireTasks($("#panel"), { getTask: id => tasks.find(t => t.id === id), me, onChange: render, staff: false });
  render();
}
