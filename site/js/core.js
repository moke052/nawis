// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// Nawis core: places, forecast maths and snow ratings.
// Shared by the app (in the browser) and the update job (scripts/fetch-data.mjs).

let LANG = "en";
export const setLang = (l) => { LANG = l === "pl" ? "pl" : "en"; };
export const lang = () => LANG;
export const T = (en, pl) => (LANG === "pl" ? pl : en);

// ---------- places ----------
// eaws = exact avalanche micro-regions (names: regions.avalanches.org).
// PL-01 Karkonosze, PL-02 Babia Góra, PL-03 Bieszczady, PL-12-01 High Tatras, PL-12-02 Western Tatras.
// teryt = Polish county codes used by IMGW warnings.
const TPN = ["Tatra National Park: ski touring only on designated routes; check TPN announcements for closures.", "TPN: skitury tylko na wyznaczonych szlakach; sprawdź komunikaty o zamknięciach."];
const R = (id, name, region, lat, lon, elev, season, eaws = [], teryt = []) => ({ id, name, region, lat, lon, elev, season, eaws, teryt, kind: "resort" });
const S = (id, name, region, group, lat, lon, elev, eaws, teryt, note) => ({ id, name, region, group, lat, lon, elev, eaws, teryt, note, kind: "touring" });
export const PLACES = [
  R("kasprowy", "Kasprowy Wierch", ["Zakopane, Poland", "Zakopane"], 49.2320, 19.9817, 1900, ["12-10", "04-30"], ["PL-12-01", "PL-12-02"], ["1217"]),
  R("bialka", "Białka Tatrzańska", ["Kotelnica, Poland", "Kotelnica"], 49.4019, 20.1047, 880, ["12-01", "04-06"], [], ["1217"]),
  R("szczyrk", "Szczyrk", ["Skrzyczne, Poland", "Skrzyczne"], 49.6847, 19.0300, 1200, ["12-05", "04-06"], [], ["2402"]),
  R("jasna", "Jasná", ["Chopok, Slovakia", "Chopok, Słowacja"], 48.9436, 19.5925, 1700, ["12-05", "04-26"], ["SK-05"]),
  R("stanton", "St. Anton", ["Arlberg, Austria", "Arlberg, Austria"], 47.1450, 10.2450, 2300, ["12-05", "04-26"], ["AT-07-07", "AT-07-10"]),
  R("valthorens", "Val Thorens", ["Savoie, France", "Sabaudia, Francja"], 45.2979, 6.5800, 2600, ["11-22", "05-08"], ["FR-10"]),
  S("t-gasienicowa", "Hala Gąsienicowa", ["Tatras (Karb, Kościelec)", "Tatry (Karb, Kościelec)"], "tatry", 49.2436, 20.0062, 1800, ["PL-12-01"], ["1217"], TPN),
  S("t-5stawow", "Dolina Pięciu Stawów", ["Tatras (Szpiglasowa)", "Tatry (Szpiglasowa)"], "tatry", 49.2140, 20.0480, 1850, ["PL-12-01"], ["1217"], TPN),
  S("t-kondracka", "Kopa Kondracka", ["Tatras (Hala Kondratowa)", "Tatry (Hala Kondratowa)"], "tatry", 49.2335, 19.9370, 1800, ["PL-12-02"], ["1217"], TPN),
  S("t-wolowiec", "Rakoń & Wołowiec", ["Tatras (Dolina Chochołowska)", "Tatry (Dolina Chochołowska)"], "tatry", 49.2060, 19.7640, 1800, ["PL-12-02"], ["1217"], TPN),
  S("t-babia", "Babia Góra", ["Beskid Żywiecki", "Beskid Żywiecki"], "beskidy", 49.5731, 19.5294, 1600, ["PL-02"], ["1215", "2417"], ["Babia Góra National Park: stay on marked routes. The summit ridge is very exposed to wind and icing.", "Babiogórski PN: tylko wyznaczone szlaki. Grań szczytowa bardzo wystawiona na wiatr i oblodzenie."]),
  S("t-pilsko", "Pilsko", ["Beskid Żywiecki (Korbielów)", "Beskid Żywiecki (Korbielów)"], "beskidy", 49.5431, 19.3200, 1450, [], ["2417"], ["The open summit dome gets wind-scoured.", "Odkryta kopuła szczytowa bywa wywiana."]),
  S("t-turbacz", "Turbacz", ["Gorce", "Gorce"], "beskidy", 49.5431, 20.1114, 1250, [], ["1211", "1207"], ["Gentle forest and meadow touring; needs a good snow year below about 1000 m.", "Łagodne tury przez las i polany; poniżej ok. 1000 m potrzeba śnieżnej zimy."]),
  S("t-wetlinska", "Połonina Wetlińska", ["Bieszczady", "Bieszczady"], "bieszczady", 49.1528, 22.5469, 1200, ["PL-03"], ["1801", "1821"], ["Bieszczady National Park: marked trails only. Strong wind and poor visibility are common.", "Bieszczadzki PN: tylko znakowane szlaki. Częsty silny wiatr i słaba widoczność."]),
  S("t-tarnica", "Tarnica & Halicz", ["Bieszczady", "Bieszczady"], "bieszczady", 49.0750, 22.7264, 1300, ["PL-03"], ["1801"], ["Bieszczady National Park: marked trails only. Long approach from Wołosate.", "Bieszczadzki PN: tylko znakowane szlaki. Długie podejście z Wołosatego."]),
  S("t-sniezka", "Śnieżka & Kocioł Łomniczki", ["Karkonosze", "Karkonosze"], "karkonosze", 50.7361, 15.7397, 1450, ["PL-01"], ["0206"], ["Karkonosze National Park: stay on marked routes. Kocioł Łomniczki is serious avalanche terrain.", "Karkonoski PN: tylko wyznaczone szlaki. Kocioł Łomniczki to poważny teren lawinowy."]),
  S("t-kotly", "Śnieżne Kotły", ["Karkonosze (Szrenica)", "Karkonosze (Szrenica)"], "karkonosze", 50.7769, 15.5592, 1400, ["PL-01"], ["0206"], ["The cirques are avalanche terrain; stay on the ridge in bad conditions.", "Kotły to teren lawinowy; w złych warunkach trzymaj się grani."]),
];
PLACES.forEach((p) => { if (!p.group) p.group = p.id === "kasprowy" || p.id === "bialka" ? "tatry" : p.id === "szczyrk" ? "beskidy" : "abroad"; });
export const GROUPS = { tatry: ["Tatras", "Tatry"], beskidy: ["Beskidy & Gorce", "Beskidy i Gorce"], bieszczady: ["Bieszczady", "Bieszczady"], karkonosze: ["Karkonosze", "Karkonosze"], abroad: ["Slovakia & Alps", "Słowacja i Alpy"], custom: ["Your places", "Twoje miejsca"] };
export const DEFAULT_SEASON = ["12-10", "04-10"];
export const pick = (pair) => (Array.isArray(pair) ? T(pair[0], pair[1]) : pair || "");

export const STATIONS = [
  { name: "Kasprowy Wierch", lat: 49.2325, lon: 19.9818, elev: 1991 }, { name: "Zakopane", lat: 49.2944, lon: 19.9603, elev: 855 },
  { name: "Śnieżka", lat: 50.7361, lon: 15.7397, elev: 1603 }, { name: "Jelenia Góra", lat: 50.9003, lon: 15.7889, elev: 342 },
  { name: "Lesko", lat: 49.4667, lon: 22.3417, elev: 420 }, { name: "Krosno", lat: 49.7069, lon: 21.7697, elev: 331 },
  { name: "Bielsko Biała", lat: 49.8069, lon: 19.0003, elev: 396 }, { name: "Nowy Sącz", lat: 49.6272, lon: 20.6886, elev: 292 },
];
export const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").replace(/[^a-z]/g, "");
/** Lower case without accents, words kept apart, for searching: "Białka Tatrzańska" → "bialka tatrzanska". */
export const fold = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").replace(/ø/g, "o").replace(/đ|ð/g, "d").replace(/ß/g, "ss").replace(/æ/g, "ae").replace(/œ/g, "oe").replace(/ı/g, "i").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export function km(a, b) {
  const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

// ---------- Open-Meteo queries ----------
export const HOURLY = ["snowfall", "rain", "showers", "temperature_2m", "freezing_level_height", "wind_speed_10m", "wind_gusts_10m", "weather_code", "snow_depth", "precipitation_probability", "wind_direction_10m"];
const API = "https://api.open-meteo.com/v1/forecast";
const where = (list) => `?latitude=${list.map((p) => p.lat).join(",")}&longitude=${list.map((p) => p.lon).join(",")}` + (list[0].elev != null ? `&elevation=${list.map((p) => Math.round(p.elev)).join(",")}` : "");
const TIME = "&timezone=auto&timeformat=unixtime";
export const forecastURL = (l) => `${API}${where(l)}&hourly=${HOURLY.join(",")}&forecast_days=10&past_days=5${TIME}`;
export const historyURL = (l) => `${API}${where(l)}&daily=snowfall_sum,rain_sum,temperature_2m_max,temperature_2m_min,wind_gusts_10m_max,sunshine_duration&hourly=snow_depth&past_days=60&forecast_days=1${TIME}`;
export const MODELS = ["ecmwf_ifs025", "icon_seamless", "gfs_seamless"];
export const modelsURL = (l) => `${API}${where(l)}&hourly=precipitation,temperature_2m,freezing_level_height&models=${MODELS.join(",")}&forecast_days=6${TIME}`;
export const gridURL = (l) => `${API}${where(l)}&hourly=precipitation,freezing_level_height,temperature_2m&forecast_days=8${TIME}`;

const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
const r0 = (v) => (v == null ? null : Math.round(v));

/** Share of precipitation that falls as snow at a height: none 450 m below the 0° level, all 150 m below it. */
export const snowShare = (elev, freeze) => Math.max(0, Math.min(1, (elev - (freeze - 450)) / 300));
const freezeOf = (fl, temp, elev) => (fl != null ? fl : temp != null ? Math.max(0, elev + temp / 0.0065) : null);

/** Open-Meteo answer → compact columns (same shape as in data/latest.json). */
export function compactForecast(j, elev) {
  const h = j.hourly, n = h.time.length, at = (k, i) => (h[k] && h[k][i] != null ? h[k][i] : null);
  const o = { e: Math.round(elev), off: j.utc_offset_seconds || 0, t0: h.time[0], s: [], r: [], T: [], F: [], w: [], g: [], c: [], d: [], p: [], q: [] };
  for (let i = 0; i < n; i++) {
    const temp = at("temperature_2m", i), fl = freezeOf(at("freezing_level_height", i), temp, elev);
    const s0 = at("snowfall", i) || 0, share = fl == null ? 1 : snowShare(elev, fl);
    // The model splits rain and snow for its own, usually lower, ground. Add all the water up and split it again for this height.
    const water = Math.max(0, s0 / 0.7 + (at("rain", i) || 0) + (at("showers", i) || 0)); // 10 mm water = 7 cm snow
    o.s.push(r1(water * 0.7 * share)); o.r.push(r1(water * (1 - share)));
    o.T.push(r0(temp)); o.F.push(fl == null ? null : Math.round(fl / 50) * 50);
    o.w.push(r0(at("wind_speed_10m", i))); o.g.push(r0(at("wind_gusts_10m", i)));
    o.c.push(at("weather_code", i)); o.p.push(at("precipitation_probability", i));
    const dir = at("wind_direction_10m", i); o.q.push(dir == null ? null : Math.round(dir / 45) % 8); // where the wind comes from, 0 = north
    const d = at("snow_depth", i); o.d.push(d == null ? null : Math.round(d * 100));
  }
  // Drop trailing hours the model doesn't cover.
  while (o.T.length && o.T[o.T.length - 1] == null) ["s", "r", "T", "F", "w", "g", "c", "d", "p", "q"].forEach((k) => o[k].pop());
  return o;
}

export function compactHistory(j) {
  const d = j.daily, h = j.hourly || { time: [], snow_depth: [] };
  return d.time.map((t, i) => {
    let m = null;
    h.time.forEach((ht, k) => { if (ht >= t && ht < t + 86400 && h.snow_depth[k] != null) m = Math.max(m || 0, h.snow_depth[k] * 100); });
    return [t, r1(d.snowfall_sum[i]), r1(d.rain_sum[i]), r1(d.temperature_2m_max[i]), r1(d.temperature_2m_min[i]), r0(d.wind_gusts_10m_max[i]), r0(((d.sunshine_duration || [])[i] || 0) / 3600), r0(m)];
  });
}

/** Snow in the next 5 days from each weather model, for the "do the models agree?" line. */
export function compactModels(j, elev, now = Date.now() / 1000) {
  const h = j.hourly, out = {};
  MODELS.forEach((m) => {
    const S = h[`precipitation_${m}`], Tm = h[`temperature_2m_${m}`] || [], F = h[`freezing_level_height_${m}`] || [];
    if (!S) return;
    let sum = 0, have = 0, want = 0;
    h.time.forEach((t, i) => {
      if (t < now - 3600 || t >= now + 5 * 86400) return;
      want++;
      if (S[i] == null) return;
      have++;
      const fl = freezeOf(F[i], Tm[i], elev);
      sum += S[i] * 0.7 * (fl == null ? 1 : snowShare(elev, fl));
    });
    if (want && have / want > 0.9) out[m] = r1(sum);
  });
  return out;
}

/** Lowest and highest model for each full local day: { day number: [low, high] }. Draws the hatched range in the chart. */
export function compactModelDays(j, elev) {
  const h = j.hourly, off = j.utc_offset_seconds || 0, per = {};
  MODELS.forEach((m) => {
    const S = h[`precipitation_${m}`], Tm = h[`temperature_2m_${m}`] || [], F = h[`freezing_level_height_${m}`] || []; if (!S) return;
    const day = {};
    h.time.forEach((t, i) => { if (S[i] == null) return; const n = Math.floor((t + off) / 86400), fl = freezeOf(F[i], Tm[i], elev), d = (day[n] ||= [0, 0]); d[0] += S[i] * 0.7 * (fl == null ? 1 : snowShare(elev, fl)); d[1]++; });
    Object.entries(day).forEach(([n, [sum, hours]]) => { if (hours >= 23) (per[n] ||= []).push(sum); });
  });
  return Object.fromEntries(Object.entries(per).filter(([, v]) => v.length > 1).map(([n, v]) => [n, [r1(Math.min(...v)), r1(Math.max(...v))]]));
}

export const GRID_STEP = 0.15;
/** Forecast points around a place for the snow map. */
export function gridKeysFor(p, r = 2) {
  const i = Math.round(p.lat / GRID_STEP), j = Math.round(p.lon / GRID_STEP), keys = [];
  for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) keys.push(`${i + a}:${j + b}`);
  return keys;
}
export const gridPoint = (k) => { const [i, j] = k.split(":").map(Number); return { lat: +(i * GRID_STEP).toFixed(3), lon: +(j * GRID_STEP).toFixed(3) }; };
/** Only wet hours: [unix hour, mm, freezing level]. */
export function compactGrid(j) {
  const h = j.hourly, el = j.elevation || 0, rows = [];
  h.time.forEach((t, i) => {
    const p = h.precipitation[i]; if (!p || p < 0.05) return;
    const fl = freezeOf(h.freezing_level_height && h.freezing_level_height[i], h.temperature_2m && h.temperature_2m[i], el);
    if (fl != null) rows.push([t / 3600, r1(p), Math.round(fl / 50) * 50]);
  });
  return { off: j.utc_offset_seconds || 0, h: rows };
}

// ---------- reading a forecast ----------
/** `base`: bottom of the slopes, if known; then snow is worked out for the bottom, middle and top. */
export function readForecast(c, at, now = Date.now(), base = null) {
  const nowS = now / 1000, n = c.T.length, days = [];
  let cur = null, next24 = 0, next72 = 0, next120 = 0, past72 = 0, last24 = 0, idx = -1, wx = 0, wy = 0, blow = 0, rain24 = 0, warm = null;
  const heights = (base != null && base < c.e - 100 ? [base, (base + c.e) / 2, c.e].map((h) => Math.round(h / 10) * 10) : [600, 300, 0].map((d) => Math.round((c.e - d) / 50) * 50)).filter((h) => h > 0).map((h) => ({ h, next: 0, past: 0 }));
  const hours = [];
  for (let i = 0; i < n; i++) {
    const t = c.t0 + i * 3600, dayN = Math.floor((t + c.off) / 86400), hr = ((t + c.off) % 86400) / 3600;
    if (!cur || cur.n !== dayN) { cur = { n: dayN, t: dayN * 86400 - c.off, off: c.off, snow: 0, rain: 0, tMax: null, tMin: null, wind: 0, gust: 0, pop: 0, code: 0, fl: [], len: 0 }; days.push(cur); }
    const v = { s: c.s[i] || 0, r: c.r[i] || 0, T: c.T[i], F: c.F[i], w: c.w[i] || 0, g: c.g[i] || 0, c: c.c[i] ?? 3, p: c.p[i] || 0 };
    cur.len++; cur.snow += v.s; cur.rain += v.r;
    if (v.T != null) { cur.tMax = cur.tMax == null ? v.T : Math.max(cur.tMax, v.T); cur.tMin = cur.tMin == null ? v.T : Math.min(cur.tMin, v.T); }
    cur.wind = Math.max(cur.wind, v.w); cur.gust = Math.max(cur.gust, v.g); cur.pop = Math.max(cur.pop, v.p);
    if (hr >= 8 && hr <= 17) { cur.code = Math.max(cur.code, v.c); if (v.F != null) cur.fl.push(v.F); }
    if (t <= nowS && t + 3600 > nowS) idx = i;
    if (t + 3600 > nowS && t < nowS + 86400) next24 += v.s;
    if (t + 3600 > nowS && t < nowS + 3 * 86400) next72 += v.s;
    if (t + 3600 > nowS && t < nowS + 5 * 86400) next120 += v.s;
    if (t + 3600 <= nowS && t >= nowS - 86400) last24 += v.s;
    if (t + 3600 <= nowS && t >= nowS - 3 * 86400) past72 += v.s;
    // Same rain and snow, split again for lower ground: 10 mm of water = 7 cm of snow.
    if (v.F != null && t >= nowS - 3 * 86400 && t < nowS + 3 * 86400) heights.forEach((x) => { x[t + 3600 > nowS ? "next" : "past"] += (v.s / 0.7 + v.r) * 0.7 * snowShare(x.h, v.F); });
    if (t >= nowS - 86400 && t < nowS + 86400) { blow = Math.max(blow, v.g); const q = c.q && c.q[i]; if (q != null && v.g >= 40) { wx += v.g * Math.sin(q * Math.PI / 4); wy += v.g * Math.cos(q * Math.PI / 4); } }
    if (t + 3600 > nowS && t < nowS + 86400) { rain24 += v.r; if (v.T != null) warm = warm == null ? v.T : Math.max(warm, v.T); }
    if (t + 3600 > nowS && t < nowS + 48 * 3600) hours.push({ t, hr, day: dayN, off: c.off, snow: v.s, rain: v.r, temp: v.T, gust: v.g, wind: v.w, code: v.c, freeze: v.F, snowLevel: v.F == null ? null : Math.max(0, v.F - 300) });
  }
  if (idx < 0 || !hours.length) return null; // older than the forecast itself: never show old days as "today"
  days.forEach((d) => { d.freeze = d.fl.length ? d.fl.reduce((a, b) => a + b, 0) / d.fl.length : null; });
  const today = Math.floor((nowS + c.off) / 86400), k = days.findIndex((d) => d.n === today);
  const ahead = days.slice(k, k + 10).filter((d, i) => i === 0 || d.len >= 12), prev5 = days.slice(Math.max(0, k - 5), k), sum = (a) => a.reduce((x, d) => x + d.snow, 0);
  return { at, elev: c.e, days: ahead, prev5, hours, now: hours[0], depth: c.d[idx], depth72: idx >= 72 && c.d[idx] != null && c.d[idx - 72] != null ? c.d[idx] - c.d[idx - 72] : null, heights, blow, rain24, warm, windFrom: wx || wy ? (Math.round(Math.atan2(wx, wy) / (Math.PI / 4)) + 8) % 8 : null, next24, last24, past72,
    prev5Sum: sum(prev5), next72, next120, next5: sum(ahead.slice(0, 5)), next6_10: sum(ahead.slice(5)) };
}

/** `main`: the forecast shown on screen. It can come from yet another, finer model, so it counts too. */
export function agreement(models, main) {
  const v = Object.values(models || {}); if (v.length < 2) return null; if (main != null) v.push(main);
  const lo = Math.min(...v), hi = Math.max(...v), d = hi - lo;
  const level = d <= 3 || d <= hi * 0.35 ? "good" : d <= 8 || d <= hi * 0.6 ? "fair" : "poor";
  return { lo, hi, n: v.length, level };
}

// ---------- formatting ----------
export const cm = (v) => (v == null ? "—" : v < 0.05 ? "0 cm" : v < 1 ? `${T(v.toFixed(1), v.toFixed(1).replace(".", ","))} cm` : `${Math.round(v)} cm`);
export const deg = (v) => (v == null ? "—" : `${Math.round(v)}°`);
const D = { en: [["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]], pl: [["nd", "pn", "wt", "śr", "cz", "pt", "sb"], ["niedziela", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota"]] };
const MON = { en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], pl: ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"] };
const local = (d) => new Date((d.t + d.off) * 1000);
/** A forecast entry that is whole enough to read. */
export const goodSpot = (s) => !!s && Number.isFinite(s.t0) && Number.isFinite(s.at) && Number.isFinite(s.e) && ["s", "r", "T", "F", "w", "g", "c", "d", "p"].every((k) => Array.isArray(s[k]) && s[k].length === s.T.length);
export const dayName = (d, long) => D[LANG][long ? 1 : 0][local(d).getUTCDay()];
export const dayNum = (d) => local(d).getUTCDate();
export const shortDate = (d) => `${dayNum(d)} ${MON[LANG][local(d).getUTCMonth()]}`;
export const seasonDate = (s) => { const [m, d] = s.split("-").map(Number); return `${d} ${MON[LANG][m - 1]}`; };
/** "14 h ago" – plus how worried to be about it. */
export function age(at, now = Date.now()) {
  const m = Math.max(0, Math.round((now - at) / 60000)), h = Math.round(m / 60);
  const text = m < 2 ? T("just now", "przed chwilą") : m < 90 ? T(`${m} min ago`, `${m} min temu`) : h < 48 ? T(`${h} h ago`, `${h} godz. temu`) : T(`${Math.round(h / 24)} days ago`, `${Math.round(h / 24)} dni temu`);
  return { text, level: h < 12 ? "ok" : h < 36 ? "old" : "bad" };
}
export function weather(code) {
  if (code === 0) return T("Clear", "Bezchmurnie");
  if (code <= 2) return T("Partly cloudy", "Częściowe zachmurzenie");
  if (code === 3) return T("Overcast", "Pochmurno");
  if (code <= 48) return T("Fog", "Mgła");
  if (code <= 57) return T("Drizzle", "Mżawka");
  if (code <= 67) return T("Rain", "Deszcz");
  if (code <= 77 || code === 85 || code === 86) return T("Snow", "Śnieg");
  if (code <= 82) return T("Showers", "Przelotny deszcz");
  return T("Thunderstorm", "Burza");
}

// ---------- status ----------
export const isTouring = (p) => p.kind === "touring";
export function isOpen(p, now = new Date()) {
  if (isTouring(p)) return false;
  if (p.status === "open") return true;
  if (p.status === "closed") return false;
  const [o, c] = p.season || DEFAULT_SEASON, x = `${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return o <= c ? x >= o && x <= c : x >= o || x <= c;
}
export function openText(p) {
  const [o, c] = p.season || DEFAULT_SEASON;
  if (p.status === "open") return T("Open (set by you)", "Otwarte (ustawione przez Ciebie)");
  if (p.status === "closed") return T("Closed (set by you)", "Zamknięte (ustawione przez Ciebie)");
  return isOpen(p) ? T(`Typical season until ${seasonDate(c)}; check the resort's site`, `Typowy sezon do ${seasonDate(c)}; sprawdź stronę ośrodka`) : T(`Usually opens around ${seasonDate(o)}`, `Zwykle otwiera się ok. ${seasonDate(o)}`);
}
export function readyToSki(p, f) {
  const d = f.depth || 0, m = `${Math.round(p.elev)} m`;
  if (isTouring(p)) {
    if (d >= 40) return { level: "good", short: T("Good base", "Dobry podkład"), detail: T(`${cm(d)} of natural snow at ${m}: enough to tour.`, `${cm(d)} naturalnego śniegu na ${m}: wystarczy na turę.`) };
    if (d >= 15) return { level: "fair", short: T("Thin base", "Cienki podkład"), detail: T(`${cm(d)} of natural snow at ${m}. Fine on grass; watch for rocks and dwarf pine.`, `${cm(d)} naturalnego śniegu na ${m}. Na trawie OK; uważaj na kamienie i kosówkę.`) };
    return { level: "none", short: T("No base", "Brak podkładu"), detail: T(`Not enough natural snow at ${m} to tour (${cm(d)}).`, `Za mało naturalnego śniegu na ${m} (${cm(d)}).`) };
  }
  if (!isOpen(p)) return { level: "none", short: T("Closed", "Zamknięte"), detail: `${openText(p)}. ${T(`Natural snow: ${cm(d)}.`, `Naturalny śnieg: ${cm(d)}.`)}` };
  let res = d >= 30 ? { level: "good", short: T("Ready to ski", "Gotowe do jazdy"), detail: T(`${cm(d)} natural base at ${m}.`, `${cm(d)} naturalnego podkładu na ${m}.`) }
    : d >= 10 ? { level: "fair", short: T("Thin base", "Cienki podkład"), detail: T(`Only ${cm(d)} of natural snow; expect mostly man-made pistes.`, `Tylko ${cm(d)} naturalnego śniegu; głównie sztucznie naśnieżane trasy.`) }
      : { level: "fair", short: T("Pistes only", "Tylko trasy"), detail: T("Little natural snow here; only runs with snowmaking are likely open.", "Mało naturalnego śniegu; prawdopodobnie działają tylko naśnieżane trasy.") };
  const t = f.days[0];
  if (t.freeze != null && t.freeze > p.elev + 200 && t.rain >= 1) { res.detail += T(" Rain likely today.", " Dziś prawdopodobny deszcz."); res.level = "fair"; }
  if (t.gust >= 70) { res.detail += T(` Gusts to ${t.gust} km/h today: upper lifts may close.`, ` Dziś porywy do ${t.gust} km/h: górne wyciągi mogą stać.`); res.level = "fair"; }
  res.detail += ` ${openText(p)}.`;
  return res;
}
export function freetouring(p, f, danger) {
  const d = f.depth || 0, fresh = f.past72 + f.next24, a = f.days[0], b = f.days[1] || a, gust = Math.max(a.gust, b.gust);
  let r;
  if (d < 30) r = { level: "poor", label: T("Poor", "Słabe"), detail: T(`Only ${cm(d)} of natural snow: too thin off-piste, rocks likely.`, `Tylko ${cm(d)} naturalnego śniegu: za cienko poza trasą, możliwe kamienie.`) };
  else if (gust >= 60) r = { level: "fair", label: T("Wind-affected", "Przewiane"), detail: T(`Gusts up to ${gust} km/h: expect crust and fresh wind slabs on lee slopes.`, `Porywy do ${gust} km/h: szreń i świeże deski śnieżne na zawietrznych.`) };
  else if (fresh >= 20) r = { level: "great", label: T("Deep fresh snow", "Dużo świeżego"), detail: T(`${cm(fresh)} of fresh snow on a ${cm(d)} base. A lot of new snow also raises avalanche danger.`, `${cm(fresh)} świeżego śniegu na podkładzie ${cm(d)}. Duży opad zwiększa też zagrożenie lawinowe.`) };
  else if (fresh >= 8) r = { level: "good", label: T("Good", "Dobre"), detail: T(`${cm(fresh)} of fresh snow on a ${cm(d)} base.`, `${cm(fresh)} świeżego śniegu na podkładzie ${cm(d)}.`) };
  else if (a.freeze != null && a.freeze > p.elev + 300) r = { level: "fair", label: T("Spring snow", "Firn"), detail: T("Freezing level is above you: go early and avoid wet afternoon slopes.", "Izoterma 0° powyżej: wyjdź wcześnie, unikaj mokrych stoków po południu.") };
  else r = { level: "fair", label: T("Fair", "Przeciętne"), detail: T(`${cm(d)} base but little recent snow: expect older or crusty snow.`, `Podkład ${cm(d)}, ale mało świeżego: stary lub zbity śnieg.`) };
  // Snow quality must never look like a safety rating.
  if (danger && danger.n >= 3) { if (r.level === "great" || r.level === "good") r.level = "fair"; r.detail = T(`Avalanche danger ${danger.n}. `, `Zagrożenie lawinowe ${danger.n}. `) + r.detail; }
  if (!danger) r.detail += T(" Avalanche danger isn't included here: read the official bulletin.", " Nie uwzględnia zagrożenia lawinowego: przeczytaj oficjalny komunikat.");
  if (!isTouring(p) && !isOpen(p)) r.detail += T(" Resort closed: no patrol or avalanche control, and winches may be running.", " Ośrodek zamknięty: brak ratowników i kontroli lawinowej, mogą pracować ratraki z wyciągarką.");
  return r;
}
export function dayKind(d) { return d.snow >= 1 && d.rain >= 1 ? "mixed" : d.snow >= 15 ? "powder" : d.snow >= 1 ? "snow" : d.rain >= 2 ? "rain" : "dry"; }
export function dayAlerts(d) {
  const a = [];
  if (d.snow >= 15) a.push(["powder", `${T("Powder", "Puch")} ${cm(d.snow)}`]);
  else if (d.snow >= 1 && d.rain >= 1) a.push(["mixed", T("Rain/snow mix", "Deszcz ze śniegiem")]);
  else if (d.rain >= 2 && d.snow < 1) a.push(["rain", `${T("Rain", "Deszcz")} ${Math.round(d.rain)} mm`]);
  if (d.gust >= 70) a.push(["wind", `${T("Gusts", "Porywy")} ${d.gust} km/h`]);
  return a;
}

// ---------- places found by searching ----------
const COUNTRY = { PL: "PL", SK: "SK", AT: "AT", FR: "FR" }, countryOf = (p) => (p.teryt && p.teryt.length ? "PL" : COUNTRY[((p.eaws || [])[0] || "").slice(0, 2)] || p.cc || null);
const names = {};
export const country = (cc) => { try { return (names[LANG] ||= new Intl.DisplayNames([LANG], { type: "region" })).of(cc); } catch { return cc || ""; } };
/** GeoNames types: a mountain, pass, valley or hut is touring ground, a town is a town, anything else (islands, stations) is left out. */
export const geoKind = (code) => (/^(PK|PKS|MT|MTS|PASS|GAP|RDGE|HLL|HLLS|VLC|SPUR|CRQ|CRQS|GLCR|VAL|VALS|UPLD|CLF|SLP|PLAT|HUT|HUTS)$/.test(code || "") ? "peak" : /^PPL/.test(code || "") ? "town" : null);
/** A place from the search, with its height and, close to a built-in place in the same country, that area's rescue service and warnings. */
export function foundPlace({ name, region, lat, lon, elev, base, top, kind, cc }) {
  const near = PLACES.map((p) => ({ p, d: km(p, { lat, lon }) })).filter((x) => countryOf(x.p) === cc).sort((a, b) => a.d - b.d)[0], close = near && near.d <= 25 ? near.p : null;
  return { id: `c${Math.round(lat * 1000)}_${Math.round(lon * 1000)}${kind === "resort" ? "r" : ""}`, name, region, lat, lon, elev: Math.round(elev), ...(base != null && { base, top }), season: lat < 0 ? ["06-15", "10-05"] : DEFAULT_SEASON, eaws: [], teryt: close ? close.teryt : [], near: close ? close.id : null, cc, kind, group: "custom" };
}
/** Resorts whose name or town has every typed word, best match first. Rows as in data/resorts.json: [name, other names, town, country, lat, lon, bottom, top, lifts]. */
export function findResorts(rows, hay, query, max = 8) {
  const q = fold(query), words = q.split(" ").filter(Boolean); if (!words.length) return [];
  const hits = []; hay.forEach((h, i) => { if (words.every((w) => h.includes(" " + w) || w.length > 3 && h.includes(w))) hits.push([h.startsWith(` ${q} |`) ? 0 : h.startsWith(" " + q) ? 1 : h.split(" | ")[0].includes(" " + words[0]) ? 2 : 3, -rows[i][8], i]); });
  return hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, max).map((x) => rows[x[2]]);
}
export const resortHay = (rows) => rows.map((r) => ` ${fold(r[0])} | ${fold(r[1])} | ${fold(r[2])}`);

// ---------- avalanche danger ----------
/** A forecast for where the phone is. The danger level is never guessed from a neighbouring place; only the rescue service is. */
export function herePlace(lat, lon, elev) {
  const la = Math.round(lat * 100) / 100, lo = Math.round(lon * 100) / 100, near = PLACES.map((p) => ({ p, d: km(p, { lat: la, lon: lo }) })).sort((a, b) => a.d - b.d)[0];
  return { id: "here", name: "", region: "", lat: la, lon: lo, elev: Math.max(0, Math.round(elev / 10) * 10), season: DEFAULT_SEASON, eaws: [], teryt: near.d <= 25 ? near.p.teryt : [], near: near.d <= 25 ? near.p.id : null, kind: "touring", group: "custom" };
}
export const DANGER = [null, ["Low", "Małe", "#7ED957", "#0B1424"], ["Moderate", "Umiarkowane", "#FFE14D", "#0B1424"], ["Considerable", "Znaczne", "#FF9A1F", "#0B1424"], ["High", "Duże", "#F03A3A", "#fff"], ["Very high", "Bardzo duże", "#8B0000", "#fff"]];
const dayFormat = {}; // making a formatter is slow, using one isn't
export const ymd = (ms, tz = "Europe/Warsaw") => (dayFormat[tz] ||= new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" })).format(new Date(ms));
/** Danger for a place. `today` is false when only yesterday's bulletin is available; older ones are never used. */
// Only services whose open licence is confirmed may be shown as a level: Tyrol (AT-07), CC BY 4.0,
// https://avalanche.report/more/open-data. That page says other EAWS members' bulletins are NOT covered,
// so Poland, Slovakia and France are links only. Add a region here once its service agrees in writing.
export const LICENSED = ["AT-07"];
export const licensed = (r) => LICENSED.some((x) => r === x || r.startsWith(x + "-"));
export function dangerFor(p, eaws, now = Date.now()) {
  if (!eaws || !(p.eaws || []).some(licensed)) return null;
  for (const [date, today] of [[ymd(now), true], [ymd(now - 86400000), false]]) {
    const day = eaws[date]; if (!day) continue;
    let n = 0, hi = 0, lo = 0;
    p.eaws.filter(licensed).forEach((r) => { const v = day[r]; if (v) { n = Math.max(n, v[0]); hi = Math.max(hi, v[1]); lo = Math.max(lo, v[2]); } });
    if (n >= 1 && n <= 5) { const [en, pl, color, fg] = DANGER[n]; return { n, hi, lo, name: T(en, pl), color, fg, date, today }; }
    if (today) return null; // today's file exists but has no rating here
  }
  return null;
}
/** Keep only the regions we use: { region: [max, high, low] }. */
export function compactRatings(json, regions) {
  const o = (json && json.maxDangerRatings) || {}, out = {};
  regions.forEach((r) => { if (o[r] > 0) out[r] = [o[r], o[`${r}:high`] || 0, o[`${r}:low`] || 0]; });
  return out;
}
/** Bulletin and mountain rescue for each area. Phone numbers checked 30 Dec 2026, see DATA-SOURCES.md. */
export function service(p) {
  // "My location" moves, so a level tapped in there is tied to the area, never carried to another one.
  const own = p.id === "here" ? `here:${p.near || `${p.lat.toFixed(1)},${p.lon.toFixed(1)}`}` : p.id;
  if (p.near) { const n = PLACES.find((x) => x.id === p.near); if (n) return { ...service(n), key: own }; }
  const id = (p.eaws || [])[0] || "", PL = { tel: "+48601100300", show: "985, 601 100 300" };
  if (id.startsWith("PL-12")) return { ...PL, key: "PL-12", short: "TOPR", name: T("TOPR, Tatra mountain rescue", "TOPR, ratownicy tatrzańscy"), link: T("TOPR bulletin", "Komunikat TOPR"), url: "https://lawiny.topr.pl/" };
  if (p.teryt && p.teryt.length) {
    const team = { "PL-01": ["Karkonosze group", "Grupa Karkonoska"], "PL-02": ["Beskidy group", "Grupa Beskidzka"], "PL-03": ["Bieszczady group", "Grupa Bieszczadzka"] }[id] || (p.id === "t-turbacz" ? ["Podhale group", "Grupa Podhalańska"] : p.group === "beskidy" ? ["Beskidy group", "Grupa Beskidzka"] : null);
    return { ...PL, key: id || p.id, short: "GOPR", name: "GOPR" + (team ? ", " + pick(team) : T(", mountain rescue", ", ratownictwo górskie")), link: T("GOPR bulletin", "Komunikat GOPR"), url: "https://lawiny.gopr.pl/" };
  }
  if (id.startsWith("SK")) return { key: id, short: "HZS", name: T("HZS, Slovak mountain rescue", "HZS, słowackie ratownictwo górskie"), tel: "18300", show: "18 300", link: T("HZS bulletin", "Komunikat HZS"), url: T("https://static.laviny.sk/simple/SK_en.html", "https://static.laviny.sk/simple/SK_sk.html") };
  if (id.startsWith("AT")) return { key: id, short: T("Tyrol", "Tyrol"), name: T("Bergrettung, Austrian mountain rescue", "Bergrettung, austriackie ratownictwo górskie"), tel: "140", show: "140", link: T("Tyrol bulletin", "Komunikat Tyrolu"), url: "https://avalanche.report/" };
  if (id.startsWith("FR")) return { key: id, short: "Météo-France", name: T("Emergency number, France", "Numer alarmowy, Francja"), tel: "112", show: "112", link: T("Météo-France bulletin", "Komunikat Météo-France"), url: "https://meteofrance.com/meteo-montagne" };
  if (p.cc === "PL") return { ...PL, key: own, short: "GOPR", name: T("GOPR, mountain rescue", "GOPR, ratownictwo górskie"), link: T("GOPR bulletin", "Komunikat GOPR"), url: "https://lawiny.gopr.pl/" };
  if (p.cc === "SK") return { ...service(PLACES.find((x) => x.id === "jasna")), key: own };
  if (p.cc === "AT") return { ...service(PLACES.find((x) => x.id === "stanton")), key: own, short: "EAWS", link: T("European bulletins", "Komunikaty europejskie"), url: "https://www.avalanches.org/" };
  return { key: own, short: "EAWS", name: T("Emergency number", "Numer alarmowy"), tel: "112", show: "112", link: T("European bulletins", "Komunikaty europejskie"), url: "https://www.avalanches.org/" };
}
/** A level the user read in the official bulletin and tapped in. It counts for that day only. */
export function enteredDanger(e, now = Date.now()) {
  if (!e || e.day !== ymd(now) || !DANGER[e.n]) return null; const [en, pl, color, fg] = DANGER[e.n];
  return { n: e.n, hi: 0, lo: 0, name: T(en, pl), color, fg, date: e.day, today: true, mine: e.at };
}

// ---------- warning signs in the weather (not a danger level) ----------
const FROM = [["north", "z północy"], ["north-east", "z północnego wschodu"], ["east", "ze wschodu"], ["south-east", "z południowego wschodu"], ["south", "z południa"], ["south-west", "z południowego zachodu"], ["west", "z zachodu"], ["north-west", "z północnego zachodu"]];
const FACING = [["north", "północnej"], ["north-east", "północno-wschodniej"], ["east", "wschodniej"], ["south-east", "południowo-wschodniej"], ["south", "południowej"], ["south-west", "południowo-zachodniej"], ["west", "zachodniej"], ["north-west", "północno-zachodniej"]];
export function signs(f, pack) {
  const a = [], fresh = f.past72 + f.next24, d = f.depth || 0;
  if (fresh >= 15) a.push({ k: "snow", t: T("New snow", "Nowy śnieg"), d: T(`${cm(fresh)} in four days, today's forecast included. New snow needs time to bond.`, `${cm(fresh)} w cztery dni, razem z dzisiejszą prognozą. Nowy śnieg potrzebuje czasu, żeby się związać.`) });
  if (f.blow >= 50 && (fresh >= 5 || d >= 20)) a.push({ k: "wind", t: T("Wind slabs", "Deski śnieżne"), d: f.windFrom == null ? T(`Gusts to ${f.blow} km/h carry snow to sheltered slopes, below ridges and into gullies.`, `Porywy do ${f.blow} km/h przenoszą śnieg na stoki zawietrzne, pod granie i do żlebów.`)
    : T(`Gusts to ${f.blow} km/h, mostly from the ${FROM[f.windFrom][0]}: expect loaded slopes facing ${FACING[(f.windFrom + 4) % 8][0]}, below ridges and in gullies.`, `Porywy do ${f.blow} km/h, głównie ${FROM[f.windFrom][1]}: śnieg odkłada się na stokach o wystawie ${FACING[(f.windFrom + 4) % 8][1]}, pod graniami i w żlebach.`) });
  if (d >= 10 && (f.rain24 >= 2 || f.warm != null && f.warm >= 2)) a.push({ k: "drop", t: T("Wet snow", "Mokry śnieg"), d: f.rain24 >= 2 ? T(`${Math.round(f.rain24)} mm of rain on snow in the next 24 h.`, `${Math.round(f.rain24)} mm deszczu na śnieg w ciągu 24 h.`) : T(`Up to ${Math.round(f.warm)}° in the next 24 h softens the snow.`, `Do ${Math.round(f.warm)}° w ciągu 24 h rozmiękcza śnieg.`) });
  ((pack && pack.warnings) || []).filter((w) => !w.slab).forEach((w) => a.push({ k: "layers", t: w.t, d: w.d }));
  return a;
}

// ---------- estimated snow layers (60 days of model weather) ----------
const dm = (t) => { const x = new Date(t * 1000); return `${x.getDate()} ${MON[LANG][x.getMonth()]}`; };
const FEEL = {
  new: ["Loose and soft", "Sypki i miękki"], slab: ["Packed by wind, can break as a plate", "Zbity przez wiatr, może pękać płytami"], settled: ["Denser and more even", "Gęstszy i bardziej jednolity"],
  old: ["Compact old snow", "Zbity stary śnieg"], wet: ["Heavy, icy after frost", "Ciężki, po mrozie oblodzony"] };
export function snowpack(hist, depth, nowMs = Date.now()) {
  if (!hist || !hist.length) return null;
  const now = nowMs / 1000; let layers = [], cur = null, cold = 0, from = null, prevT = null;
  for (const [t, snow0, rain0, tx, tn, gust, sun, dep] of hist) {
    if (t > now) break;
    // Daily totals come with the model's own rain/snow split; redo it with the temperature at this height.
    const water = (snow0 || 0) / 0.7 + (rain0 || 0), mean = tx == null || tn == null ? null : (tx + tn) / 2, cold01 = mean == null ? null : Math.max(0, Math.min(1, (2 - mean) / 2.5));
    const snow = cold01 == null ? snow0 || 0 : water * 0.7 * cold01, rain = cold01 == null ? rain0 || 0 : water * (1 - cold01);
    if (snow < 1 && (dep || 0) < 1) { layers = []; cur = null; cold = 0; prevT = t; continue; }
    if (snow >= 1) {
      if (cold >= 3 && layers.length) layers[layers.length - 1].weak = { from, to: prevT };
      cold = 0;
      if (cur && cur.to === prevT) { cur.fresh += snow; cur.to = t; cur.gust = Math.max(cur.gust, gust || 0); }
      else { cur = { from: t, to: t, fresh: snow, gust: gust || 0 }; layers.push(cur); }
      if (rain >= 1) cur.wet = true;
    } else {
      cur = null; const top = layers[layers.length - 1];
      if (top) {
        if (rain >= 1) top.crust = { rain: true, at: t }; else if (tx > 1 && tn < -1) top.crust = { rain: false, at: t };
        if (tx != null && tx < -2 && sun > 4 && gust < 40) { if (!cold) from = t; cold++; } else cold = 0;
      }
    }
    prevT = t;
  }
  if (!layers.length || depth != null && depth < 1) return { layers: [], warnings: [], depth: depth || 0 };
  const ages = layers.map((l) => Math.max(0, (now - l.to) / 86400)), raw = layers.map((l, i) => l.fresh * (ages[i] < 2 ? 0.8 : ages[i] < 7 ? 0.55 : 0.4));
  const total = raw.reduce((a, b) => a + b, 0), D0 = depth != null ? depth : total, k = total ? D0 / total : 0;
  const out = layers.map((l, i) => {
    const a = ages[i], [type, label] = l.wet ? ["wet", T("Rain-affected snow", "Śnieg po deszczu")] : l.gust >= 50 ? ["slab", a <= 3 ? T("Fresh wind slab", "Świeża deska śnieżna") : T("Wind slab", "Deska śnieżna")]
      : a <= 3 ? ["new", T("New snow", "Świeży śnieg")] : a > 21 ? ["old", T("Old snow", "Stary śnieg")] : ["settled", T("Settled snow", "Osiadły śnieg")];
    const hard = l.crust ? (l.crust.rain ? T("Rain crust", "Szreń po deszczu") : T("Melt-freeze crust", "Szreń")) : null, crust = l.crust ? `${l.crust.rain ? T("Rain crust", "Szreń po deszczu") : T("Melt-freeze crust", "Szreń")}, ${dm(l.crust.at)}` : null;
    return { ...l, cm: raw[i] * k, age: a, type, label, feel: pick(FEEL[type]), hard, crust, dates: l.from === l.to ? dm(l.from) : `${dm(l.from)}–${dm(l.to)}` };
  }).reverse();
  const w = [], weakT = T("Weak layer", "Słaba warstwa"), crustT = T("Snow on a crust", "Śnieg na szreni"); let above = 0;
  out.forEach((l, i) => {
    if (i && l.weak && above >= 15) w.push({ t: weakT, d: T(`Possibly about ${Math.round(above)} cm down after a cold, clear spell (${dm(l.weak.from)}–${dm(l.weak.to)}).`, `Możliwa ok. ${Math.round(above)} cm pod powierzchnią, po mroźnych, pogodnych dniach (${dm(l.weak.from)}–${dm(l.weak.to)}).`) });
    if (i && l.crust && above >= 10 && out.slice(0, i).some((x) => x.age < 7)) w.push({ t: crustT, d: T("Recent snow may bond poorly to it.", "Świeży śnieg może być z nią słabo związany.") });
    above += l.cm;
  });
  if (out[0].type === "slab" && out[0].age <= 3) w.unshift({ slab: true });
  if (cold >= 3) w.push({ t: T("Weak surface forming", "Tworzy się słaba powierzchnia"), d: T("Cold, clear days now. The next snowfall may bury a weak layer.", "Mroźne, pogodne dni. Kolejny opad może przykryć słabą warstwę.") });
  // Join slivers and look-alikes, so the picture shows what you'd notice with a shovel.
  const seen = [];
  out.forEach((l) => {
    const up = seen[seen.length - 1], same = up && !up.weak && !l.crust && up.type === l.type, thin = up && !l.weak && (l.cm < 3 || up.cm < 3 && !up.crust);
    if (!same && !thin) return seen.push({ ...l });
    const main = up.cm >= l.cm ? up : l; seen[seen.length - 1] = { ...main, cm: up.cm + l.cm, from: l.from, to: up.to, age: up.age, weak: l.weak || up.weak, crust: up.crust || (seen.length > 1 || thin ? l.crust : null), hard: up.hard, dates: `${dm(l.from)}–${dm(up.to)}` };
  });
  return { layers: seen, warnings: w.filter((x, i) => w.findIndex((y) => y.t === x.t) === i), depth: D0 };
}
