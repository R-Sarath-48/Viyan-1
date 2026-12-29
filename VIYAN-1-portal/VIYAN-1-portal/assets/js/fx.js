// Animations for every page. Purely decorative: removing this file changes nothing else.
const root = document.documentElement, mq = matchMedia("(prefers-reduced-motion: reduce)");
const on = () => !root.classList.contains("no-fx") && !mq.matches;
const rnd = (a, b) => a + Math.random() * (b - a);
const make = (cls, html = "") => { const e = document.createElement("div"); e.className = cls; e.setAttribute("aria-hidden", "true"); e.innerHTML = html; return e; };

/* on / off button */
if (!mq.matches) {
  const b = document.createElement("button"); b.type = "button"; b.className = "fx-toggle"; b.textContent = "✦";
  const label = () => { b.setAttribute("aria-pressed", on()); b.title = on() ? "Turn animations off" : "Turn animations on"; b.setAttribute("aria-label", b.title); };
  b.onclick = () => { root.classList.toggle("no-fx"); try { localStorage.setItem("viyan-motion", on() ? "on" : "off"); } catch {} if (!on()) document.querySelectorAll(".fx-rocket,.fx-canvas,.shoot").forEach(x => x.remove()); label(); dispatchEvent(new Event("viyan:motion")); };
  label(); document.body.appendChild(b);
}

/* confetti */
let bits = [], cv = null;
export function celebrate(x = innerWidth / 2, y = innerHeight / 2, n = 90) {
  if (!on()) return;
  if (!cv) { cv = document.createElement("canvas"); cv.className = "fx-canvas"; cv.setAttribute("aria-hidden", "true"); cv.width = innerWidth; cv.height = innerHeight; document.body.appendChild(cv); requestAnimationFrame(t => frame(t, t)); }
  const colors = ["#5eead4", "#7c9cff", "#a78bfa", "#fbbf24", "#fb923c", "#ffffff"];
  for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), v = rnd(120, 560); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 220, s: rnd(4, 9), r: rnd(0, 6), w: rnd(-9, 9), life: rnd(1, 1.9), c: colors[i % 6] }); }
}
function frame(now, last) {
  if (!cv) return; const dt = Math.min(.04, (now - last) / 1000), g = cv.getContext("2d"); g.clearRect(0, 0, cv.width, cv.height);
  bits = bits.filter(p => (p.life -= dt) > 0);
  for (const p of bits) { p.vy += 780 * dt; p.vx *= .985; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.w * dt; g.save(); g.globalAlpha = Math.min(1, p.life * 2); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore(); }
  if (bits.length && on()) requestAnimationFrame(t => frame(t, now)); else { bits = []; cv.remove(); cv = null; }
}

/* rocket launch */
export function launch(x = innerWidth * .5) {
  if (!on() || document.querySelector(".fx-rocket")) return;
  const r = make("fx-rocket", `<svg viewBox="0 0 64 150"><defs><linearGradient id="fxF" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff7d6"/><stop offset=".35" stop-color="#fbbf24"/><stop offset="1" stop-color="#fb923c" stop-opacity="0"/></linearGradient><linearGradient id="fxB" x1="0" x2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#aab8ea"/></linearGradient></defs><path class="flame" d="M22 98 Q32 172 42 98Z" fill="url(#fxF)"/><path d="M20 74 L6 100 L20 96Z M44 74 L58 100 L44 96Z" fill="#7c9cff"/><rect x="20" y="28" width="24" height="70" rx="4" fill="url(#fxB)"/><path d="M20 30 Q22 8 32 0 Q42 8 44 30Z" fill="#fb923c"/><circle cx="32" cy="48" r="6" fill="#0e1428" stroke="#5eead4" stroke-width="2"/></svg>`);
  r.style.setProperty("--x", Math.max(8, Math.min(innerWidth - 70, x - 32)) + "px"); document.body.appendChild(r);
  r.onanimationend = e => { if (e.target === r) r.remove(); }; setTimeout(() => r.remove(), 4000);
}

/* shooting stars */
(function star() { setTimeout(() => { if (on() && !document.hidden) { const s = make("shoot"); s.style.cssText = `left:${rnd(0, 80)}vw;top:${rnd(2, 55)}vh;--a:${rnd(14, 38)}deg`; document.body.appendChild(s); s.onanimationend = () => s.remove(); } star(); }, rnd(3500, 8500)); })();

/* pointer: card spotlight, star depth, emblem tilt */
let px = innerWidth / 2, py = innerHeight / 2, queued = false, over = null;
addEventListener("pointerdown", e => { px = e.clientX; py = e.clientY; }, true);
if (matchMedia("(hover: hover)").matches) addEventListener("pointermove", e => {
  px = e.clientX; py = e.clientY; over = e.target; if (queued) return; queued = true;
  requestAnimationFrame(() => {
    queued = false; if (!on()) return;
    const c = over?.closest?.(".card,.tile,.task,.pillar,.tcard"); if (c) { const r = c.getBoundingClientRect(); c.style.setProperty("--mx", px - r.left + "px"); c.style.setProperty("--my", py - r.top + "px"); }
    const nx = px / innerWidth - .5, ny = py / innerHeight - .5, s = document.getElementById("stars"), em = document.querySelector(".emblem-stage");
    if (s) s.style.transform = `scale(1.04) translate(${nx * -16}px,${ny * -16}px)`;
    if (em) { em.style.setProperty("--rx", ny * -14 + "deg"); em.style.setProperty("--ry", nx * 18 + "deg"); }
  });
}, { passive: true });
addEventListener("click", e => {
  const b = e.target.closest?.(".btn"); if (!b || !on() || b.disabled) return;
  const r = b.getBoundingClientRect(), s = make("ripple"); s.style.left = (e.clientX || r.left + r.width / 2) - r.left + "px"; s.style.top = (e.clientY || r.top + r.height / 2) - r.top + "px"; b.appendChild(s); setTimeout(() => s.remove(), 650);
});

/* dashboards */
const panel = document.getElementById("panel"), tiles = document.getElementById("tiles"), tabs = document.getElementById("tabs");
if (panel) {
  let timer = 0, first = true, wait = null, go = 0;
  const enter = () => { panel.classList.add("enter"); clearTimeout(timer); timer = setTimeout(() => panel.classList.remove("enter"), 1900); };
  const expect = (id, status) => { wait = { id, status, at: Date.now() }; };
  document.addEventListener("click", e => {
    if (e.target.closest("#tabs button, .weeknav button, #fs")) enter();
    const a = e.target.closest("[data-act=approve]"); if (a) expect(a.closest(".task").dataset.id, "done");
    if (e.target.closest("[data-g]")) go = Date.now();
  }, true);
  document.addEventListener("change", e => {
    if (e.target.id === "ff") enter();
    const card = e.target.closest(".task"); if (!card) return;
    if (e.target.dataset.act === "status") expect(card.dataset.id, e.target.value);
    if (e.target.dataset.step && e.target.checked && ![...card.querySelectorAll("[data-step]")].some(i => !i.checked)) { const r = card.getBoundingClientRect(); celebrate(r.left + r.width / 2, r.top + r.height / 2, 36); }
  }, true);
  new MutationObserver(() => {
    if (first && panel.children.length) { first = false; enter(); }
    if (wait) { // the page redraws only after a change is saved, so this never celebrates a failed save
      if (Date.now() - wait.at < 60000) { const c = panel.querySelector(`.task[data-id="${CSS.escape(wait.id)}"]`); c?.classList.add("flash"); if (wait.status === "done" || wait.status === "review") celebrate(px, py); }
      wait = null;
    }
    if (go) { const v = panel.querySelector(".verdict"); if (v && Date.now() - go < 30000) { if (v.classList.contains("go")) { launch(); celebrate(innerWidth / 2, innerHeight * .4, 160); } else if (v.classList.contains("no")) v.classList.add("shake"); } go = 0; }
  }).observe(panel, { childList: true });
  // keep the open tab in view on phones
  if (tabs) new MutationObserver(() => { const t = tabs.querySelector("[aria-selected=true]"); if (t && tabs.scrollWidth > tabs.clientWidth) tabs.scrollTo({ left: t.offsetLeft - (tabs.clientWidth - t.offsetWidth) / 2, behavior: on() ? "smooth" : "auto" }); }).observe(tabs, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-selected"] });
}
if (tiles) { // numbers count from their last value
  const seen = [];
  new MutationObserver(() => {
    if (seen.length) tiles.classList.add("seen");
    [...tiles.querySelectorAll(".tile b")].forEach((b, i) => {
      const m = b.textContent.trim().match(/^(\d+)(%?)$/); if (!m) return; const to = +m[1], from = seen[i] ?? 0; seen[i] = to; if (from === to || !on()) return;
      const t0 = performance.now(), run = t => { if (!b.isConnected) return; const k = Math.max(0, Math.min(1, (t - t0) / 800)); b.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3)) + m[2]; if (k < 1) requestAnimationFrame(run); }; requestAnimationFrame(run);
    });
  }).observe(tiles, { childList: true });
}

/* homepage */
const hero = document.querySelector(".hero");
if (hero) {
  const bar = make("fx-progress"), can = make("fx-cansat", `<svg viewBox="0 0 44 74"><g class="c1"><path d="M12 32 Q22 16 32 32Z" fill="#fb923c"/><path d="M12 32 L19 48 M32 32 L25 48" stroke="#fff" stroke-width=".8"/></g><g class="c2"><path d="M0 26 Q22 -10 44 26 Q33 20 22 26 Q11 20 0 26Z" fill="#5eead4"/><path d="M0 26 L18 48 M22 26 L22 48 M44 26 L26 48" stroke="#fff" stroke-width=".8"/></g><circle class="beacon" cx="22" cy="58" r="12" fill="none" stroke="#34d399" stroke-width="2"/><rect x="15" y="48" width="14" height="20" rx="3" fill="#eef1ff"/><rect x="15" y="54" width="14" height="4" fill="#7c9cff"/></svg>`);
  document.body.append(bar, can); let q = false;
  const scroll = () => { q = false; const max = root.scrollHeight - innerHeight, k = max > 0 ? Math.min(1, scrollY / max) : 0; bar.style.transform = `scaleX(${k})`; can.style.transform = `translateY(${k * (innerHeight - 180)}px)`; can.classList.toggle("two", k > .4); can.classList.toggle("land", k > .985); };
  addEventListener("scroll", () => { if (!q) { q = true; requestAnimationFrame(scroll); } }, { passive: true }); addEventListener("resize", scroll); scroll();
  const io = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
  const reveal = list => [...list].forEach((e, i) => { if (e.classList.contains("reveal") || !on()) return; e.style.setProperty("--d", Math.min(i, 7) * .08 + "s"); e.classList.add("reveal"); io.observe(e); });
  document.querySelectorAll(".sec").forEach(s => { const w = s.querySelector(".wrap"); reveal([...w.children].filter(c => !c.matches(".pillars,.team,.viyan-subs"))); });
  reveal(document.querySelectorAll(".pillar")); reveal(document.querySelectorAll(".viyan-subs li"));
  const team = document.getElementById("teamGrid"); if (team) { reveal(team.children); new MutationObserver(() => reveal(team.children)).observe(team, { childList: true }); }
  addEventListener("viyan:motion", () => document.querySelectorAll(".reveal").forEach(e => e.classList.add("in")));
  const beside = () => { const r = document.querySelector(".emblem-stage").getBoundingClientRect(); return r.left + r.width * .5; };
  let again = false; try { again = !!sessionStorage.getItem("viyan-launched"); sessionStorage.setItem("viyan-launched", 1); } catch {}
  if (!again) setTimeout(() => launch(beside()), 1300);
  document.querySelector(".emblem-stage").addEventListener("click", () => { launch(beside()); });
  document.querySelector(".hero .cta a")?.addEventListener("click", () => launch(innerWidth * .82));
}
