// Stops blank pages. If a page can't start, usually because the browser kept old copies of some
// files after an update, this fetches fresh copies and reloads once. If that doesn't help, it shows the reason.
(function () {
  var FILES = ["admin", "api", "config", "flight", "fx", "github", "home", "hub", "hub-data", "member", "roadmap", "tasks", "ui"].map(function (f) { return "assets/js/" + f + ".js"; }).concat("assets/css/style.css", "assets/css/fx.css");
  var KEY = "viyan-refreshed", busy = false;
  function started() { var p = document.getElementById("panel"); return !p || p.children.length > 0; }
  function refresh() {
    return Promise.all(FILES.map(function (f) { return fetch(f, { cache: "reload" }).catch(function () {}); })).then(function () { location.reload(); });
  }
  function failed(msg) {
    if (busy || /^(Error: )?Not (signed in|staff)$/.test(msg) || started()) return; // those two are normal redirects
    busy = true; var last = 0;
    try { last = +sessionStorage.getItem(KEY) || 0; } catch (e) { last = Date.now(); }
    if (Date.now() - last > 60000) { try { sessionStorage.setItem(KEY, Date.now()); refresh(); return; } catch (e) {} }
    var box = document.createElement("div"), t = document.createElement("p"), b = document.createElement("button");
    box.className = "empty"; t.textContent = "This page couldn't load. " + msg;
    b.className = "btn pri"; b.textContent = "Try again"; b.onclick = refresh;
    box.appendChild(t); box.appendChild(b); document.getElementById("panel").appendChild(box);
  }
  addEventListener("error", function (e) { if (e.message) failed(e.message.replace(/^Uncaught /, "")); });
  addEventListener("unhandledrejection", function (e) { failed(String((e.reason && e.reason.message) || e.reason || "Unknown error")); });
})();
