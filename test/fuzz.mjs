// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// Feeds the forecast maths thousands of broken, extreme and gappy inputs: node test/fuzz.mjs
import * as K from "../site/js/core.js";
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648), pick = (a) => a[Math.floor(rnd() * a.length)];
const problems = new Map(), note = (k, x) => problems.set(k, [(problems.get(k) || [0])[0] + 1, x]);
const finite = (o, path = "") => { if (typeof o === "number") { if (!Number.isFinite(o)) note("not a number: " + path.replace(/\d+/g, "#"), o); } else if (o && typeof o === "object") for (const k in o) finite(o[k], path + "." + k); };
const H = 3600, day = 86400;
for (let r = 0; r < 6000; r++) {
  K.setLang(pick(["en", "pl"]));
  const now = Date.UTC(2026, Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28), Math.floor(rnd() * 24), Math.floor(rnd() * 60)), off = pick([0, 3600, 7200, -36000, 20700, 46800]), back = pick([0, 1, 5, 5, 5]), len = pick([1, 5, 24, 120, 360, 360, 360]);
  const t0 = (Math.floor((now / 1000 + off) / day) - back) * day - off, time = Array.from({ length: len }, (_, i) => t0 + i * H), holes = pick([0, 0, 0.1, 0.9]), wild = rnd() < 0.15;
  const col = (lo, hi) => time.map(() => (rnd() < holes ? null : wild ? pick([lo - 50, hi * 10, 0, hi]) : lo + rnd() * (hi - lo)));
  const h = { time, snowfall: col(0, 3), rain: col(0, 2), showers: col(0, 1), temperature_2m: col(-30, 15), freezing_level_height: col(0, 4000), wind_speed_10m: col(0, 90), wind_gusts_10m: col(0, 160), wind_direction_10m: col(0, 360), weather_code: time.map(() => pick([0, 1, 3, 45, 61, 73, 86, 95, null])), snow_depth: col(0, 4), precipitation_probability: col(0, 100) };
  if (rnd() < 0.2) delete h[pick(Object.keys(h).filter((k) => k !== "time"))];
  const elev = pick([0, 50, 300, 1800, 4800, 8000]), p = { ...pick(K.PLACES), elev };
  let f, pack, hist;
  try {
    const c = K.compactForecast({ hourly: h, utc_offset_seconds: off }, elev); finite(c, "compact"); if (!c.T.length) continue;
    f = K.readForecast(c, now, now); hist = K.compactHistory({ daily: { time: Array.from({ length: 61 }, (_, i) => t0 - (60 - i) * day), snowfall_sum: Array.from({ length: 61 }, () => pick([0, 0, 5, 40, null])), rain_sum: Array.from({ length: 61 }, () => pick([0, 0, 1, 30, null])), temperature_2m_max: Array.from({ length: 61 }, () => pick([-10, -3, 3, 12, null])), temperature_2m_min: Array.from({ length: 61 }, () => pick([-20, -8, -1, 4, null])), wind_gusts_10m_max: Array.from({ length: 61 }, () => pick([5, 30, 80, null])), sunshine_duration: Array.from({ length: 61 }, () => pick([0, 30000, null])) }, hourly: { time, snow_depth: h.snow_depth || [] } });
    if (!f) continue; finite(f, "read");
    if (f.next24 > f.next72 + 0.01) note("24 h over 72 h", [f.next24, f.next72]);
    if (f.days[0].n !== Math.floor((now / 1000 + off) / day)) note("first day isn't today", f.days[0].n);
    if (Object.entries(f).some(([k, v]) => v < 0 && k !== "depth72" && k !== "warm") && !wild) note("negative amount", JSON.stringify(f).slice(0, 100));
    pack = K.snowpack(hist, f.depth, now); finite(pack, "pack");
    if (pack && pack.layers.length) { const s = pack.layers.reduce((a, l) => a + l.cm, 0); if (f.depth != null && f.depth >= 1 && Math.abs(s - f.depth) > 1) note("layers don't add up to the depth", [s, f.depth]); if (pack.layers.some((l) => !(l.cm > 0))) note("empty layer", pack.layers.map((l) => l.cm)); if (pack.layers.length > 12) note("too many layers", pack.layers.length); }
    const text = JSON.stringify([K.signs(f, pack), K.readyToSki(p, f), K.freetouring(p, f, null), pack, f.days.map((d) => [K.dayAlerts(d), K.dayName(d), K.shortDate(d)])]); const m = text.match(/undefined|NaN|Infinity|\[object/); if (m) note("text shows " + m[0], text.slice(Math.max(0, m.index - 70), m.index + 20));
    K.agreement(K.compactModels({ hourly: { time, precipitation_icon_seamless: h.rain || [], precipitation_gfs_seamless: h.showers || [] } }, elev, now / 1000)); finite(K.compactGrid({ hourly: { time, precipitation: h.rain || [], freezing_level_height: h.freezing_level_height }, elevation: elev }), "grid");
  } catch (e) { note("crash: " + e.message, e.stack.split("\n")[1]); }
}
for (const [a, b] of [[90, 0], [-90, 180], [49.2, 19.9], [0, -180], [78, 15]]) { const h = K.herePlace(a, b, 500); if (!K.service(h).tel) note("no rescue number", [a, b]); }
if (problems.size) { for (const [k, [n, x]] of problems) console.log(`${n}× ${k}`, x); process.exit(1); }
console.log("fuzz: 6000 forecasts, no problems");
