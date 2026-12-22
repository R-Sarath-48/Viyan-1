import { SITE } from "./config.js";
import { PHASES, GATES, SLOTS, addDays, applySlots } from "./roadmap.js";
import { publicProgress, publicTeam, listSlots, getSession, todayISO } from "./api.js";
import { $, esc, fmtDate, daysBetween, starfield, nav, demoBanner, slotInfo } from "./ui.js";

starfield(); demoBanner();
nav(`<a class="hide-sm" href="#viyan">About</a><a class="hide-sm" href="#mission">Mission</a><a class="hide-sm" href="#trajectory">Trajectory</a><a class="hide-sm" href="#progress">Progress</a><a class="hide-sm" href="#team">Team</a><a class="btn pri sm" id="loginLink" href="login.html">Team login</a>`);
getSession().then(s => { if (s) { const l = $("#loginLink"); l.textContent = "Open my dashboard"; l.href = ["admin", "coordinator"].includes(s.profile.role) ? "admin.html" : "member.html"; } }).catch(() => {});

/* ── static text ── */
$("#compName").textContent = SITE.competition;
$("#satName").textContent = SITE.sat;
const ID = SITE.identity;
$("#motto").innerHTML = `<span class="ta" lang="ta">${esc(ID.motto)}</span><span class="motto-en"><i>${esc(ID.mottoLatin)}</i> – ${esc(ID.mottoMeaning)}</span>`;
$("#tagline").textContent = ID.tagline;
$("#idWord").textContent = ID.word;
$("#idMeaning").innerHTML = ID.wordMeaning.map(m => `<li>${esc(m)}</li>`).join("");
$("#idTeam").textContent = ID.team;
$("#idBio").innerHTML = ID.bio.map(p => `<p>${esc(p).replace(/[\u0B80-\u0BFF]+/g, w => `<span lang="ta">${w}</span>`)}</p>`).join("");
$("#idFacts").innerHTML = [["CanSat", ID.cansat], ["Ground control station", ID.gcs], ["Telemetry packet prefix", ID.packetPrefix, "mono"]].map(([k, v, c]) => `<div><dt>${k}</dt><dd class="${c || ""}">${esc(v)}</dd></div>`).join("");
$("#idSubs").innerHTML = ID.subsystems.map(([n, d]) => `<li><h3><span>Viyan-</span>${esc(n)}</h3><p>${esc(d)}</p></li>`).join("");
$("#motto2").textContent = SITE.motto;
$("#storyText").innerHTML = SITE.story.map(p => `<p>${esc(p)}</p>`).join("");
$("#missionStmt").textContent = SITE.mission;
$("#pillars").innerHTML = SITE.pillars.map((p, i) => `<div class="pillar"><span class="n">0${i + 1}</span><h3>${esc(p[0])}</h3><p>${esc(p[1])}</p></div>`).join("");
if (SITE.contactEmail) $("#contact").innerHTML = `<a href="mailto:${esc(SITE.contactEmail)}">${esc(SITE.contactEmail)}</a>`;

/* ── interactive trajectory ── */
const PH = [
  { key: "pad", state: "LAUNCH_WAIT", title: "On the launch pad", color: "#c7d2fe", det: "Power-on self-test, ground calibration (CAL)", sub: "Systems · Firmware · Comms",
    desc: "VIYAN-1 sits inside the rocket. Sensors are calibrated to ground level, cameras start recording and telemetry streams to our ground station once per second." },
  { key: "ascent", state: "ASCENT", title: "Ascent", color: "#ffffff", det: "Acceleration spike + rising barometric altitude", sub: "Firmware · Structure",
    desc: "The rocket boosts the CanSat upward. The structure must survive launch loads while the flight software confirms launch using two sensors so a bump on the pad can't fool it." },
  { key: "apogee", state: "APOGEE / DEPLOY", title: "Apogee and deployment", color: "#5eead4", det: "Altitude stops rising (debounced)", sub: "Firmware · Mechanical",
    desc: "At the top of the flight VIYAN-1 leaves the rocket. The flight software marks apogee and the container parachute opens." },
  { key: "descent", state: "DESCENT", title: "Container descent", color: "#fb923c", det: "Descent rate from barometer, logged at 10 Hz", sub: "Mechanical · Firmware",
    desc: "The container and payload fall together under the container parachute at a controlled rate, sending live altitude, GPS, battery and state data to the ground." },
  { key: "release", state: "PAYLOAD_RELEASE", title: "Payload release at 80% of apogee", color: "#fbbf24", det: "Barometric altitude ≤ 80% of apogee", sub: "Mechanical · Firmware",
    desc: "The release latch fires and the payload separates from the container. If the latch jams, a timer backup and a ground command can still release it." },
  { key: "payload", state: "PAYLOAD_DESCENT", title: "Payload descent", color: "#fde68a", det: "Separation confirmed by sensors + video", sub: "Mechanical · Firmware · Comms",
    desc: "The payload descends on its own system while cameras record and telemetry continues. Steering keeps it heading toward the target." },
  { key: "instrument", state: "INSTRUMENT_RELEASE", title: "Instrument release at 2 m", color: "#a78bfa", det: "Time-of-flight sensor, backed up by barometer", sub: "Mechanical · Firmware",
    desc: "Just above the ground the protected instrument is released so it lands gently — the final payload objective." },
  { key: "landed", state: "LANDED", title: "Landed and recovered", color: "#34d399", det: "Altitude steady + no motion", sub: "Comms · Systems",
    desc: "The CanSat stops recording, switches on its recovery beacon and keeps its log safe. The team uses the last GPS fix to recover it." },
];
const W = 800, H = 460, G = 410, A = 70; // ground y, apogee y
const pathD = "M 96 410 C 120 260, 200 92, 330 72 C 390 66, 420 82, 452 112 C 500 160, 520 200, 556 236 C 600 280, 640 330, 680 372 C 700 392, 712 402, 722 410";
$("#trajBox").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="trajT"><title id="trajT">VIYAN-1 flight path from launch to landing</title>
<defs><linearGradient id="gnd" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#16224d"/><stop offset="1" stop-color="#0a1130"/></linearGradient>
<radialGradient id="glow"><stop offset="0" stop-color="#5eead4" stop-opacity=".7"/><stop offset="1" stop-color="#5eead4" stop-opacity="0"/></radialGradient></defs>
<g id="tStars"></g>
<line x1="40" x2="${W - 30}" y1="${A}" y2="${A}" stroke="#5eead4" stroke-opacity=".25" stroke-dasharray="3 6"/>
<text x="${W - 34}" y="${A - 8}" text-anchor="end" fill="#5eead4" fill-opacity=".7" font-size="12" font-family="JetBrains Mono">APOGEE 100%</text>
<line id="l80" x1="40" x2="${W - 30}" stroke="#fbbf24" stroke-opacity=".25" stroke-dasharray="3 6"/>
<text id="t80" x="${W - 34}" text-anchor="end" fill="#fbbf24" fill-opacity=".75" font-size="12" font-family="JetBrains Mono">RELEASE 80%</text>
<path d="M0 ${G} Q200 ${G - 14} 400 ${G - 2} T${W} ${G - 6} V${H} H0Z" fill="url(#gnd)"/>
<path id="fp" d="${pathD}" fill="none" stroke="#2a376a" stroke-width="2" stroke-dasharray="4 6"/>
<g id="segs"></g>
<g id="marks"></g>
<g id="craft"></g>
<g font-family="Inter" font-size="12" fill="#97a3c7"><text x="70" y="436">Launch site</text><text x="690" y="436">Landing zone</text></g>
</svg>`;
const svg = $("#trajBox svg"), fp = $("#fp"), L = fp.getTotalLength();
$("#tStars").innerHTML = Array.from({ length: 70 }, () => `<circle cx="${(Math.random() * W).toFixed(0)}" cy="${(Math.random() * (G - 40)).toFixed(0)}" r="${(Math.random() * 1.2 + .2).toFixed(2)}" fill="#fff" opacity="${(Math.random() * .6 + .2).toFixed(2)}"/>`).join("");
const alt = y => Math.max(0, (G - y) / (G - A));
// find phase boundaries along the path
const N = 800, pts = Array.from({ length: N + 1 }, (_, i) => fp.getPointAtLength(L * i / N));
let iApo = 0; pts.forEach((p, i) => { if (p.y < pts[iApo].y) iApo = i; });
const after = (from, test) => { for (let i = from; i <= N; i++) if (test(pts[i])) return i; return N; };
const iRel = after(iApo, p => alt(p.y) <= .8), iTwo = after(iRel, p => alt(p.y) <= .035);
const b = [0, 18, Math.round(iApo * .97), Math.round(iApo + (iRel - iApo) * .18), iRel, iRel + 8, iTwo, N - 4, N]; // start index per phase + end
const y80 = G - .8 * (G - A); $("#l80").setAttribute("y1", y80); $("#l80").setAttribute("y2", y80); $("#t80").setAttribute("y", y80 - 8);
// colored segments: ascent (white dashed), container descent (orange), payload (yellow)
const seg = (i0, i1, color, w, dash = "") => `<path d="${pathD}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="0 ${(L * i0 / N).toFixed(1)} ${(L * (i1 - i0) / N).toFixed(1)} ${L}" ${dash}/>`;
$("#segs").innerHTML = seg(0, iApo, "#e8ecff", 2.5) + seg(iApo, iRel, "#fb923c", 3) + seg(iRel, N, "#fbbf24", 3) + `<path id="done" d="${pathD}" fill="none" stroke="#5eead4" stroke-width="5" stroke-opacity=".35" stroke-linecap="round" stroke-dasharray="0 ${L}"/>`;
$("#marks").innerHTML = PH.map((ph, k) => { const p = pts[Math.min(N, Math.round((b[k] + b[k + 1]) / 2))]; return `<g class="ph" data-k="${k}" tabindex="0" role="button" aria-label="${esc(ph.title)}"><circle class="hit" cx="${p.x}" cy="${p.y}" r="18"/><circle class="dot" cx="${p.x}" cy="${p.y}" r="6" fill="${ph.color}" stroke="#05070f" stroke-width="2"/></g>`; }).join("");
$("#tPills").innerHTML = PH.map((ph, k) => `<button data-k="${k}" aria-pressed="false">${k + 1}. ${esc(ph.title)}</button>`).join("");

const icons = {
  rocket: `<g transform="rotate(25)"><rect x="-5" y="-22" width="10" height="28" rx="2" fill="#fff"/><path d="M-5 -22 L0 -32 L5 -22Z" fill="#fb923c"/><path d="M-5 4 l-6 7 h6Z M5 4 l6 7 h-6Z" fill="#c7d2fe"/><path d="M-3 8 Q0 22 3 8Z" fill="#fbbf24"><animate attributeName="opacity" values="1;.4;1" dur=".2s" repeatCount="indefinite"/></path></g>`,
  pad: `<g><rect x="-5" y="-30" width="10" height="28" rx="2" fill="#fff"/><path d="M-5 -30 L0 -40 L5 -30Z" fill="#fb923c"/><path d="M-5 -4 l-6 6 h6Z M5 -4 l6 6 h-6Z" fill="#c7d2fe"/><rect x="-16" y="0" width="32" height="3" fill="#5a6797"/></g>`,
  chute: c => `<g><path d="M-20 -26 Q0 -50 20 -26Z" fill="${c}"/><path d="M-20 -26 L-5 -6 M20 -26 L5 -6 M0 -46 L0 -6" stroke="#fff" stroke-width=".8"/><rect x="-6" y="-6" width="12" height="16" rx="2" fill="#fff"/></g>`,
  payload: `<g><path d="M-14 -22 L14 -22 L0 -38Z" fill="#fde68a"/><path d="M-14 -22 L-3 -4 M14 -22 L3 -4 M0 -38 L0 -4" stroke="#fff" stroke-width=".8"/><rect x="-4" y="-4" width="8" height="12" rx="2" fill="#fff"/></g>`,
  apogee: `<g><circle r="16" fill="url(#glow)"/><rect x="-6" y="-8" width="12" height="16" rx="2" fill="#fff"/></g>`,
  landed: `<g><rect x="-4" y="-12" width="8" height="12" rx="2" fill="#fff"/><circle cx="12" cy="-4" r="4" fill="#34d399"><animate attributeName="r" values="3;6;3" dur="1.2s" repeatCount="indefinite"/></circle></g>`,
};
const iconFor = k => [icons.pad, icons.rocket, icons.apogee, icons.chute("#fb923c"), icons.chute("#fbbf24"), icons.payload, icons.payload, icons.landed][k];

let cur = -1, pos = 0, playing = false, raf = 0;
function setPos(v) {
  pos = Math.max(0, Math.min(1000, v)); $("#tRange").value = pos;
  const i = Math.round(pos / 1000 * N), p = pts[i];
  let k = 0; while (k < PH.length - 1 && i >= b[k + 1]) k++;
  $("#craft").setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
  $("#done").setAttribute("stroke-dasharray", `${(L * i / N).toFixed(1)} ${L}`);
  if (k !== cur) { cur = k; $("#craft").innerHTML = iconFor(k); showPhase(k); }
  $("#tAlt").textContent = i <= b[1] && pos < 5 ? "Ground (0%)" : `${Math.round(alt(p.y) * 100)}% of apogee`;
}
function showPhase(k) {
  const ph = PH[k];
  $("#tState").textContent = `PHASE ${k + 1}/8 · ${ph.state}`; $("#tTitle").textContent = ph.title; $("#tDesc").textContent = ph.desc;
  $("#tDet").textContent = ph.det; $("#tSub").textContent = ph.sub;
  document.querySelectorAll("#marks .ph").forEach(g => g.classList.toggle("on", +g.dataset.k === k));
  document.querySelectorAll("#tPills button").forEach(x => x.setAttribute("aria-pressed", +x.dataset.k === k));
}
const jump = k => { stop(); setPos(Math.round((b[k] + (b[k + 1] - b[k]) * .5) / N * 1000)); };
function stop() { playing = false; cancelAnimationFrame(raf); $("#tPlay").textContent = "▶ Play"; }
function play() {
  if (pos >= 1000) setPos(0);
  playing = true; $("#tPlay").textContent = "❚❚ Pause"; let last = performance.now();
  const step = now => { if (!playing) return; const dt = now - last; last = now; const slow = cur === 1 ? 1.6 : 0.9; setPos(pos + dt * .085 * slow); if (pos >= 1000) return stop(); raf = requestAnimationFrame(step); };
  raf = requestAnimationFrame(step);
}
$("#tPlay").onclick = () => playing ? stop() : play();
$("#tRange").oninput = e => { stop(); setPos(+e.target.value); };
$("#marks").addEventListener("click", e => { const g = e.target.closest(".ph"); if (g) jump(+g.dataset.k); });
$("#marks").addEventListener("keydown", e => { const g = e.target.closest(".ph"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); jump(+g.dataset.k); } });
$("#tPills").onclick = e => { const x = e.target.closest("button"); if (x) jump(+x.dataset.k); };
setPos(0);
// autoplay once when scrolled into view
new IntersectionObserver((en, ob) => { if (en[0].isIntersecting && !matchMedia("(prefers-reduced-motion: reduce)").matches) { play(); ob.disconnect(); } }, { threshold: .5 }).observe(svg);

/* ── progress ── */
(async () => {
  let pr;
  try { pr = await publicProgress(); } catch (e) { $("#progLead").textContent = "Progress data is unavailable right now."; return; }
  const today = todayISO(), start = pr.start_date;
  const total = pr.total || 0, done = pr.done || 0, pct = total ? Math.round(done / total * 100) : 0;
  $("#pct").textContent = pct + "%";
  $("#ringArc").setAttribute("stroke-dasharray", `${(2 * Math.PI * 94 * pct / 100).toFixed(1)} 999`);
  const dIn = daysBetween(start, today), wk = Math.floor(dIn / 7) + 1;
  const ph = PHASES.find(p => wk >= p[2] && wk <= p[3]);
  const next = GATES.find(g => addDays(start, (g[0] - 1) * 7 + 5) >= today);
  const thisWeek = (pr.weeks || []).find(w => w.week_no === wk);
  const stats = [
    [`${done}/${total}`, "tasks completed"],
    dIn < 0 ? [`${-dIn} days`, `until week 1 starts (${fmtDate(start)})`] : wk > 16 ? ["Done", "16-week plan finished"] : [`Week ${wk}`, "of 16"],
    [ph ? ph[0] : dIn < 0 ? "Kick-off" : "Flight", "current phase"],
    next ? [`${Math.max(0, daysBetween(today, addDays(start, (next[0] - 1) * 7 + 5)))} days`, `to ${next[1]}`] : ["—", "all gates passed"],
  ];
  if (thisWeek && wk >= 1 && wk <= 16) stats.push([`${Math.round(thisWeek.done / thisWeek.total * 100)}%`, "of this week's tasks done"]);
  $("#stats").innerHTML = stats.map(s => `<div class="stat"><b>${esc(s[0])}</b><span>${esc(s[1])}</span></div>`).join("");

  // gantt
  const pctW = w => (w - 1) / 16 * 100;
  let g = PHASES.map(p => `<div class="g-row"><span>${esc(p[0])}</span><div class="g-track"><i class="g-bar" style="left:${pctW(p[2])}%;width:${(p[3] - p[2] + 1) / 16 * 100}%;background:${p[1]}">W${p[2]}–${p[3]}</i></div></div>`).join("");
  g += `<div class="g-axis"><span></span>${Array.from({ length: 16 }, (_, i) => `<span>${i + 1}</span>`).join("")}</div>`;
  $("#gantt").innerHTML = g;
  if (dIn >= 0 && dIn < 112) {
    const track = $("#gantt .g-track"), grid = $("#gantt");
    const place = () => { const r = track.getBoundingClientRect(), gr = grid.getBoundingClientRect(); let t = grid.querySelector(".g-today"); if (!t) { t = document.createElement("div"); t.className = "g-today"; grid.appendChild(t); } t.style.left = (r.left - gr.left + r.width * dIn / 112) + "px"; };
    place(); addEventListener("resize", place);
  }
  $("#gates").innerHTML = GATES.map(([w, n]) => { const d = addDays(start, (w - 1) * 7 + 5); return `<div class="gate${d < today ? " done" : ""}"><b>WEEK ${w}</b>${esc(n)}<small>${d < today ? "✓ " : "Planned "}${fmtDate(d, { day: "numeric", month: "short", year: "numeric" })}</small></div>`; }).join("");
})();

/* ── team ── */
Promise.all([publicTeam(), listSlots().catch(() => [])]).then(([rows, slots]) => {
  applySlots(slots);
  const list = rows?.length ? rows : SLOTS.map(s => ({ slot: s.slot, name: s.name, role: s.role }));
  $("#teamCount").textContent = `${list.length} members`; $("#teamHead").textContent = `${list.length} people, one CanSat`;
  $("#teamGrid").innerHTML = list.map(m => {
    const s = slotInfo(m.slot), ini = String(m.name || "?").split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
    return `<div class="tcard"><div class="avatar" style="background:${s.color}">${m.photo_url ? `<img src="${esc(m.photo_url)}" alt="">` : esc(ini)}</div><h4>${esc(m.name)}</h4><p>${esc(m.role)}</p><p style="margin-top:8px"><span class="tag">${esc(s.subsystem || m.slot)}</span></p></div>`;
  }).join("");
}).catch(() => {});
