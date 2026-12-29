import { getSession, signOut, listTasks, listSlots, getSettings, updateProfile, todayISO, listHub } from "./api.js";
import { WEEKS, DAY_NAMES, addDays, applySlots } from "./roadmap.js";
import { $, $$, esc, fmtDate, isLate, isOpen, slotInfo, starfield, nav, demoBanner, toast, daysBetween, statusLabel, copyText, download, noticeHTML, sortNotices } from "./ui.js";
import { taskHTML, wireTasks } from "./tasks.js";

starfield(); demoBanner();
const session = await getSession();
if (!session) { location.replace("login.html"); throw new Error("Not signed in"); }
const me = session.profile;
const staff = ["admin", "coordinator"].includes(me.role);
nav(`${staff ? `<a class="btn sm" href="admin.html">Team dashboard</a>` : ""}<a class="btn sm" href="hub.html">Team hub</a><a class="btn sm" href="github.html">GitHub</a><a href="index.html" class="hide-sm">Homepage</a><button class="btn sm ghost" id="out">Log out</button>`);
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
  let tab = "today", viewWeek = curWeek, query = "", notices = [];
  const s = slotInfo(me.slot);
  $("#hello").textContent = `Hi ${me.full_name || "there"}`;
  $("#roleLine").textContent = `${s.slot} · ${s.role}`;
  $("#dateLine").textContent = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const matches = (t, q) => q.toLowerCase().split(/\s+/).filter(Boolean).every(w => `${t.title} ${t.description || ""} ${t.note || ""} ${statusLabel(t.status)} week ${t.week_no}`.toLowerCase().includes(w));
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
  // End-of-day update, ready to paste in the team chat
  function dayUpdate() {
    const on = tasks.filter(t => t.due_date === today || (t.status_changed_at || "").slice(0, 10) === today);
    const pick = (...st) => on.filter(t => st.includes(t.status));
    const block = (h, a) => a.length ? `\n${h}\n${a.map(t => `- ${t.title}${t.note ? ` (${t.note})` : ""}`).join("\n")}` : "";
    const next = tasks.filter(t => isOpen(t) && t.due_date > today)[0], late = tasks.filter(t => isLate(t)).length;
    return `VIYAN-1 update, ${fmtDate(today, { weekday: "short", day: "numeric", month: "short" })}\n${me.full_name || s.name} (${s.slot})`
      + block("Done:", pick("done", "review")) + block("In progress:", pick("in_progress")) + block("Not started:", pick("todo")) + block("Blocked:", tasks.filter(t => t.status === "blocked"))
      + (next ? `\nNext: ${next.title}` : "") + (late ? `\nOverdue: ${late}` : "");
  }
  // Calendar file with every open task as an all-day entry
  function calendar() {
    const e = x => String(x || "").replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n"), d = x => x.replace(/-/g, "");
    const fold = l => { const out = []; let cur = "", n = 0; for (const ch of l) { const b = new TextEncoder().encode(ch).length; if (n + b > 73) { out.push(cur); cur = " "; n = 1; } cur += ch; n += b; } out.push(cur); return out.join("\r\n"); };
    const open = tasks.filter(t => isOpen(t) && t.due_date >= today), stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
    const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//VIYAN-1//Portal//EN", "X-WR-CALNAME:VIYAN-1 tasks"];
    open.forEach(t => L.push("BEGIN:VEVENT", `UID:viyan-${t.id}@viyan-1`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d(t.due_date)}`, `DTEND;VALUE=DATE:${d(addDays(t.due_date, 1))}`, `SUMMARY:${e((t.kind === "weekly" ? "[Weekly] " : "") + t.title)}`, `DESCRIPTION:${e(t.description)}`, "TRANSP:TRANSPARENT", "END:VEVENT"));
    L.push("END:VCALENDAR"); download("VIYAN-1 my tasks.ics", L.map(fold).join("\r\n") + "\r\n", "text/calendar"); toast(`${open.length} open tasks saved. Open the file to add them to your calendar.`);
  }
  const list = arr => arr.length ? `<div class="tasks">${arr.map(t => taskHTML(t)).join("")}</div>` : "";

  function render() {
    tiles();
    $$("#tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.t === tab));
    const P = $("#panel");
    if (tab === "today") {
      const t0 = tasks.filter(t => t.due_date === today);
      const wkDeliv = tasks.find(t => t.week_no === curWeek && t.kind === "weekly");
      const top = sortNotices(notices).slice(0, 2);
      P.innerHTML = (top.length ? `<div class="card" style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;gap:10px"><h3>Notices</h3><a href="hub.html#notices">All notices</a></div>${top.map(noticeHTML).join("")}</div>` : "")
        + `<div class="toolbar"><button class="btn sm" id="copyUpd">Copy my daily update</button><button class="btn sm" id="ics">Add my tasks to calendar</button></div>`
        + (daysBetween(start, today) < 0 ? `<div class="empty" style="margin-bottom:14px">The 16-week plan starts on <b>${fmtDate(start, { weekday: "long", day: "numeric", month: "long" })}</b>. Your first tasks are under <i>This week</i> and <i>All weeks</i>.</div>` : "")
        + (t0.length ? `<div class="daygroup"><h3>Today · ${fmtDate(today, { weekday: "long", day: "numeric", month: "short" })}</h3>${list(t0.filter(t => t.kind === "daily"))}</div>` : `<div class="empty">Nothing is due today. 🎉</div>`)
        + (wkDeliv && wkDeliv.due_date !== today ? `<div class="daygroup"><h3>This week's deliverable</h3>${list([wkDeliv])}</div>` : (t0.find(t => t.kind === "weekly") ? `<div class="daygroup"><h3>This week's deliverable — due today</h3>${list(t0.filter(t => t.kind === "weekly"))}</div>` : ""));
    }
    if (tab === "today") { $("#copyUpd").onclick = () => copyText(dayUpdate(), "Update copied. Paste it in the team chat."); $("#ics").onclick = calendar; }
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
      P.innerHTML = `<label class="field" style="max-width:420px;margin-bottom:14px">Search my tasks<input type="search" id="q" value="${esc(query)}" placeholder="e.g. parachute, blocked, CDR"></label><div id="allList"></div>`;
      const weeks = () => { const hits = tasks.filter(t => matches(t, query)); return query.trim() ? (hits.length ? `<p class="muted">${hits.length} task(s) found</p>${list(hits)}` : `<div class="empty">No tasks match “${esc(query)}”.</div>`) : WEEKS.map((w, i) => {
        const wk = tasks.filter(t => t.week_no === i + 1); if (!wk.length) return "";
        const d = wk.filter(t => t.status === "done").length;
        return `<details class="card" ${i + 1 === curWeek ? "open" : ""}><summary style="cursor:pointer;display:flex;gap:12px;align-items:center;justify-content:space-between"><span><b>Week ${i + 1}</b> · ${esc(w[0])}</span><span class="mono muted">${d}/${wk.length}</span></summary><div style="margin-top:12px">${list(wk)}</div></details>`;
      }).join(""); };
      $("#allList").innerHTML = weeks(); $("#q").oninput = e => { query = e.target.value; $("#allList").innerHTML = weeks(); };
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
  listHub("notice").then(n => { notices = n; if (n.length && tab === "today") render(); }).catch(() => {}); // the hub is optional
}
