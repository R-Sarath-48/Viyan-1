import { getSession, signOut, listHub, saveHub, deleteHub, listSlots, todayISO, HUB_SQL } from "./api.js";
import { SLOTS, applySlots } from "./roadmap.js";
import { RULES, GONOGO, MASS, MASS_LIMIT, COST_LIMIT, FIELDS } from "./hub-data.js";
import { checkPacket, readCSV, analyse, calc } from "./flight.js";
import { $, $$, esc, fmtDate, fmtWhen, starfield, nav, demoBanner, toast, ask, noticeHTML, sortNotices } from "./ui.js";

starfield(); demoBanner();
const session = await getSession();
if (!session) { location.replace("login.html"); throw new Error("Not signed in"); }
const me = session.profile, staff = ["admin", "coordinator"].includes(me.role), inTeam = staff || !!me.slot;
nav(`${staff ? `<a class="btn sm" href="admin.html">Team dashboard</a>` : ""}${me.slot ? `<a class="btn sm" href="member.html">My tasks</a>` : ""}<a class="btn sm" href="github.html">GitHub</a><a href="index.html" class="hide-sm">Homepage</a><button class="btn sm ghost" id="out">Log out</button>`);
$("#out").onclick = async () => { await signOut(); location.href = "login.html"; };
applySlots(await listSlots().catch(() => []));

const TABS = [["notices", "Notices"], ["compliance", "Compliance"], ["mass", "Mass"], ["parts", "Parts & cost"], ["tests", "Test log"], ["gonogo", "Go / no-go"], ["calc", "Calculators"], ["packet", "Packet checker"], ["flight", "Flight log viewer"]];
const SHARED = { notices, compliance, mass, parts, tests, gonogo }, LOCAL = { calc: calcTab, packet, flight };
let tab = location.hash.slice(1), hub = [], problem = null;
if (!TABS.some(t => t[0] === tab)) tab = "notices";
const of = kind => hub.filter(h => h.kind === kind), byRef = (kind, ref) => hub.find(h => h.kind === kind && h.ref === ref);
const rupees = n => "₹" + Math.round(n).toLocaleString("en-IN"), num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const stamp = h => h?.updated_name ? `<small class="dim">${esc(h.updated_name)} · ${fmtWhen(h.updated_at)}</small>` : "";
const mine = h => staff || h.created_by === me.id;
const slotOptions = v => `<option value="">— nobody —</option>${SLOTS.map(s => `<option value="${esc(s.slot)}"${s.slot === v ? " selected" : ""}>${esc(s.slot)} · ${esc(s.role)}</option>`).join("")}`;
const safeUrl = u => /^https?:\/\//i.test(u || "") ? u : "";

async function load() { problem = null; try { hub = inTeam ? await listHub() : []; } catch (e) { problem = e; } render(); }
async function store(item) { try { const row = await saveHub(item, me); hub = [row, ...hub.filter(h => h.id !== row.id)]; return row; } catch (e) { toast("Not saved: " + e.message); return null; } }
async function remove(h, title) { if (!(await ask({ title, text: "This removes it for the whole team.", ok: "Delete", danger: true }))) return; try { await deleteHub({ id: h.id }); hub = hub.filter(x => x.id !== h.id); render(); toast("Deleted"); } catch (e) { toast("Not deleted: " + e.message); } }

function render() {
  $("#tabs").innerHTML = TABS.map(([k, l]) => `<button role="tab" data-t="${k}" aria-selected="${tab === k}">${l}</button>`).join("");
  if (LOCAL[tab]) return LOCAL[tab]();
  if (!inTeam) { $("#panel").innerHTML = `<div class="empty">Your account isn't linked to a team slot yet, so shared team pages are hidden. Ask the team lead to link you.<br>The calculators, packet checker and flight log viewer still work.</div>`; return; }
  if (problem) { $("#panel").innerHTML = `<div class="empty">${problem.setup ? `This part needs one setup step. An admin runs <span class="mono">${HUB_SQL}</span> once in the Supabase SQL Editor, then presses Refresh.<br>The calculators, packet checker and flight log viewer already work.` : `Couldn't load the team hub: ${esc(problem.message)}`}</div>`; return; }
  SHARED[tab]();
}
$("#tabs").onclick = e => { const b = e.target.closest("button"); if (b) { tab = b.dataset.t; history.replaceState(null, "", "#" + tab); render(); } };
addEventListener("hashchange", () => { const h = location.hash.slice(1); if (TABS.some(t => t[0] === h) && h !== tab) { tab = h; render(); } });
$("#refresh").onclick = () => load().then(() => { if (!problem) toast("Updated"); });

/* ───────────── notices ───────────── */
function notices() {
  const l = sortNotices(of("notice"));
  $("#panel").innerHTML = `${staff ? `<form class="card" id="nf" style="display:grid;gap:10px"><h3>Post a notice</h3><label class="field">Title<input name="title" maxlength="140" required></label><label class="field">Message<textarea name="text" maxlength="2000"></textarea></label>
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="pinned"> Pin to the top</label><button class="btn pri" style="justify-self:start">Post to the team</button></form>` : ""}
    <div class="card"><h3>Notices</h3>${l.map(h => `<div style="display:flex;gap:10px;align-items:start"><div style="flex:1">${noticeHTML(h)}</div>${staff ? `<button class="btn sm" data-pin="${h.id}">${h.data.pinned ? "Unpin" : "Pin"}</button><button class="btn sm danger" data-del="${h.id}">Delete</button>` : ""}</div>`).join("") || `<p class="muted">No notices yet. ${staff ? "The two newest also appear on every member's Today page." : ""}</p>`}</div>`;
  if (!staff) return;
  $("#nf").onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target); if (await store({ kind: "notice", data: { title: f.get("title").trim(), text: f.get("text").trim(), pinned: !!f.get("pinned") } })) { render(); toast("Notice posted"); } };
  $$("[data-del]").forEach(b => b.onclick = () => remove(hub.find(h => h.id === +b.dataset.del), "Delete this notice?"));
  $$("[data-pin]").forEach(b => b.onclick = async () => { const h = hub.find(x => x.id === +b.dataset.pin); if (await store({ id: h.id, kind: "notice", data: { ...h.data, pinned: !h.data.pinned } })) render(); });
}

/* ───────────── compliance ───────────── */
let ruleFilter = "";
function compliance() {
  const st = r => byRef("rule", r)?.data.status || "open", cnt = s => RULES.filter(r => st(r[0]) === s).length;
  const sum = () => `<b>${cnt("verified")}/${RULES.length}</b> verified · ${cnt("ready")} with proof ready · ${cnt("open")} open`;
  const rows = RULES.filter(r => !ruleFilter || (ruleFilter === "mine" ? me.slot && r[3].includes(me.slot) : st(r[0]) === ruleFilter));
  $("#panel").innerHTML = `<div class="card"><h3>IN-SPACe compliance</h3><p style="margin:0" id="rs">${sum()}</p><p class="muted" style="margin:8px 0 0;font-size:13px"><b>2027</b> rules are published for this edition. <b>Earlier</b> rules come from an older guideline: confirm them when the full 2027 document arrives. Only the lead or coordinator can mark a rule verified.</p></div>
    <div class="toolbar" style="margin-top:14px"><label class="field">Show<select id="rf">${[["", "All rules"], ...(me.slot ? [["mine", "My rules"]] : []), ["open", "Open"], ["ready", "Proof ready"], ["verified", "Verified"]].map(([v, l]) => `<option value="${v}"${v === ruleFilter ? " selected" : ""}>${l}</option>`).join("")}</select></label></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>ID</th><th style="min-width:220px">Rule</th><th>Source</th><th>Owner</th><th>Status</th><th style="min-width:200px">Proof (link or report name)</th></tr></thead><tbody>${rows.map(([id, text, src, own, plan]) => { const h = byRef("rule", id), s = st(id), lock = s === "verified" && !staff;
      return `<tr data-r="${id}"><td class="mono">${id}</td><td>${esc(text)}<br><small class="dim">${esc(plan)}</small></td><td>${src === "2027" ? `<span class="b-ok">2027</span>` : `<span class="b-warn">Earlier</span>`}</td><td>${esc(own)}</td>
      <td><select class="inp" data-k="status" aria-label="Status of ${id}"${lock ? " disabled" : ""}>${[["open", "Open"], ["ready", "Proof ready"], ...(staff || s === "verified" ? [["verified", "Verified"]] : [])].map(([v, l]) => `<option value="${v}"${v === s ? " selected" : ""}>${l}</option>`).join("")}</select></td>
      <td><input class="inp" data-k="proof" maxlength="500" aria-label="Proof for ${id}" value="${esc(h?.data.proof || "")}"${lock ? " disabled" : ""}><span data-by>${stamp(h)}</span></td></tr>`; }).join("") || `<tr><td colspan="6" class="muted">No rules here.</td></tr>`}</tbody></table></div>`;
  $("#rf").onchange = e => { ruleFilter = e.target.value; render(); };
  $("#panel table").onchange = async e => {
    const tr = e.target.closest("tr"), id = tr.dataset.r, get = k => tr.querySelector(`[data-k=${k}]`);
    if (get("status").value !== "open" && !get("proof").value.trim()) { toast("Write where the proof is first"); get("status").value = st(id) === "open" ? "open" : get("status").value; if (e.target.dataset.k === "proof") get("proof").value = byRef("rule", id)?.data.proof || ""; get("proof").focus(); return; }
    const row = await store({ kind: "rule", ref: id, data: { status: get("status").value, proof: get("proof").value.trim() } });
    if (row) { tr.querySelector("[data-by]").innerHTML = stamp(row); $("#rs").innerHTML = sum(); toast(`${id} saved`); } else get("status").value = st(id);
  };
}

/* ───────────── mass ───────────── */
function mass() {
  const g = r => num(byRef("mass", r)?.data.g), target = MASS.reduce((a, m) => a + m[2], 0);
  const sum = () => { const known = MASS.filter(m => byRef("mass", m[0])?.data.g !== undefined && byRef("mass", m[0]).data.g !== ""), t = known.reduce((a, m) => a + g(m[0]), 0), all = known.length === MASS.length, est = t + MASS.filter(m => !known.includes(m)).reduce((a, m) => a + m[2], 0);
    const ok = est >= MASS_LIMIT[0] && est <= MASS_LIMIT[1];
    return `<div class="verdict ${ok ? "go" : "no"}"><b>${Math.round(est)} g</b>${all ? "measured total" : `expected total: ${Math.round(t)} g measured, targets used for ${MASS.length - known.length} group(s) not weighed yet`} · ${ok ? "inside" : est > MASS_LIMIT[1] ? `${Math.round(est - MASS_LIMIT[1])} g above` : `${Math.round(MASS_LIMIT[0] - est)} g below`} the ${MASS_LIMIT[0]} to ${MASS_LIMIT[1]} g limit</div>`; };
  const diff = m => { const h = byRef("mass", m[0]); if (!h || h.data.g === "") return `<span class="dim">—</span>`; const d = Math.round(g(m[0]) - m[2]); return `<span class="${d > m[2] * .1 ? "b-bad" : ""}">${d > 0 ? "+" : ""}${d}</span>`; };
  $("#panel").innerHTML = `<div id="ms">${sum()}</div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Group</th><th>Owner</th><th>Target g</th><th>Measured g</th><th>Difference</th><th>Last change</th></tr></thead><tbody>${MASS.map(m => `<tr data-r="${m[0]}"><td>${esc(m[1])}</td><td>${esc(m[3])}</td><td class="num">${m[2]}</td><td><input class="inp" type="number" min="0" max="5000" step="0.1" aria-label="Measured grams: ${esc(m[1])}" value="${esc(byRef("mass", m[0])?.data.g ?? "")}"></td><td class="num" data-d>${diff(m)}</td><td data-by>${stamp(byRef("mass", m[0]))}</td></tr>`).join("")}<tr><td><b>Target total</b></td><td></td><td class="num"><b>${target}</b></td><td></td><td></td><td></td></tr></tbody></table></div><p class="muted" style="font-size:13px">Enter values from the scale, not from CAD. Leave a group empty until it is weighed.</p>`;
  $("#panel table").onchange = async e => { const tr = e.target.closest("tr"), m = MASS.find(x => x[0] === tr.dataset.r); if (!e.target.checkValidity()) return toast("Enter 0 to 5000 grams"); const row = await store({ kind: "mass", ref: m[0], data: { g: e.target.value === "" ? "" : +e.target.value } }); if (row) { tr.querySelector("[data-d]").innerHTML = diff(m); tr.querySelector("[data-by]").innerHTML = stamp(row); $("#ms").innerHTML = sum(); toast("Mass saved"); } };
}

/* ───────────── parts and tests (same add / edit / delete list) ───────────── */
function editor(title, fields, data = {}) {
  return new Promise(res => {
    const m = document.createElement("div"); m.className = "modal";
    m.innerHTML = `<form class="box" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2><div class="grid2">${fields.map(([k, l, type, o]) => `<label class="field">${esc(l)}${type === "select" ? `<select name="${k}">${o(data[k])}</select>` : `<input name="${k}" type="${type}" ${o || ""} value="${esc(data[k] ?? "")}">`}</label>`).join("")}</div><div style="display:flex;gap:8px"><button class="btn pri">Save</button><button class="btn" type="button" data-x>Cancel</button></div></form>`;
    document.body.appendChild(m); const f = m.querySelector("form"), done = v => { m.remove(); res(v); }; f.elements[0].focus();
    f.onsubmit = e => { e.preventDefault(); done(Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v.trim()]))); };
    m.querySelector("[data-x]").onclick = () => done(null); m.onkeydown = e => { if (e.key === "Escape") done(null); };
  });
}
const opts = list => v => list.map(([a, b]) => `<option value="${a}"${a === v ? " selected" : ""}>${b}</option>`).join("");
const actions = h => `<td style="white-space:nowrap"><button class="btn sm" data-edit="${h.id}">Edit</button> ${mine(h) ? `<button class="btn sm danger" data-del="${h.id}">Delete</button>` : ""}</td>`;
function wireList(kind, name, fields) {
  const edit = async h => { const d = await editor(h ? `Edit ${name}` : `Add ${name}`, fields, h?.data); if (d && await store({ id: h?.id, kind, data: d })) { render(); toast("Saved"); } };
  $("#add").onclick = () => edit(); const find = b => hub.find(h => String(h.id) === (b.dataset.edit || b.dataset.del));
  $$("[data-edit]").forEach(b => b.onclick = () => edit(find(b))); $$("[data-del]").forEach(b => b.onclick = () => remove(find(b), `Delete this ${name}?`));
}
const PST = [["needed", "Needed"], ["ordered", "Ordered"], ["received", "Received"]];
function parts() {
  const l = of("part"), cost = h => num(h.data.qty) * num(h.data.price), tot = l.reduce((a, h) => a + cost(h), 0), today = todayISO();
  const late = h => h.data.status === "ordered" && h.data.eta && h.data.eta < today;
  $("#panel").innerHTML = `<div class="tiles"><div class="tile ${tot > COST_LIMIT ? "bad" : "ok"}"><b>${rupees(tot)}</b><span>of ${rupees(COST_LIMIT)}, an earlier limit to confirm</span></div>${PST.map(([k, n]) => `<div class="tile"><b>${l.filter(h => h.data.status === k).length}</b><span>${n.toLowerCase()}</span></div>`).join("")}<div class="tile ${l.some(late) ? "bad" : "ok"}"><b>${l.filter(late).length}</b><span>late deliveries</span></div></div>
    <div class="toolbar"><button class="btn pri" id="add">+ Add part</button></div>
    ${l.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Part</th><th>Qty</th><th>Price each</th><th>Total</th><th>Status</th><th>Expected</th><th>Owner</th><th></th></tr></thead><tbody>${l.map(h => { const d = h.data, u = safeUrl(d.link); return `<tr><td>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(d.name)}</a>` : `<b>${esc(d.name)}</b>`}<br>${stamp(h)}</td><td class="num">${esc(d.qty)}</td><td class="num">${rupees(num(d.price))}</td><td class="num">${rupees(cost(h))}</td><td>${esc((PST.find(p => p[0] === d.status) || ["", "—"])[1])}</td><td class="${late(h) ? "b-bad" : ""}">${d.eta ? fmtDate(d.eta) + (late(h) ? " · late" : "") : "—"}</td><td>${esc(d.owner || "—")}</td>${actions(h)}</tr>`; }).join("")}</tbody></table></div>` : `<div class="empty">No parts yet. Add the long-delivery items first: flight computer, radio, sensors and cells.</div>`}`;
  wireList("part", "part", [["name", "Part name and number", "text", 'required maxlength="160"'], ["qty", "Quantity", "number", 'required min="1" step="1"'], ["price", "Price each (₹)", "number", 'min="0" step="0.01"'], ["status", "Status", "select", opts(PST)], ["eta", "Expected date", "date"], ["owner", "Owner", "select", slotOptions], ["link", "Shop link (https://…)", "url", 'maxlength="800"']]);
}
const TST = [["pass", "Pass"], ["fail", "Fail"], ["retest", "Needs retest"]];
function tests() {
  const l = of("test").sort((a, b) => (b.data.date || "").localeCompare(a.data.date || "")), c = k => l.filter(h => h.data.result === k).length;
  $("#panel").innerHTML = `<div class="tiles"><div class="tile ok"><b>${c("pass")}</b><span>passed</span></div><div class="tile ${c("fail") ? "bad" : ""}"><b>${c("fail")}</b><span>failed</span></div><div class="tile ${c("retest") ? "warn" : ""}"><b>${c("retest")}</b><span>need a retest</span></div></div>
    <div class="toolbar"><button class="btn pri" id="add">+ Add test result</button></div>
    ${l.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Test</th><th>Limit</th><th>Measured</th><th>Result</th><th>Owner</th><th>Cause or next step</th><th></th></tr></thead><tbody>${l.map(h => { const d = h.data; return `<tr><td>${fmtDate(d.date)}</td><td><b>${esc(d.name)}</b><br>${stamp(h)}</td><td>${esc(d.limit || "—")}</td><td>${esc(d.measured)}</td><td class="${{ pass: "b-ok", fail: "b-bad", retest: "b-warn" }[d.result] || ""}">${esc((TST.find(p => p[0] === d.result) || ["", "—"])[1])}</td><td>${esc(d.owner || "—")}</td><td style="font-size:13px">${esc(d.next || "—")}</td>${actions(h)}</tr>`; }).join("")}</tbody></table></div>` : `<div class="empty">No results yet. Record failures too: judges value a failure that was found and fixed.</div>`}`;
  wireList("test", "test result", [["name", "Test name", "text", 'required maxlength="160"'], ["date", "Date", "date", "required"], ["limit", "Pass limit (e.g. 2 to 5 m/s)", "text", 'maxlength="160"'], ["measured", "Measured value", "text", 'required maxlength="160"'], ["result", "Result", "select", opts(TST)], ["owner", "Owner", "select", slotOptions], ["next", "Cause or next step", "text", 'maxlength="400"']]);
}

/* ───────────── go / no-go ───────────── */
function gonogo() {
  const v = id => byRef("gonogo", id)?.data.v || "", go = GONOGO.filter(g => v(g[0]) === "go").length, no = GONOGO.filter(g => v(g[0]) === "no").length;
  const cls = no ? "no" : go === GONOGO.length ? "go" : "";
  $("#panel").innerHTML = `<div class="verdict ${cls}"><b>${no ? "NO-GO" : cls ? "GO" : "Not ready"}</b>${go}/${GONOGO.length} checks are go${no ? ` · ${no} no-go: stop, fix it, then check again` : ""}</div>
    <div class="toolbar"><p class="muted" style="margin:0;flex:1">Read each line aloud. The owner answers. Press Refresh to see answers from other phones.</p>${staff ? `<button class="btn danger" id="reset">Clear all answers</button>` : ""}</div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Owner</th><th>Check</th><th>Answer</th><th>Answered by</th></tr></thead><tbody>${GONOGO.map(([id, own, text]) => `<tr><td class="mono">${own}</td><td>${esc(text)}</td><td style="white-space:nowrap">${[["go", "Go"], ["no", "No"]].map(([k, l]) => `<button class="btn sm gobtn" data-g="${id}" data-v="${k}" aria-pressed="${v(id) === k}">${l}</button>`).join(" ")}</td><td>${v(id) ? stamp(byRef("gonogo", id)) : `<span class="dim">—</span>`}</td></tr>`).join("")}</tbody></table></div>`;
  $$("[data-g]").forEach(b => b.onclick = async () => { b.disabled = true; await store({ kind: "gonogo", ref: b.dataset.g, data: { v: v(b.dataset.g) === b.dataset.v ? "" : b.dataset.v } }); render(); });
  if (staff) $("#reset").onclick = async () => { if (!(await ask({ title: "Clear all go / no-go answers?", text: "Use this before a new rehearsal or launch.", ok: "Clear", danger: true }))) return; try { await deleteHub({ kind: "gonogo" }); hub = hub.filter(h => h.kind !== "gonogo"); render(); } catch (e) { toast("Not cleared: " + e.message); } };
}

/* ───────────── calculators ───────────── */
const n = (x, d = 1) => Number.isFinite(x) ? x.toLocaleString("en-IN", { maximumFractionDigits: d, minimumFractionDigits: d }) : "—";
const CALCS = [
  ["Parachute size", [["m", "Mass kg", 1], ["v", "Speed m/s", 3], ["cd", "Drag coefficient", 1.5], ["rho", "Air density", 1.225]], x => { const r = calc.chute(x); return `Diameter <b>${n(r.dia, 2)} m</b><br>Area ${n(r.area, 3)} m²`; }, "Use the Cd from your own drop tests."],
  ["Descent time and drift", [["h", "Ejection height m", 1000], ["open", "Stage 2 opens m", 600], ["v1", "Stage 1 m/s", 20], ["v2", "Stage 2 m/s", 3], ["wind", "Wind m/s", 5]], x => { const r = calc.descent(x); return `Drift <b>${n(r.drift, 0)} m</b><br>Total ${n(r.total, 0)} s: stage 1 ${n(r.t1, 0)} s, stage 2 ${n(r.t2, 0)} s`; }, "Plan radio range and recovery for this distance."],
  ["Altitude from pressure", [["p", "Pressure Pa", 94322], ["p0", "Ground pressure Pa", 101325]], x => `Height <b>${n(calc.altitude(x), 1)} m</b>`, "Use it to set the vacuum test."],
  ["Battery energy", [["w", "Average power W", 4], ["h", "Hours", 2], ["margin", "Margin %", 30]], x => `Needed <b>${n(calc.battery(x), 1)} Wh</b>`, "Compare with usable energy, not the label."],
  ["Radio link margin", [["km", "Distance km", 2], ["mhz", "Frequency MHz", 2400], ["tx", "Transmit dBm", 18], ["gt", "CanSat antenna dBi", 2], ["gr", "Ground antenna dBi", 9], ["loss", "Cable losses dB", 3], ["sens", "Sensitivity dBm", -100]], x => { const r = calc.link(x); return `Margin <b class="${r.margin < 10 ? "b-bad" : ""}">${n(r.margin, 1)} dB</b><br>Path loss ${n(r.fspl, 1)} dB · received ${n(r.rx, 1)} dBm`; }, "Aim for 10 dB or more. Replace the sample values with your radio's datasheet."],
  ["Gyro wheel", [["g", "Wheel mass g", 80], ["r", "Radius mm", 30], ["rpm", "Speed rpm", 6000]], x => { const r = calc.gyro(x); return `Momentum <b>${n(r.H, 4)} N·m·s</b><br>Spin rate ${n(r.dps, 0)} deg/s for telemetry`; }, "For a solid disc."],
];
function calcTab() {
  $("#panel").innerHTML = `<div class="hub-tools">${CALCS.map(([t, f, , tip], i) => `<div class="card" data-c="${i}"><h3>${t}</h3><div class="grid2">${f.map(([k, l, d]) => `<label class="field">${l}<input type="number" step="any" data-k="${k}" value="${d}"></label>`).join("")}</div><div class="out" aria-live="polite"></div><p class="muted" style="margin:8px 0 0;font-size:13px">${tip}</p></div>`).join("")}</div>`;
  const run = c => { const x = Object.fromEntries([...c.querySelectorAll("input")].map(i => [i.dataset.k, i.value === "" ? NaN : +i.value])); c.querySelector(".out").innerHTML = CALCS[c.dataset.c][2](x); };
  $$("[data-c]").forEach(c => { run(c); c.oninput = () => run(c); });
}

/* ───────────── packet checker ───────────── */
const SAMPLE = "TEAM_ID,125,118,742.3,92714,24.6,7.91,05:12:44,26.7401,83.8870,748.1,11,0.12;-0.35;9.70,36000,DESCENT,61.2;19.8;0";
let packetText = SAMPLE;
function packet() {
  $("#panel").innerHTML = `<div class="card"><h3>Check a telemetry packet</h3><p class="muted" style="margin:0 0 10px">Paste one line from the radio. Nothing is uploaded.</p><label class="field">Packet<textarea id="pk" class="mono" spellcheck="false">${esc(packetText)}</textarea></label></div><div id="po" style="margin-top:14px"></div>`;
  const run = () => { packetText = $("#pk").value; const line = packetText.split(/\r?\n/).find(l => l.trim()); if (!line) { $("#po").innerHTML = ""; return; } const r = checkPacket(line), bad = r.rows.filter(x => x.error).length;
    $("#po").innerHTML = `<div class="verdict ${r.ok ? "go" : "no"}"><b>${r.ok ? "Valid packet" : `${bad} problem${bad > 1 ? "s" : ""}`}</b>${r.count} values found, ${FIELDS.length - 1} required${r.extra ? ` · ${r.extra} extra at the end` : ""}</div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>No.</th><th>Field</th><th>Value</th><th>Check</th></tr></thead><tbody>${r.rows.map((x, i) => `<tr><td class="num">${i + 1}</td><td>${esc(x.name)}</td><td class="mono" style="overflow-wrap:anywhere">${esc(x.value) || "—"}</td><td class="${x.error ? "b-bad" : "b-ok"}">${esc(x.error || "OK")}</td></tr>`).join("")}</tbody></table></div>`; };
  run(); $("#pk").oninput = run;
}

/* ───────────── flight log viewer ───────────── */
let log = null;
function sampleLog() { // made-up flight for trying the viewer
  const L = []; let alt = 0;
  for (let t = 0; t <= 250; t++) {
    const st = t < 10 ? "LAUNCH_PAD" : t < 24 ? "ASCENT" : t < 26 ? "ROCKET_DEPLOY" : alt > 600 ? "DESCENT" : alt > 0 ? "AEROBRAKE_RELEASE" : "IMPACT";
    if (t % 23 !== 7) L.push(`SAMPLE,${t},${t + 1},${alt.toFixed(1)},${Math.round(101325 * Math.pow(1 - alt / 44330, 5.255))},${(30 - alt * .0065).toFixed(1)},${(8.2 - t * .002).toFixed(2)},05:${String(10 + Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")},,,,0,0;0;9.8,0,${st},`);
    alt = t < 10 ? 0 : t < 24 ? 1000 * Math.sin((t - 9) / 15 * Math.PI / 2) : Math.max(0, alt - (alt > 600 ? 20 : 3));
  }
  return L.join("\n");
}
function flight() {
  $("#panel").innerHTML = `<div class="card"><h3>Open a flight log</h3><p class="muted" style="margin:0 0 12px">Choose the CSV from the ground station or SD card. It is read on this device only and never uploaded.</p><div class="toolbar" style="margin:0"><label class="btn pri" style="cursor:pointer">Choose CSV file<input type="file" id="ff" accept=".csv,.txt" hidden></label><button class="btn" id="fs">Try a sample flight</button></div></div><div id="fo" style="margin-top:14px"></div>`;
  const open = (text, name) => { try { log = { ...readCSV(text), name }; show(); } catch (e) { log = null; $("#fo").innerHTML = `<div class="empty">Couldn't read ${esc(name)}: ${esc(e.message)}. The file needs a header row, or the field order shown in the Packet checker.</div>`; } };
  $("#ff").onchange = async e => { const f = e.target.files[0]; if (f) f.size > 30e6 ? toast("Files must be under 30 MB") : open(await f.text(), f.name); e.target.value = ""; };
  $("#fs").onclick = () => open(sampleLog(), "Sample flight (made-up data)");
  if (log) show();
}
function show() {
  const { rows, bad, name } = log, a = analyse(rows), inR = (v, lo, hi) => Number.isFinite(v) ? v >= lo && v <= hi ? "ok" : "bad" : "";
  const tile = (c, v, l) => `<div class="tile ${c}"><b>${v}</b><span>${l}</span></div>`, u = (v, d, x) => Number.isFinite(v) ? `${n(v, d)} ${x}` : "—";
  $("#fo").innerHTML = `<h3 style="margin-bottom:12px">${esc(name)} <span class="muted" style="font:14px var(--font)">${rows.length} rows${bad ? `, ${bad} unreadable rows skipped` : ""}</span></h3><div class="tiles">
    ${tile(inR(a.peak.alt, 900, 1100), u(a.peak.alt, 0, "m"), `highest point, at ${n(a.peak.time, 0)} s`)}${tile(a.open ? inR(a.open.alt, 590, 610) : "", a.open ? u(a.open.alt, 0, "m") : "—", a.open ? "stage 2 opened (first packet in that state)" : "no AEROBRAKE_RELEASE state found")}
    ${tile(inR(a.v1, 15, 25), u(a.v1, 1, "m/s"), "stage 1 descent, goal 15 to 25")}${tile(inR(a.v2, 2, 5), u(a.v2, 1, "m/s"), "stage 2 descent, goal 2 to 5")}
    ${tile(Number.isFinite(a.loss) ? a.loss <= 5 ? "ok" : "bad" : "", u(a.loss, 1, "%"), `packets lost${Number.isFinite(a.loss) ? ` (${a.missing} of ${a.sent})` : ""}`)}${tile("", u(a.vmin, 2, "V"), "lowest battery voltage")}</div>
    ${a.pos ? `<p>Last valid position: <a target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps?q=${a.pos.lat},${a.pos.lon}">${a.pos.lat}, ${a.pos.lon}</a> <span class="muted">(opens Google Maps)</span></p>` : ""}
    <div id="plots"></div><p class="muted" style="font-size:13px">Speeds are straight-line averages from altitude, leaving out the first 3 seconds after stage 2 opens. Loss is counted from gaps in the packet count.</p>`;
  const vs = rows.map((r, i) => { const lo = rows[Math.max(0, i - 2)], hi = rows[Math.min(rows.length - 1, i + 2)]; return { time: r.time, v: hi.time > lo.time ? (hi.alt - lo.alt) / (hi.time - lo.time) : NaN }; });
  plot("Altitude", "m", rows.map(r => [r.time, r.alt]), 600); plot("Vertical speed (minus means falling)", "m/s", vs.map(r => [r.time, r.v])); if (rows.some(r => Number.isFinite(r.volt))) plot("Battery voltage", "V", rows.map(r => [r.time, r.volt]));
}
function ticks(lo, hi, k = 4) { const raw = (hi - lo) / k || 1, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 5, 10].map(m => m * p).find(x => x >= raw), out = []; for (let v = Math.ceil(lo / s) * s; v <= hi + s * 1e-6; v += s) out.push(+v.toFixed(6)); return out; }
function plot(title, unit, data, mark) {
  const pts = data.filter(p => Number.isFinite(p[1])); if (pts.length < 2) return;
  const W = 900, H = 240, L = 62, R = 14, T = 12, B = 30, x0 = pts[0][0], x1 = pts.at(-1)[0]; let y0 = Infinity, y1 = -Infinity; for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } if (y0 === y1) { y0 -= 1; y1 += 1; }
  const pad = (y1 - y0) * .06; y0 -= pad; y1 += pad; const X = v => L + (v - x0) / (x1 - x0 || 1) * (W - L - R), Y = v => T + (y1 - v) / (y1 - y0) * (H - T - B);
  const step = Math.max(1, Math.ceil(pts.length / 3000)), path = pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join("");
  const el = document.createElement("div"); el.className = "plot";
  el.innerHTML = `<div class="hd"><b>${title}</b><span class="mono muted" data-tip>${unit}</span></div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${title} against time">${ticks(y0, y1).map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join("")}${ticks(x0, x1, 8).map(v => `<text x="${X(v)}" y="${H - 8}" text-anchor="middle">${v}s</text>`).join("")}
    ${mark > y0 && mark < y1 ? `<line x1="${L}" x2="${W - R}" y1="${Y(mark)}" y2="${Y(mark)}" stroke="var(--warn)" stroke-dasharray="5 5"/><text x="${W - R - 4}" y="${Y(mark) - 6}" text-anchor="end">${mark} ${unit}</text>` : ""}<path d="${path}" pathLength="1" fill="none" stroke="var(--glow)" stroke-width="2" stroke-linejoin="round"/><line data-cur y1="${T}" y2="${H - B}" stroke="var(--mut)" visibility="hidden"/><circle data-dot r="4" fill="var(--glow)" visibility="hidden"/></svg>`;
  $("#plots").appendChild(el); const svg = el.querySelector("svg"), cur = el.querySelector("[data-cur]"), dot = el.querySelector("[data-dot]"), tip = el.querySelector("[data-tip]");
  svg.onpointermove = e => { const r = svg.getBoundingClientRect(), t = x0 + ((e.clientX - r.left) / r.width * W - L) / (W - L - R) * (x1 - x0); let a = 0, b = pts.length - 1; while (b - a > 1) { const m = a + b >> 1; pts[m][0] < t ? a = m : b = m; } const p = t - pts[a][0] < pts[b][0] - t ? pts[a] : pts[b];
    cur.setAttribute("x1", X(p[0])); cur.setAttribute("x2", X(p[0])); dot.setAttribute("cx", X(p[0])); dot.setAttribute("cy", Y(p[1])); cur.setAttribute("visibility", "visible"); dot.setAttribute("visibility", "visible"); tip.textContent = `${n(p[0], 1)} s · ${n(p[1], 2)} ${unit}`; };
  svg.onpointerleave = () => { cur.setAttribute("visibility", "hidden"); dot.setAttribute("visibility", "hidden"); tip.textContent = unit; };
}

await load();
