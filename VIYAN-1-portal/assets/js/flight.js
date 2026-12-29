// Telemetry helpers with no page code: packet check, CSV reading, flight analysis and the calculators.
import { FIELDS, STATES } from "./hub-data.js";

const isNum = v => /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(v);
export function splitLine(l) { // commas, with optional "quoted" values
  const out = []; let cur = "", q = false;
  for (let i = 0; i < l.length; i++) { const c = l[i]; if (c === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (c === "," && !q) { out.push(cur.trim()); cur = ""; } else cur += c; }
  out.push(cur.trim()); return out;
}
export function checkField([, , type, min, max], v) {
  if (type === "any") return "";
  if (v === undefined || v === "") return "Missing";
  if (type === "num" || type === "int") {
    if (!isNum(v)) return "Not a number"; if (type === "int" && !/^\d+$/.test(v)) return "Must be a whole number";
    return +v < min || +v > max ? `Outside ${min} to ${max}` : "";
  }
  if (type === "time") return /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?$/.test(v) ? "" : "Use HH:MM:SS";
  if (type === "vec3") { const p = v.split(";"); return p.length === 3 && p.every(x => isNum(x.trim())) ? "" : "Use x;y;z"; }
  if (type === "state") return STATES.includes(v) ? "" : "Unknown state name";
  return "";
}
export function checkPacket(line) {
  const v = splitLine(line.trim());
  const rows = FIELDS.map((f, i) => ({ name: f[1], value: v[i] ?? "", error: checkField(f, v[i]) }));
  const extra = Math.max(0, v.length - FIELDS.length);
  return { rows, extra, count: v.length, ok: rows.every(r => !r.error) };
}

const HEAD = { team: /team/, time: /^(mission.?)?time|since|elapsed|uptime/, count: /count/, galt: /gnss.*alt|gps.*alt/, alt: /alt/, press: /press/, temp: /temp/, volt: /volt|batt/, gtime: /gnss.*time|gps.*time|utc/, lat: /lat/, lon: /lon/, sats: /sat/, acc: /acc/, gyro: /gyro|spin/, state: /state/ };
export function readCSV(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(l => l.trim()); if (!lines.length) throw new Error("The file is empty");
  const first = splitLine(lines[0]); let map = {}, body = lines;
  const header = first.length > 1 && !first.some(isNum);
  if (header) {
    body = lines.slice(1); const used = new Set();
    for (const k of ["gtime", "galt", "team", "count", "time", "alt", "press", "temp", "volt", "lat", "lon", "sats", "acc", "gyro", "state"]) { const i = first.findIndex((h, j) => !used.has(j) && HEAD[k].test(h.toLowerCase())); if (i >= 0) { map[k] = i; used.add(i); } }
  } else FIELDS.forEach((f, i) => { map[f[0]] = i; });
  if (map.time === undefined || map.alt === undefined) throw new Error("Couldn't find the time and altitude columns");
  const rows = []; let bad = 0;
  for (const l of body) {
    const v = splitLine(l), r = {}; for (const k in map) { const x = v[map[k]]; r[k] = ["team", "gtime", "acc", "state"].includes(k) ? x || "" : isNum(x ?? "") ? +x : NaN; }
    if (Number.isFinite(r.time) && Number.isFinite(r.alt)) rows.push(r); else bad++;
  }
  if (rows.length < 2) throw new Error("No usable telemetry rows found");
  rows.sort((a, b) => a.time - b.time); return { rows, bad };
}
// Straight-line fit of altitude against time: negative slope = falling
function slope(r) {
  if (r.length < 3) return NaN; const n = r.length, mt = r.reduce((a, x) => a + x.time, 0) / n, ma = r.reduce((a, x) => a + x.alt, 0) / n;
  const d = r.reduce((a, x) => a + (x.time - mt) ** 2, 0); return d ? r.reduce((a, x) => a + (x.time - mt) * (x.alt - ma), 0) / d : NaN;
}
export function analyse(rows) {
  const peak = rows.reduce((a, b) => b.alt > a.alt ? b : a), after = rows.filter(r => r.time >= peak.time);
  const open = rows.find(r => r.state === "AEROBRAKE_RELEASE"), land = after.find(r => r.state === "IMPACT") || after.find(r => r.alt <= 5) || after.at(-1);
  const split = open ? open.time : (after.find(r => r.alt <= 600) || {}).time;
  const s1 = split === undefined || peak.alt < 600 && !open ? [] : after.filter(r => r.time <= split && r.alt < peak.alt - 10);
  // skip the first 3 s after opening while the parachute fills
  const s2 = split === undefined || peak.alt < 600 && !open ? [] : after.filter(r => r.time >= split + 3 && r.time <= land.time && r.alt > 5);
  let sent = 0, got = 0; const seen = new Set(); let lo = null, hi = null;
  const close = () => { if (lo !== null) { sent += hi - lo + 1; got += seen.size; } seen.clear(); lo = hi = null; };
  for (const r of rows) { if (!Number.isFinite(r.count)) continue; if (hi !== null && r.count < hi - 50) close(); seen.add(r.count); lo = lo === null ? r.count : Math.min(lo, r.count); hi = hi === null ? r.count : Math.max(hi, r.count); }
  close();
  const volts = rows.map(r => r.volt).filter(Number.isFinite), pos = rows.filter(r => Number.isFinite(r.lat) && Number.isFinite(r.lon) && (r.lat || r.lon)).at(-1);
  return { peak, open, land, v1: -slope(s1), v2: -slope(s2), loss: sent ? (sent - got) / sent * 100 : NaN, missing: sent - got, sent, vmin: volts.length ? Math.min(...volts) : NaN, pos, duration: rows.at(-1).time - rows[0].time };
}

export const calc = {
  chute: ({ m, v, cd, rho }) => { const A = 2 * m * 9.81 / (rho * cd * v * v); return { area: A, dia: Math.sqrt(4 * A / Math.PI) }; },
  descent: ({ h, open, v1, v2, wind }) => { const t1 = Math.max(0, h - open) / v1, t2 = Math.min(h, open) / v2; return { t1, t2, total: t1 + t2, drift: (t1 + t2) * wind }; },
  altitude: ({ p, p0 }) => 44330 * (1 - Math.pow(p / p0, 0.1903)),
  battery: ({ w, h, margin }) => w * h * (1 + margin / 100),
  link: ({ km, mhz, tx, gt, gr, loss, sens }) => { const fspl = 20 * Math.log10(km) + 20 * Math.log10(mhz) + 32.44, rx = tx + gt + gr - loss - fspl; return { fspl, rx, margin: rx - sens }; },
  gyro: ({ g, r, rpm }) => ({ H: .5 * g / 1000 * (r / 1000) ** 2 * rpm * 2 * Math.PI / 60, dps: rpm * 6 }),
};
