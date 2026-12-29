// GitHub page: shows the team repository live from the GitHub API.
// The repo link is saved once (admins / coordinators) and shown to every signed-in member.
// A personal token is optional, kept only in this browser (needed for private repos, more requests per hour, and creating issues).
import { getSession, signOut, getTeamRepo, setTeamRepo } from "./api.js";
import { $, $$, esc, fmtWhen, starfield, nav, demoBanner, toast, ask } from "./ui.js";

starfield(); demoBanner();
const session = await getSession();
if (!session) { location.replace("login.html"); throw new Error("Not signed in"); }
const me = session.profile;
const staff = ["admin", "coordinator"].includes(me.role);
nav(`${staff ? `<a class="btn sm" href="admin.html">Team dashboard</a>` : ""}${me.slot ? `<a class="btn sm" href="member.html">My tasks</a>` : ""}<a class="btn sm" href="hub.html">Team hub</a><a href="index.html" class="hide-sm">Homepage</a><button class="btn sm ghost" id="out">Log out</button>`);
$("#out").onclick = async () => { await signOut(); location.href = "login.html"; };

const TOK = "viyan-gh-token";
const token = () => { try { return localStorage.getItem(TOK) || ""; } catch { return ""; } };
let repo = "", info = null, tab = "overview", branch = "", filesPath = "", prState = "open", issueState = "open", commitPage = 1;
const cache = {};

/* ───────────── parse "https://github.com/o/r", "git@github.com:o/r.git", "o/r" ───────────── */
export function parseRepo(s) {
  s = String(s || "").trim().replace(/\.git$/, "").replace(/\/+$/, "");
  const m = s.match(/github\.com[/:]([\w.-]+)\/([\w.-]+)/i) || s.match(/^([\w.-]+)\/([\w.-]+)$/);
  return m ? `${m[1]}/${m[2]}` : "";
}

/* ───────────── GitHub API ───────────── */
async function gh(path, { accept = "application/vnd.github+json", method = "GET", body, raw = false } = {}) {
  const h = { Accept: accept, "X-GitHub-Api-Version": "2022-11-28" };
  if (token()) h.Authorization = `Bearer ${token()}`;
  if (body) h["Content-Type"] = "application/json";
  const r = await fetch(`https://api.github.com${path}`, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) {
    const left = r.headers.get("x-ratelimit-remaining");
    if ((r.status === 403 || r.status === 429) && left === "0") {
      const reset = new Date(+r.headers.get("x-ratelimit-reset") * 1000);
      throw new Error(`GitHub's hourly limit for this network is used up (resets ${reset.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}). Add a token below to get 5,000 requests per hour.`);
    }
    if (r.status === 404) throw new Error(token() ? "Not found. Check the link, and that your token has access to this repo." : "Not found. If the repo is private, add a GitHub token below.");
    if (r.status === 401) throw new Error("GitHub rejected the token. Create a new one and save it again.");
    if (r.status === 409) return raw ? "" : [];   // empty repository
    const j = await r.json().catch(() => ({}));
    throw new Error(j.message || `GitHub error ${r.status}`);
  }
  return raw ? r.text() : r.status === 204 ? null : r.json();
}
const cached = (k, fn) => cache[k] ||= fn().catch(e => { delete cache[k]; throw e; });
const enc = p => p.split("/").map(encodeURIComponent).join("/");
const ago = iso => { const s = (Date.now() - Date.parse(iso)) / 1000; if (s < 60) return "just now"; if (s < 3600) return `${Math.floor(s / 60)} min ago`; if (s < 86400) return `${Math.floor(s / 3600)} h ago`; if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`; return fmtWhen(iso); };
const avatar = (u, size = 24) => u ? `<img class="gh-av" src="${esc(u.avatar_url)}&s=${size * 2}" alt="" width="${size}" height="${size}" loading="lazy">` : "";
const bytes = n => n > 1e6 ? (n / 1e6).toFixed(1) + " MB" : n > 1e3 ? (n / 1e3).toFixed(1) + " KB" : n + " B";
const LANG_COLORS = { JavaScript: "#f1e05a", TypeScript: "#3178c6", Python: "#3572A5", C: "#555555", "C++": "#f34b7d", HTML: "#e34c26", CSS: "#563d7c", Shell: "#89e051", PLpgSQL: "#336790", Arduino: "#bd79d1", MATLAB: "#e16737", Jupyter: "#DA5B0B", "Jupyter Notebook": "#DA5B0B", Rust: "#dea584", Go: "#00ADD8", Java: "#b07219", CMake: "#DA3434", Makefile: "#427819" };

/* ───────────── connect form ───────────── */
$("#whoCan").textContent = staff ? "Everyone in the team will see this repo here." : "Only the team lead or coordinator can change the connected repo.";
if (!staff) { $("#repoIn").disabled = true; $("#repoSave").hidden = true; }
$("#tokIn").placeholder = token() ? "Token saved in this browser ✓" : "github_pat_…";
$("#repoSave").onclick = async () => {
  const r = parseRepo($("#repoIn").value);
  if (!r) return toast("That doesn't look like a GitHub repo link");
  $("#repoSave").disabled = true;
  try { await gh(`/repos/${r}`); await setTeamRepo(r); repo = r; toast(`Connected to ${r}`); await open(); }
  catch (e) { toast("Not connected: " + e.message, 6000); }
  $("#repoSave").disabled = false;
};
$("#repoIn").onkeydown = e => { if (e.key === "Enter") $("#repoSave").click(); };
$("#tokSave").onclick = () => { const v = $("#tokIn").value.trim(); if (!v) return toast("Paste a token first"); try { localStorage.setItem(TOK, v); } catch {} $("#tokIn").value = ""; $("#tokIn").placeholder = "Token saved in this browser ✓"; toast("Token saved in this browser"); if (repo) refresh(); };
$("#tokClear").onclick = () => { try { localStorage.removeItem(TOK); } catch {} $("#tokIn").placeholder = "github_pat_…"; toast("Token removed"); if (repo) refresh(); };
$("#refresh").onclick = () => refresh();
function refresh() { for (const k in cache) delete cache[k]; return open(); }

/* ───────────── load repo ───────────── */
async function open() {
  if (!repo) { $("#repoArea").hidden = true; return; }
  $("#repoIn").value = `https://github.com/${repo}`;
  $("#repoArea").hidden = false; $("#refresh").hidden = false;
  $("#panel").innerHTML = `<div class="empty">Loading ${esc(repo)} from GitHub…</div>`; $("#tiles").innerHTML = "";
  try {
    info = await cached("info", () => gh(`/repos/${repo}`));
    if (!branch) branch = info.default_branch;
    $("#repoTitle").textContent = info.full_name;
    Object.assign($("#openGh"), { href: info.html_url, hidden: false });
    $("main").appendChild($("#connect"));  // repo first, connect settings below
    await tiles();
    render();
  } catch (e) { $("#panel").innerHTML = `<div class="empty">Could not load the repo: ${esc(e.message)}</div>`; }
}

async function tiles() {
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const [prs, week] = await Promise.all([
    cached("prs-open", () => gh(`/repos/${repo}/pulls?state=open&per_page=100`)).catch(() => []),
    cached("week", () => gh(`/repos/${repo}/commits?since=${since}&per_page=100`)).catch(() => []),
  ]);
  const issues = Math.max(0, info.open_issues_count - prs.length);
  $("#tiles").innerHTML = [
    ["", week.length + (week.length === 100 ? "+" : ""), "commits in the last 7 days"],
    ["", info.pushed_at ? ago(info.pushed_at) : "—", "last push"],
    [prs.length ? "rev" : "ok", prs.length, "open pull requests"],
    [issues ? "warn" : "ok", issues, "open issues"],
    ["", info.stargazers_count, "stars"],
    ["", info.private ? "Private" : "Public", info.default_branch + " is default"],
  ].map(([c, v, l]) => `<div class="tile ${c}"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join("");
}

const TABS = [["overview", "Overview"], ["commits", "Commits"], ["files", "Files"], ["branches", "Branches"], ["pulls", "Pull requests"], ["issues", "Issues"], ["people", "Contributors"], ["actions", "Actions"]];
function render() {
  $("#tabs").innerHTML = TABS.map(([k, l]) => `<button role="tab" data-t="${k}" aria-selected="${tab === k}">${l}</button>`).join("");
  const P = $("#panel"); P.innerHTML = `<div class="empty">Loading…</div>`;
  ({ overview, commits, files, branches, pulls, issues, people, actions })[tab]().catch(e => { P.innerHTML = `<div class="empty">${esc(e.message)}</div>`; });
}
$("#tabs").onclick = e => { const b = e.target.closest("button"); if (b) { tab = b.dataset.t; render(); } };

/* ───────────── OVERVIEW ───────────── */
async function overview() {
  const since = new Date(Date.now() - 14 * 864e5);
  const [langs, recent, readme] = await Promise.all([
    cached("langs", () => gh(`/repos/${repo}/languages`)).catch(() => ({})),
    cached("recent14", () => gh(`/repos/${repo}/commits?since=${since.toISOString()}&per_page=100`)).catch(() => []),
    cached("readme", () => gh(`/repos/${repo}/readme`, { accept: "application/vnd.github.html+json", raw: true })).catch(() => ""),
  ]);
  const tot = Object.values(langs).reduce((a, b) => a + b, 0);
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(since.getTime() + (i + 1) * 864e5); return d.toISOString().slice(0, 10); });
  const perDay = Object.fromEntries(days.map(d => [d, 0]));
  recent.forEach(c => { const d = (c.commit.author?.date || c.commit.committer?.date || "").slice(0, 10); if (d in perDay) perDay[d]++; });
  const max = Math.max(1, ...Object.values(perDay));
  const who = {}; recent.forEach(c => { const n = c.author?.login || c.commit.author?.name || "unknown"; who[n] = (who[n] || 0) + 1; });
  $("#panel").innerHTML = `
  <div class="grid2" style="align-items:start">
    <div class="card" style="margin:0"><h3>About</h3>
      <p style="margin:8px 0">${esc(info.description || "No description.")}</p>
      ${info.topics?.length ? `<p style="display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px">${info.topics.map(t => `<span class="tag">${esc(t)}</span>`).join("")}</p>` : ""}
      ${info.homepage ? `<p style="margin:0 0 10px"><a href="${esc(info.homepage)}" target="_blank" rel="noopener">${esc(info.homepage)}</a></p>` : ""}
      <p class="muted" style="font-size:13px;margin:0">Created ${fmtWhen(info.created_at)} · ${bytes(info.size * 1024)} · ${info.forks_count} fork(s) · ${info.subscribers_count ?? 0} watching</p>
      ${tot ? `<div class="gh-lang">${Object.entries(langs).map(([l, n]) => `<i style="width:${n / tot * 100}%;background:${LANG_COLORS[l] || "var(--acc)"}" title="${esc(l)} ${(n / tot * 100).toFixed(1)}%"></i>`).join("")}</div>
      <p style="display:flex;gap:12px;flex-wrap:wrap;font-size:13px;margin:8px 0 0">${Object.entries(langs).slice(0, 6).map(([l, n]) => `<span><span class="gh-dot" style="background:${LANG_COLORS[l] || "var(--acc)"}"></span>${esc(l)} <span class="dim">${(n / tot * 100).toFixed(1)}%</span></span>`).join("")}</p>` : ""}
      <div class="gh-clone"><span class="mono">git clone ${esc(info.clone_url)}</span><button class="btn sm" id="cp">Copy</button></div>
    </div>
    <div class="card" style="margin:0"><h3>Commits — last 14 days</h3>
      <div class="gh-bars">${days.map(d => `<div title="${d}: ${perDay[d]} commit(s)"><i style="height:${perDay[d] ? Math.max(6, perDay[d] / max * 100) : 2}%"></i><span>${+d.slice(8)}</span></div>`).join("")}</div>
      <p class="muted" style="font-size:13px;margin:10px 0 0">${recent.length} commit(s) · ${Object.entries(who).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${esc(n)} ${c}`).join(" · ") || "no one yet"}</p>
    </div>
  </div>
  <div class="card gh-readme" id="readme">${readme ? "" : `<p class="muted">No README in this repo.</p>`}</div>`;
  $("#cp").onclick = () => navigator.clipboard?.writeText(`git clone ${info.clone_url}`).then(() => toast("Copied"), () => toast("Copy blocked — select the text instead"));
  if (readme) {
    const { default: DOMPurify } = await import("https://cdn.jsdelivr.net/npm/dompurify@3.1.6/+esm");
    const box = $("#readme"); box.innerHTML = DOMPurify.sanitize(readme);
    const rawBase = `https://raw.githubusercontent.com/${repo}/${info.default_branch}/`, blobBase = `${info.html_url}/blob/${info.default_branch}/`;
    box.querySelectorAll("img[src]").forEach(i => { const s = i.getAttribute("src"); if (!/^(https?:|data:)/.test(s)) i.src = rawBase + s.replace(/^\.?\//, ""); });
    box.querySelectorAll("a[href]").forEach(a => { const h = a.getAttribute("href"); if (h.startsWith("#")) return; if (!/^(https?:|mailto:)/.test(h)) a.href = blobBase + h.replace(/^\.?\//, ""); a.target = "_blank"; a.rel = "noopener"; });
  }
}

/* ───────────── COMMITS ───────────── */
async function branchSelect() {
  const bs = await cached("branches", () => gh(`/repos/${repo}/branches?per_page=100`));
  return `<label class="field">Branch<select id="br">${bs.map(b => `<option${b.name === branch ? " selected" : ""}>${esc(b.name)}</option>`).join("")}</select></label>`;
}
function bindBranch(after) { const s = $("#br"); if (s) s.onchange = e => { branch = e.target.value; commitPage = 1; filesPath = ""; after(); }; }
async function commits() {
  const [sel, list] = await Promise.all([branchSelect(), cached(`c-${branch}-${commitPage}`, () => gh(`/repos/${repo}/commits?sha=${encodeURIComponent(branch)}&per_page=30&page=${commitPage}`))]);
  $("#panel").innerHTML = `<div class="toolbar">${sel}<div class="weeknav" style="margin-left:auto"><button class="btn sm" id="cpPrev" ${commitPage <= 1 ? "disabled" : ""}>← Newer</button><b>Page ${commitPage}</b><button class="btn sm" id="cpNext" ${list.length < 30 ? "disabled" : ""}>Older →</button></div></div>
  <div class="gh-list">${list.map(c => { const [head, ...rest] = c.commit.message.split("\n"); return `<a class="gh-row" href="${esc(c.html_url)}" target="_blank" rel="noopener">
    ${avatar(c.author)}<div class="gh-main"><b>${esc(head)}</b>${rest.join("").trim() ? `<small class="muted gh-more">${esc(rest.join(" ").trim().slice(0, 160))}</small>` : ""}
    <small class="dim">${esc(c.author?.login || c.commit.author?.name || "")} · ${ago(c.commit.author?.date || c.commit.committer?.date)}</small></div><span class="mono gh-sha">${c.sha.slice(0, 7)}</span></a>`; }).join("") || `<div class="empty">No commits on this branch yet.</div>`}</div>`;
  bindBranch(render);
  $("#cpPrev").onclick = () => { commitPage--; render(); }; $("#cpNext").onclick = () => { commitPage++; render(); };
}

/* ───────────── FILES ───────────── */
async function files() {
  const sel = await branchSelect();
  const crumbs = [`<a href="#" data-path="">${esc(info.name)}</a>`, ...filesPath.split("/").filter(Boolean).map((p, i, a) => `<a href="#" data-path="${esc(a.slice(0, i + 1).join("/"))}">${esc(p)}</a>`)].join(" / ");
  const data = await cached(`f-${branch}-${filesPath}`, () => gh(`/repos/${repo}/contents/${enc(filesPath)}?ref=${encodeURIComponent(branch)}`));
  let body;
  if (Array.isArray(data)) {
    const sorted = data.slice().sort((a, b) => (a.type === "dir" ? 0 : 1) - (b.type === "dir" ? 0 : 1) || a.name.localeCompare(b.name));
    body = `<div class="gh-list">${filesPath ? `<a class="gh-row" href="#" data-path="${esc(filesPath.split("/").slice(0, -1).join("/"))}"><span class="gh-ic">↩</span><div class="gh-main">..</div></a>` : ""}
      ${sorted.map(f => `<a class="gh-row" href="#" data-path="${esc(f.path)}"><span class="gh-ic">${f.type === "dir" ? "📁" : "📄"}</span><div class="gh-main">${esc(f.name)}</div><span class="dim mono" style="font-size:12px">${f.type === "file" ? bytes(f.size) : ""}</span></a>`).join("") || `<div class="empty">Empty folder.</div>`}</div>`;
  } else {
    const isImg = /\.(png|jpe?g|gif|svg|webp|bmp)$/i.test(data.name);
    let text = "";
    if (!isImg && data.encoding === "base64" && data.content) {
      try { const bin = atob(data.content.replace(/\n/g, "")); text = new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))); } catch { text = ""; }
    }
    const binary = !isImg && (!text || /[\x00-\x08\x0E-\x1F]/.test(text.slice(0, 2000)));
    body = `<div class="card" style="margin:0"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px"><b class="mono">${esc(data.name)}</b><span class="dim">${bytes(data.size)}</span>
      <a class="btn sm" style="margin-left:auto" href="${esc(data.html_url)}" target="_blank" rel="noopener">View on GitHub ↗</a>${data.download_url ? `<a class="btn sm" href="${esc(data.download_url)}" target="_blank" rel="noopener">Raw / download</a>` : ""}</div>
      ${isImg ? `<img src="${esc(data.download_url)}" alt="${esc(data.name)}" style="max-width:100%;border-radius:8px;background:#fff">`
        : binary ? `<div class="empty">${data.size > 1e6 ? "File is larger than 1 MB — open it on GitHub." : "Binary file — use Raw / download."}</div>`
        : `<pre class="gh-code">${esc(text)}</pre>`}</div>`;
  }
  $("#panel").innerHTML = `<div class="toolbar">${sel}<div class="gh-crumbs">${crumbs}</div></div>${body}`;
  bindBranch(render);
  $$("[data-path]", $("#panel")).forEach(a => a.onclick = e => { e.preventDefault(); filesPath = a.dataset.path; render(); });
}

/* ───────────── BRANCHES ───────────── */
async function branches() {
  const bs = await cached("branches", () => gh(`/repos/${repo}/branches?per_page=100`));
  const det = await Promise.all(bs.slice(0, 30).map(b => cached(`bc-${b.name}`, () => gh(`/repos/${repo}/commits/${encodeURIComponent(b.commit.sha)}`)).catch(() => null)));
  $("#panel").innerHTML = `<div class="gh-list">${bs.map((b, i) => { const c = det[i]; return `<a class="gh-row" href="${esc(info.html_url)}/tree/${esc(b.name)}" target="_blank" rel="noopener">${c ? avatar(c.author) : `<span class="gh-ic">⎇</span>`}
    <div class="gh-main"><b>${esc(b.name)}</b>${b.name === info.default_branch ? ` <span class="tag">DEFAULT</span>` : ""}${b.protected ? ` <span class="tag">PROTECTED</span>` : ""}
    <small class="dim">${c ? `${esc(c.commit.message.split("\n")[0].slice(0, 90))} · ${esc(c.author?.login || c.commit.author?.name || "")} · ${ago(c.commit.author.date)}` : ""}</small></div><span class="mono gh-sha">${b.commit.sha.slice(0, 7)}</span></a>`; }).join("")}</div>
    ${bs.length > 30 ? `<p class="muted">Showing details for the first 30 of ${bs.length} branches.</p>` : ""}`;
}

/* ───────────── PULL REQUESTS ───────────── */
const stateBar = (cur, id) => `<div class="weeknav" id="${id}">${["open", "closed", "all"].map(s => `<button class="btn sm${s === cur ? " pri" : ""}" data-s="${s}">${s[0].toUpperCase() + s.slice(1)}</button>`).join("")}</div>`;
async function pulls() {
  const list = await cached(`pr-${prState}`, () => gh(`/repos/${repo}/pulls?state=${prState}&per_page=50&sort=updated&direction=desc`));
  $("#panel").innerHTML = `<div class="toolbar">${stateBar(prState, "prS")}<a class="btn sm" style="margin-left:auto" href="${esc(info.html_url)}/compare" target="_blank" rel="noopener">+ New pull request on GitHub</a></div>
  <div class="gh-list">${list.map(p => `<a class="gh-row" href="${esc(p.html_url)}" target="_blank" rel="noopener">${avatar(p.user)}<div class="gh-main"><b>${esc(p.title)}</b>
    <small class="dim">#${p.number} · ${esc(p.user?.login || "")} · ${esc(p.head.ref)} → ${esc(p.base.ref)} · updated ${ago(p.updated_at)}</small></div>
    <span class="tag ${p.merged_at ? "gh-merged" : p.state === "open" ? (p.draft ? "" : "gh-open") : "gh-closed"}">${p.merged_at ? "MERGED" : p.draft ? "DRAFT" : p.state.toUpperCase()}</span></a>`).join("") || `<div class="empty">No ${prState === "all" ? "" : prState + " "}pull requests.</div>`}</div>`;
  $$("#prS [data-s]").forEach(b => b.onclick = () => { prState = b.dataset.s; render(); });
}

/* ───────────── ISSUES ───────────── */
async function issues() {
  const list = (await cached(`is-${issueState}`, () => gh(`/repos/${repo}/issues?state=${issueState}&per_page=50&sort=updated&direction=desc`))).filter(i => !i.pull_request);
  $("#panel").innerHTML = `<div class="toolbar">${stateBar(issueState, "isS")}<button class="btn pri sm" id="newIs" style="margin-left:auto">+ New issue</button></div>
  <div class="gh-list">${list.map(i => `<a class="gh-row" href="${esc(i.html_url)}" target="_blank" rel="noopener">${avatar(i.user)}<div class="gh-main"><b>${esc(i.title)}</b>
    <small class="dim">#${i.number} · ${esc(i.user?.login || "")} · updated ${ago(i.updated_at)}${i.comments ? ` · 💬 ${i.comments}` : ""}${i.assignees?.length ? ` · assigned ${i.assignees.map(a => esc(a.login)).join(", ")}` : ""}</small>
    ${i.labels?.length ? `<span style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px">${i.labels.map(l => `<span class="tag" style="border-color:#${esc(l.color)};color:#${esc(l.color)}">${esc(l.name)}</span>`).join("")}</span>` : ""}</div>
    <span class="tag ${i.state === "open" ? "gh-open" : "gh-closed"}">${i.state.toUpperCase()}</span></a>`).join("") || `<div class="empty">No ${issueState === "all" ? "" : issueState + " "}issues.</div>`}</div>`;
  $$("#isS [data-s]").forEach(b => b.onclick = () => { issueState = b.dataset.s; render(); });
  $("#newIs").onclick = newIssue;
}
function newIssue() {
  if (!token()) { window.open(`${info.html_url}/issues/new`, "_blank", "noopener"); toast("Opened GitHub — save a token above to create issues from here"); return; }
  const m = $("#modal"); m.hidden = false;
  $("#mbox").innerHTML = `<h2>New issue</h2><label class="field">Title<input id="niT" required></label><label class="field">Details<textarea id="niB" rows="6" placeholder="What's wrong or what needs doing?"></textarea></label>
    <p class="muted" style="font-size:13px;margin:0">Created on GitHub as your token's account. ${me.full_name ? `“Reported via VIYAN-1 portal by ${esc(me.full_name)}” is added at the end.` : ""}</p>
    <div style="display:flex;gap:8px"><button class="btn pri" id="niGo">Create issue</button><button class="btn" id="niX">Cancel</button></div>`;
  const close = () => { m.hidden = true; };
  $("#niX").onclick = close; m.onclick = e => { if (e.target === m) close(); };
  $("#niT").focus();
  $("#niGo").onclick = async () => {
    const title = $("#niT").value.trim(); if (!title) return toast("Give the issue a title");
    $("#niGo").disabled = true;
    try {
      const body = $("#niB").value.trim() + (me.full_name ? `\n\n— Reported via VIYAN-1 portal by ${me.full_name}` : "");
      const r = await gh(`/repos/${repo}/issues`, { method: "POST", body: { title, body } });
      close(); toast(`Issue #${r.number} created`); delete cache["is-open"]; delete cache["is-all"]; delete cache.info; info = await cached("info", () => gh(`/repos/${repo}`)); tiles(); render();
    } catch (e) { toast("Not created: " + e.message, 6000); $("#niGo").disabled = false; }
  };
}

/* ───────────── CONTRIBUTORS ───────────── */
async function people() {
  const list = await cached("contrib", () => gh(`/repos/${repo}/contributors?per_page=100`));
  const max = Math.max(1, ...list.map(c => c.contributions));
  $("#panel").innerHTML = `<div class="card"><h3>Contributors</h3><p class="muted" style="margin:0 0 12px;font-size:13px">Commits on the default branch, all time.</p>
    <div class="subsys">${list.map(c => `<div class="r"><span style="display:flex;gap:8px;align-items:center">${avatar(c, 22)}<a href="${esc(c.html_url)}" target="_blank" rel="noopener">${esc(c.login)}</a></span><div class="bar"><i style="width:${c.contributions / max * 100}%"></i></div><span class="mono">${c.contributions}</span></div>`).join("") || `<p class="muted">No contributors yet.</p>`}</div></div>`;
}

/* ───────────── ACTIONS ───────────── */
async function actions() {
  const r = await cached("runs", () => gh(`/repos/${repo}/actions/runs?per_page=30`));
  const runs = r.workflow_runs || [];
  const cls = x => x.conclusion === "success" ? "gh-open" : x.conclusion === "failure" ? "gh-closed" : "";
  $("#panel").innerHTML = runs.length ? `<div class="gh-list">${runs.map(x => `<a class="gh-row" href="${esc(x.html_url)}" target="_blank" rel="noopener">${avatar(x.actor)}<div class="gh-main"><b>${esc(x.display_title || x.name)}</b>
    <small class="dim">${esc(x.name)} · ${esc(x.head_branch)} · ${esc(x.event)} · ${ago(x.created_at)}</small></div><span class="tag ${cls(x)}">${esc((x.conclusion || x.status || "").toUpperCase())}</span></a>`).join("")}</div>`
    : `<div class="empty">No GitHub Actions runs in this repo.</div>`;
}

/* ───────────── start ───────────── */
try { repo = parseRepo(await getTeamRepo()); } catch (e) { toast("Could not read the saved repo: " + e.message); }
if (!repo && !staff) $("#panel").innerHTML = "";
if (!repo) $("#repoIn").focus();
open();
