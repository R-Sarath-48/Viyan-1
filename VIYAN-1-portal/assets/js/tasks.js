// Shared task card rendering + event wiring (member and admin pages)
import { STATUSES, updateTask, uploadProof, proofLink, todayISO } from "./api.js";
import { esc, fmtDate, isLate, slotInfo, toast, daysBetween, ask } from "./ui.js";

// Descriptions written as "1. step / 2. step / End-of-day result: …" become a tick list.
// Ticks are a personal aid, remembered only in this browser. The task status is what the team lead sees.
const tickKey = id => `viyan-steps-${id}`;
function ticks(id) { try { return JSON.parse(localStorage.getItem(tickKey(id)) || "[]"); } catch { return []; } }
function setTick(id, i, on) { const s = new Set(ticks(id)); on ? s.add(i) : s.delete(i); try { localStorage.setItem(tickKey(id), JSON.stringify([...s])); } catch {} }
function descHTML(t) {
  const lines = String(t.description || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return "";
  const on = ticks(t.id); let n = 0;
  return `<div class="desc">${lines.map(l => {
    const step = l.match(/^\d+\.\s+(.*)/), res = l.match(/^(End-of-day result|Approve only if):\s*(.*)/i);
    if (step) { const i = n++; return `<label class="step"><input type="checkbox" data-step="${i}"${on.includes(i) ? " checked" : ""}><span>${esc(step[1])}</span></label>`; }
    return res ? `<div class="result"><b>${esc(res[1])}:</b> ${esc(res[2])}</div>` : `<div>${esc(l)}</div>`;
  }).join("")}</div>`;
}

export function taskHTML(t, { staff = false, showOwner = false, people = [] } = {}) {
  const late = isLate(t), today = todayISO();
  const opts = STATUSES.filter(([v]) => staff || t.kind !== "weekly" || v !== "done" || t.status === "done");
  const owner = showOwner ? (people.find(p => p.slot === t.slot)?.full_name || slotInfo(t.slot).name) : "";
  const due = t.due_date === today ? "Due today" : late ? `${daysBetween(t.due_date, today)}d overdue` : `Due ${fmtDate(t.due_date, { weekday: "short", day: "numeric", month: "short" })}`;
  return `<article class="task s-${t.status}${late ? " late" : ""}" data-id="${t.id}">
  <div>
    <h4>${esc(t.title)}</h4>
    <div class="meta">
      ${t.kind === "weekly" ? `<span class="pill weekly">WEEKLY DELIVERABLE</span>` : `<span class="pill">DAILY</span>`}
      ${late ? `<span class="pill late">${esc(due)}</span>` : `<span>${esc(due)}</span>`}
      <span>· W${t.week_no}</span><span>· ${esc(t.subsystem || "")}</span>
      ${t.priority && t.priority !== "medium" ? `<span class="pill ${t.priority}">${t.priority.toUpperCase()}</span>` : ""}
      ${owner ? `<span>· <b style="color:var(--ink)">${esc(owner)}</b></span>` : ""}
      ${(t.proof_urls || []).length ? `<span>· 📎 ${(t.proof_urls || []).length}</span>` : ""}
    </div>
    ${descHTML(t)}
    ${t.note ? `<div class="note">${t.status === "blocked" ? "<b style='color:var(--bad)'>Blocker:</b> " : ""}${esc(t.note)}</div>` : ""}
  </div>
  <div class="side">
    <select class="status st-${t.status}" data-act="status" aria-label="Status of ${esc(t.title)}">
      ${opts.map(([v, l]) => `<option value="${v}"${v === t.status ? " selected" : ""}>${t.kind === "weekly" && v === "review" && !staff ? "Submit for review" : l}</option>`).join("")}
    </select>
    ${staff && t.status === "review" ? `<div style="display:flex;gap:6px"><button class="btn sm" data-act="approve">Approve</button><button class="btn sm danger" data-act="reject">Send back</button></div>` : ""}
  </div>
  <details>
    <summary>Notes & proof of work${staff ? " · edit" : ""}</summary>
    <div class="edit">
      <label class="field">Note / progress update / blocker<textarea data-act="note">${esc(t.note || "")}</textarea></label>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <button class="btn sm" data-act="saveNote">Save note</button>
        <label class="btn sm" style="cursor:pointer">Upload photo / file<input type="file" data-act="proof" accept="image/*,.pdf,.csv,.txt,.zip" hidden></label>
        ${(t.proof_urls || []).map((p, i) => `<button class="btn sm ghost" data-proof="${esc(p)}">View file ${i + 1}</button>`).join("")}
        ${staff ? `<button class="btn sm ghost" data-act="editTask">Edit task…</button>` : ""}
      </div>
    </div>
  </details>
</article>`;
}

// Wire events on a container. getTask(id) → task object; onChange() re-renders.
export function wireTasks(root, { getTask, me, onChange, onEdit, staff = false }) {
  root.addEventListener("change", async e => {
    const card = e.target.closest(".task"); if (!card) return;
    const t = getTask(+card.dataset.id);
    if (e.target.dataset.step) { setTick(t.id, +e.target.dataset.step, e.target.checked); return; }
    if (e.target.dataset.act === "status") {
      const status = e.target.value; let note = t.note || "";
      if (status === "blocked") {
        const why = await ask({ title: "What is blocking this task?", text: "The team lead will see this.", input: true, value: note, ok: "Mark blocked" });
        if (why === null) { e.target.value = t.status; return; }
        note = why.trim();
      }
      try { Object.assign(t, await updateTask(t.id, { status, note }, me)); toast(status === "review" ? "Sent for review" : "Status updated"); onChange(); }
      catch (err) { toast("Not saved: " + err.message); e.target.value = t.status; }
    }
    if (e.target.dataset.act === "proof" && e.target.files[0]) {
      toast("Uploading…");
      try {
        const { _drive, ...saved } = await uploadProof(t, e.target.files[0], me); Object.assign(t, saved); toast("File attached"); onChange();
        _drive?.then(r => { if (r?.copied) toast("Also saved to the team Google Drive"); else if (r?.configured && !r.copied && !r.skipped) toast("Saved here, but the Google Drive copy failed — an admin can retry from Admin → Google Drive"); });
      }
      catch (err) { toast("Upload failed: " + err.message); }
    }
  });
  root.addEventListener("click", async e => {
    const btn = e.target.closest("button"); if (!btn) return;
    const card = btn.closest(".task"); if (!card) return;
    const t = getTask(+card.dataset.id);
    if (btn.dataset.proof) { const url = await proofLink(btn.dataset.proof); if (url) window.open(url, "_blank", "noopener"); return; }
    const act = btn.dataset.act;
    if (act === "saveNote") {
      const note = card.querySelector("textarea[data-act=note]").value.trim();
      try { Object.assign(t, await updateTask(t.id, { note }, me)); toast("Note saved"); onChange(); } catch (err) { toast("Not saved: " + err.message); }
    }
    if (staff && (act === "approve" || act === "reject")) {
      let patch = { status: act === "approve" ? "done" : "in_progress" };
      if (act === "reject") { const why = await ask({ title: "Send back to the member", text: "What needs to change before this is accepted?", input: true, ok: "Send back" }); if (why === null) return; patch.note = why.trim() ? `Sent back: ${why.trim()}` : t.note; }
      try { Object.assign(t, await updateTask(t.id, patch, me)); toast(act === "approve" ? "Approved" : "Sent back to the member"); onChange(); } catch (err) { toast("Not saved: " + err.message); }
    }
    if (staff && act === "editTask" && onEdit) onEdit(t);
  });
}
