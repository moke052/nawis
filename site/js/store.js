// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// Everything kept on the phone: settings, the shared data file and offline areas.
import { PLACES, goodSpot, forecastURL, historyURL, modelsURL, gridURL, compactForecast, compactHistory, compactModels, compactModelDays, compactGrid, gridKeysFor, gridPoint, GRID_STEP } from "./core.js";

const kind = (v) => (Array.isArray(v) ? "list" : v === null ? "null" : typeof v), num = Number.isFinite;
// Anything of the wrong kind counts as missing, so damaged storage can never stop the app from opening.
const get = (k, d) => { try { const v = JSON.parse(localStorage.getItem("sc." + k)); return v == null || (d !== null && kind(v) !== kind(d)) ? d : v; } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem("sc." + k, JSON.stringify(v)); return true; } catch { return false; } };
export const prefs = Object.assign({ lang: (navigator.language || "").startsWith("pl") ? "pl" : "en", sun: false, perf: "balanced", kind: "resort", sort: "5d", base: "map", d3: false }, get("prefs", {}));
if (!["map", "topo", "relief"].includes(prefs.base) || !prefs.v) prefs.base = "map"; prefs.v = 1; // v: everyone starts once on the new map
for (const [k, all] of [["lang", ["en", "pl"]], ["perf", ["balanced", "outdoor", "max"]], ["kind", ["resort", "touring"]], ["sort", ["5d", "610", "near", "mine"]]]) if (!all.includes(prefs[k])) prefs[k] = all[0];
export const savePrefs = () => put("prefs", prefs);

const raw = get("places", {}), mine = { hidden: Array.isArray(raw.hidden) ? raw.hidden : [], over: kind(raw.over) === "object" ? raw.over : {},
  custom: (Array.isArray(raw.custom) ? raw.custom : []).filter((p) => p && typeof p.id === "string" && num(p.lat) && num(p.lon) && num(p.elev)) };
export const allPlaces = () => PLACES.filter((p) => !mine.hidden.includes(p.id)).map((p) => ({ ...p, ...(mine.over[p.id] || {}) })).concat(mine.custom, temp && !mine.custom.some((p) => p.id === temp.id) ? temp : []);
/** A place opened from the search but not added yet. */
export let temp = null;
export function setTemp(p) { temp = p && { ...p, temp: true }; }
export const hiddenPlaces = () => PLACES.filter((p) => mine.hidden.includes(p.id));
const savePlaces = () => put("places", mine);
export function addCustom({ temp: _, ...p }) {
  const was = mine.custom.find((x) => x.id === p.id); if (was && (was.lat !== p.lat || was.lon !== p.lon || was.elev !== p.elev)) delete own[p.id]; // moved: the old forecast and snow history belong to the old spot
  mine.custom = mine.custom.filter((x) => x.id !== p.id).concat(p); savePlaces();
}
/** Last known position, rounded to about 1 km, kept on this phone only. */
export let here = get("here", null); if (!here || !num(here.lat) || !num(here.lon)) here = null;
export function setHere(lat, lon) { here = { lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100, at: Date.now() }; put("here", here); }
export async function forgetHere() {
  here = null; put("here", null); mine.custom = mine.custom.filter((x) => x.id !== "here"); savePlaces(); delete own.here;
  Object.keys(levels).forEach((k) => { if (k.startsWith("here")) delete levels[k]; }); put("levels", levels);
  await writeSaved("own", own); if (packs.here) await removePack("here");
}
export function hidePlace(id) { if (PLACES.some((p) => p.id === id)) mine.hidden.push(id); else mine.custom = mine.custom.filter((p) => p.id !== id); savePlaces(); }
export function unhide(id) { mine.hidden = mine.hidden.filter((x) => x !== id); savePlaces(); }
export function setStatus(id, status) { const c = mine.custom.find((p) => p.id === id); if (c) c.status = status; else mine.over[id] = { status }; savePlaces(); }

export let levels = get("levels", {});
export function setLevel(key, n, day) { Object.keys(levels).forEach((k) => { if (!levels[k] || levels[k].day !== day) delete levels[k]; }); if (n) levels[key] = { n, day, at: Date.now() }; else delete levels[key]; put("levels", levels); }

export let reports = get("reports", []);
/** Keeps only reports that pass `check` (see cleanReport in app.js). */
export function checkReports(check) { reports = reports.map(check).filter(Boolean); }
export function addReport(r) { if (reports.some((x) => x.t === r.t && x.p === r.p)) return; reports = [r, ...reports].slice(0, 60); put("reports", reports); }

// ---------- downloads ----------
export async function getJSON(url, ms = 12000, opts) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(url, { ...opts, signal: ac.signal }); const j = await r.json(); if (!r.ok || j.error) throw new Error(j.reason || "HTTP " + r.status); return j; } finally { clearTimeout(t); }
}
/** Downloads bytes, and gives up after `ms` so a dead connection can't block a queue. */
async function grab(url, ms, signal) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms), stop = () => ac.abort(); if (signal) signal.addEventListener("abort", stop);
  try { const r = await fetch(url, { signal: ac.signal }); return { ok: r.ok, status: r.status, data: r.ok ? await r.arrayBuffer() : null }; } finally { clearTimeout(t); if (signal) signal.removeEventListener("abort", stop); }
}
const DATA = "sc-data";
const readSaved = async (key) => { try { const r = await (await caches.open(DATA)).match(key); return r ? await r.json() : null; } catch { return null; } };
const writeSaved = async (key, obj) => { try { await (await caches.open(DATA)).put(key, new Response(JSON.stringify(obj), { headers: { "Content-Type": "application/json" } })); } catch {} };

export let shared = { spots: {}, hist: {}, models: {}, eaws: {} };
// A half-written or unexpected file must not break the screens: keep only whole entries.
function whole(j) {
  if (kind(j) !== "object" || kind(j.spots) !== "object") return null; const part = (k) => (kind(j[k]) === "object" ? j[k] : {});
  const spots = Object.fromEntries(Object.entries(j.spots).filter(([, s]) => goodSpot(s))); if (!Object.keys(spots).length) return null;
  return { ...j, built: num(j.built) ? j.built : 0, spots, hist: Object.fromEntries(Object.entries(part("hist")).filter(([, h]) => Array.isArray(h))), models: part("models"), eaws: part("eaws"), warn: j.warn && Array.isArray(j.warn.rows) ? j.warn : null, synop: j.synop && Array.isArray(j.synop.rows) ? j.synop : null };
}
let own = {}; // forecasts this phone downloaded itself: { id: { spot, hist, models } }
const OLD = 12 * 3600000;
export const spotOf = (id) => { const a = shared.spots[id], b = own[id] && own[id].spot; return a && b ? (b.at > a.at ? b : a) : a || b || null; };
const lastDay = (h) => (h && h.length ? h[h.length - 1][0] : 0);
export const histOf = (id) => { const a = shared.hist[id], b = own[id] && own[id].hist; return (lastDay(b) > lastDay(a) ? b : a) || null; };
const modelEntry = (id) => { const a = shared.models[id], b = own[id] && own[id].models; const m = a && b ? (b.at > a.at ? b : a) : a || b; return m && Date.now() - m.at < 24 * 3600000 ? m : null; };
export const modelsOf = (id) => (modelEntry(id) || {}).m || null;
export const rangesOf = (id) => (modelEntry(id) || {}).d || {};

export async function loadSaved() {
  const [s, o] = await Promise.all([readSaved("latest"), readSaved("own")]); gridSaved();
  const w = whole(s); if (w) shared = w; if (kind(o) === "object") own = Object.fromEntries(Object.entries(o).filter(([, x]) => x && goodSpot(x.spot)));
  return !!(w || Object.keys(own).length);
}
/** The small shared file first; only what is missing or old comes straight from Open-Meteo. */
export async function refresh(places, force) {
  let ok = false, error = null;
  try {
    const j = whole(await getJSON("data/latest.json", 12000, { cache: "no-cache" })); if (!j || j.built > Date.now() + 86400000) throw new Error("bad data file");
    if (j.built >= (shared.built || 0) || shared.built > Date.now() + 86400000) { const same = j.built === shared.built; shared = j; if (!same) await writeSaved("latest", j); }
    ok = true;
  } catch (e) { error = e; }
  const pause = get("pause", 0);
  const need = places.filter((p) => { const s = spotOf(p.id); return !s || s.e !== Math.round(p.elev) || Date.now() - s.at > (force ? 6 * 3600000 : OLD); });
  if (need.length && navigator.onLine !== false && Date.now() > pause) {
    try {
      const now = Date.now(), list = (j) => (Array.isArray(j) ? j : [j]);
      const f = list(await getJSON(forecastURL(need), 25000));
      need.forEach((p, i) => { own[p.id] = { ...(own[p.id] || {}), spot: { at: now, ...compactForecast(f[i], p.elev) } }; });
      ok = true; error = null;
      const extra = need.filter((p) => !shared.hist[p.id] && !(own[p.id].hist && now - own[p.id].hat < 86400000));
      if (extra.length) {
        const [h, m] = await Promise.all([getJSON(historyURL(extra), 25000), getJSON(modelsURL(extra), 25000)].map((x) => x.then(list, () => null)));
        extra.forEach((p, i) => { if (h) { own[p.id].hist = compactHistory(h[i]); own[p.id].hat = now; } if (m) own[p.id].models = { at: now, m: compactModels(m[i], p.elev), d: compactModelDays(m[i], p.elev) }; });
      }
    } catch (e) {
      if (/limit/i.test(e.message)) put("pause", Date.now() + (/minut/i.test(e.message) ? 65000 : 3600000));
      if (!ok || need.some((p) => !spotOf(p.id))) error = e;
    }
    Object.keys(own).forEach((id) => { if (!places.some((p) => p.id === id)) delete own[id]; });
    await writeSaved("own", own);
  }
  return { ok, error };
}

export let grid = { at: 0, step: GRID_STEP, pts: {} };
let gridP = null;
/** The saved snow map; read once, apart from the list, because only the map needs it. */
export const gridSaved = () => gridP || (gridP = readSaved("grid").then((g) => { if (g && kind(g.pts) === "object" && num(g.at)) grid = g; }));
export async function loadGrid(focus) {
  await gridSaved(); const seen = grid.at;
  if (navigator.onLine === false) return false;
  try { const j = await getJSON("data/grid.json", 20000, { cache: "no-cache" }); if (kind(j.pts) === "object" && j.at > grid.at) grid = { ...j, pts: { ...Object.fromEntries(Object.entries(grid.pts).filter(([, p]) => p && Date.now() - p.at < 8 * 86400000)), ...j.pts } }; } catch {} // points this phone fetched itself (your own places) stay
  const old = (k) => { const p = grid.pts[k]; return !p || Date.now() - (p.at || grid.at) > 86400000; };
  const need = focus ? gridKeysFor(focus).filter(old) : [];
  if (need.length && Date.now() > get("pause", 0)) {
    try {
      const j = await getJSON(gridURL(need.map(gridPoint)), 25000), a = Array.isArray(j) ? j : [j], now = Date.now();
      need.forEach((k, i) => { grid.pts[k] = { at: now, ...compactGrid(a[i]) }; });
      await writeSaved("grid", grid); return true;
    } catch (e) { if (/limit/i.test(e.message)) put("pause", Date.now() + 65000); }
  }
  if (grid.at !== seen) { await writeSaved("grid", grid); return true; }
  return false;
}

/** Names and heights of ski resorts, for the search. About 160 kB, loaded when someone first searches, then kept. */
export let resorts = { at: 0, rows: [] };
let resortsP = null;
export const loadResorts = () => resortsP || (resortsP = (async () => {
  const fine = (j) => j && Array.isArray(j.rows) && j.rows.length && j.rows.every(Array.isArray), s = await readSaved("resorts"); if (fine(s)) resorts = s;
  if (!resorts.rows.length || Date.now() - (resorts.got || 0) > 7 * 86400000) try { const j = await getJSON("data/resorts.json", 25000); if (fine(j)) { resorts = { ...j, got: Date.now() }; await writeSaved("resorts", resorts); } } catch {}
  if (!resorts.rows.length) resortsP = null; // try again next time
  return resorts.rows.length > 0;
})());

// ---------- map pieces already seen ----------
// Kept on the phone, so a place you've looked at opens at once next time, also without signal. The oldest go first.
const SEEN = "sc-seen", KEEP = 600, boxes = {}; let count = -1;
const box = (n) => boxes[n] || (boxes[n] = caches.open(n).catch((e) => { delete boxes[n]; throw e; }));
const wipe = (n) => { delete boxes[n]; return caches.delete(n); };
async function remember(key, data) {
  try {
    const c = await box(SEEN); await c.put(key, new Response(data, { headers: { "x-at": String(Date.now()) } })); if (count < 0) count = (await c.keys()).length; else count++;
    if (count > KEEP) { const old = (await c.keys()).slice(0, count - KEEP + 120); count = KEEP - 120; for (const q of old) await c.delete(q); }
  } catch {}
}
/** From what was seen before, else from the network. Past `days` the network goes first, and the old piece is the fallback. */
async function piece(key, url, days, ms, signal) {
  let old = null; try { old = await (await box(SEEN)).match(key); } catch {} if (old && Date.now() - +old.headers.get("x-at") < days * 86400000) return { ok: true, status: 200, data: await old.arrayBuffer() };
  try { const r = await grab(url, ms, signal); if (r.ok) remember(key, r.data.slice(0)); return r.ok || !old || r.status === 404 ? r : { ok: true, status: 200, data: await old.arrayBuffer() }; }
  catch (e) { if (old && !(signal && signal.aborted)) return { ok: true, status: 200, data: await old.arrayBuffer() }; throw e; }
}
/** Fetches runs, lifts and trails of your places ahead of time, one by one, so they are there before you open one. */
export async function warm(places) {
  await skiReady(); const want = new Set(places.flatMap((p) => packTiles(p, 10, 10, 6)).filter((k) => skiHas.has(k)));
  for (const k of [...want].slice(0, 40)) { if (navigator.onLine === false) return; try { await skiTile(k); } catch { return; } }
  for (const p of places) if (PLACES.some((x) => x.id === p.id)) await osmLines(p.id);
}

// ---------- terrain tiles and offline areas ----------
// Heights: Mapterhorn, 512 px tiles; use, caching and offline storage allowed: https://mapterhorn.com/faq
const TERRAIN = "https://tiles.mapterhorn.com/", TILES = "sc-dem", PACK = 2;
export async function terrainTile(k) {
  try { const r = await (await box(TILES)).match(TERRAIN + k + ".webp"); if (r) return r.arrayBuffer(); } catch {}
  const r = await piece(TERRAIN + k + ".webp", TERRAIN + k + ".webp", 365, 30000); if (!r.ok) throw new Error("terrain " + r.status);
  return r.data;
}
// Background map. Allowed for offline use up to 3,000 tiles and 50 MB per download, at most 4 at a time: https://openfreemap.org/tos/
const OFM = "https://tiles.openfreemap.org/", BASE = "sc-base", MAXB = 45e6, MAXN = 2900; let live = null, liveAt = 0; // address of this week's tiles
const freshURL = () => (live && Date.now() - liveAt < 12 * 3600000 ? live : ((liveAt = Date.now()), (live = getJSON(OFM + "planet").then((j) => { known = j.tiles[0]; put("ofm", known); return known; }).catch((e) => { live = null; if (known) return known; throw e; }))));
let known = get("ofm", ""); if (!known.includes("{z}")) known = "";
const kept = async (k) => { try { const r = await (await box(BASE)).match(OFM + k); return r ? r.arrayBuffer() : null; } catch { return null; } };
/** One background tile, from the phone if it was saved. The address online changes every week, the saved name doesn't. */
export async function baseTile(k, signal) {
  const own = await kept(k); if (own) return own;
  const used = known || await freshURL(), at = (u) => u.replace("{z}/{x}/{y}", k); if (used === known) freshURL().catch(() => {}); // last week's address still works, so don't wait for the new one
  let r = await piece(OFM + k, at(used), 21, 30000, signal); if (r.status === 404) { const now = await freshURL(); if (now !== used) r = await piece(OFM + k, at(now), 21, 30000, signal); }
  if (r.status === 404) return new ArrayBuffer(0); if (!r.ok) throw new Error("map " + r.status);
  return r.data;
}
/** Letter shapes for map names. Without them the map still draws, only nameless. */
export async function glyphs(k) {
  const own = await kept(k); if (own) return own;
  try { return (await piece(OFM + "fonts/" + encodeURI(k), OFM + "fonts/" + encodeURI(k), 365, 15000)).data || new ArrayBuffer(0); } catch { return new ArrayBuffer(0); }
}
const LETTERS = ["Regular", "Bold", "Italic"].flatMap((f) => ["0-255", "256-511"].map((r) => `Noto Sans ${f}/${r}.pbf`));
// ---- ski runs and lifts: small tiles made from OpenSkiMap's open data ----
const SKI = "data/ski/", SKIC = "sc-ski"; let skiP = null, skiHas = new Set();
export let ski = { at: 0 };
/** Which tiles exist. Known from last time at once, checked for a newer set in the background. */
export const skiReady = () => skiP || (skiP = (async () => {
  const use = (j) => { if (!j || !num(j.at) || kind(j.tiles) !== "object") return false; going.clear(); ski = j; skiHas = new Set(Object.entries(j.tiles).flatMap(([x, ys]) => (Array.isArray(ys) ? ys : []).map((y) => `10/${x}/${y}`))); return true; };
  const news = async () => { if (navigator.onLine === false) return false; try { const j = await getJSON(SKI + "index.json", 15000, { cache: "no-cache" }); if (use(j)) { await writeSaved("ski", j); return true; } } catch {} return false; };
  if (use(await readSaved("ski"))) { news(); return true; } const y = await news(); if (!y) skiP = null; return y;
})());
const going = new Map(); // tiles on their way or just used, so asking twice costs nothing
export async function skiTile(k) {
  let p = going.get(k); if (!p) { p = fetchSki(k); p.catch(() => going.delete(k)); going.set(k, p); if (going.size > 30) going.delete(going.keys().next().value); } return (await p).slice(0);
}
export const skiAround = (p) => skiReady().then(() => packTiles(p, 10, 10, 6).forEach((k) => skiHas.has(k) && skiTile(k).catch(() => {}))).catch(() => {});
async function fetchSki(k) {
  await skiReady(); if (!skiHas.has(k)) return new ArrayBuffer(0);
  try { const r = await (await box(SKIC)).match(SKI + k); if (r) return r.arrayBuffer(); } catch {}
  const u = `${SKI}${k}.pbf?v=${ski.at}`, r = await piece(u, u, 60, 25000); if (r.status === 404) return new ArrayBuffer(0); if (!r.ok) throw new Error("ski " + r.status); return r.data;
}
export async function osmLines(id) {
  if (!PLACES.some((p) => p.id === id)) return null; // trails exist only for the built-in places
  const saved = await readSaved("osm-" + id); if (saved && Date.now() - saved.at < 14 * 86400000 || navigator.onLine === false) return saved;
  try { const j = await getJSON(`data/osm/${id}.json`); writeSaved("osm-" + id, j); return j; } catch { return saved; }
}
const RADIUS = 12; // km
export function packTiles(p, from = 7, to = 12, radius = RADIUS) {
  const out = [], dLat = radius / 111, dLon = dLat / Math.cos(p.lat * Math.PI / 180);
  for (let z = from; z <= to; z++) {
    const n = 2 ** z, X = (lon) => Math.floor((lon + 180) / 360 * n), Y = (lat) => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n); };
    for (let x = X(p.lon - dLon); x <= X(p.lon + dLon); x++) for (let y = Y(p.lat + dLat); y <= Y(p.lat - dLat); y++) if (y >= 0 && y < n) out.push(`${z}/${(x % n + n) % n}/${y}`);
  }
  return [...new Set(out)];
}
/** Background tiles for an area, coarse first. Far north they get so small that the closest zoom would pass the provider's limit. */
export const basePack = (p) => { const a = packTiles(p, 5, 14); return a.length <= MAXN ? a : packTiles(p, 5, 13); };
export let packs = Object.fromEntries(Object.entries(get("packs", {})).filter(([, k]) => k && num(k.at) && num(k.bytes)));
/** The saved area of a place, but only if it was saved where the place is now ("My location" moves). */
export const packOf = (p) => { const k = packs[p.id]; return k && (k.lat == null || Math.abs(k.lat - p.lat) < 0.03 && Math.abs(k.lon - p.lon) < 0.045) ? k : null; };
export async function savePack(p, onProgress) {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  const c = await box(TILES), b = await box(BASE), keys = packTiles(p), names = LETTERS.concat(basePack(p)), total = keys.length + names.length, queue = keys.slice(), todo = names.slice();
  let done = 0, bytes = 0, failed = 0, noBase = 0, full = false; const why = (e) => { if (e && e.name === "QuotaExceededError") full = true; };
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (queue.length) {
      const url = TERRAIN + queue.shift() + ".webp";
      try {
        const old = await c.match(url); let d = old && await old.arrayBuffer();
        if (!d) { const r = await grab(url, 30000); if (!r.ok) throw new Error(); d = r.data; await c.put(url, new Response(d.slice(0), { headers: { "Content-Type": "image/webp" } })); }
        bytes += d.byteLength;
      } catch (e) { why(e); failed++; }
      onProgress(++done / total);
    }
  }));
  let size = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (todo.length) {
      const k = todo.shift(), font = k.startsWith("Noto"), old = await b.match(OFM + k).catch(() => null);
      try {
        if (old && Date.now() - +old.headers.get("x-at") < 3 * 86400000) size += (await old.arrayBuffer()).byteLength; // an interrupted save goes on where it stopped
        else if (size < MAXB) { // past the provider's size limit only the closest zoom is left out
          const r = await grab(font ? OFM + "fonts/" + encodeURI(k) : (await freshURL()).replace("{z}/{x}/{y}", k), 30000); if (!r.ok && r.status !== 404) throw new Error();
          const d = r.data || new ArrayBuffer(0); size += d.byteLength; await b.put(OFM + k, new Response(d, { headers: { "x-at": String(Date.now()) } }));
        }
      } catch (e) { why(e); if (!old) noBase++; }
      onProgress(++done / total);
    }
  }));
  bytes += size;
  await skiReady(); const runs = await box(SKIC), need = packTiles(p, 10, 10).filter((k) => skiHas.has(k)); let noRuns = 0;
  for (const k of need) try { const r = await grab(`${SKI}${k}.pbf?v=${ski.at}`, 25000); if (!r.ok) throw new Error(); bytes += r.data.byteLength; await runs.put(SKI + k, new Response(r.data)); } catch (e) { why(e); if (!(await runs.match(SKI + k))) noRuns++; }
  await loadGrid(p);
  const line = p.near || p.id, osm = await osmLines(line); if (osm) { await writeSaved("osm-" + line, osm); bytes += JSON.stringify(osm).length; }
  await writeSaved("grid", grid);
  if (failed) return { failed, full, total: keys.length };
  const moved = packs[p.id] && !packOf(p);
  packs[p.id] = { at: Date.now(), bytes, name: p.name, lat: p.lat, lon: p.lon, line, v: PACK, lines: !!(osm || need.length) && !noRuns, base: !noBase, snow: gridKeysFor(p).every((k) => grid.pts[k]) };
  put("packs", packs); if (moved) await tidy();
  return { ok: true, ...packs[p.id] };
}
// Deletes tiles that no saved area needs any more.
async function tidy() {
  const left = Object.entries(packs).map(([id, k]) => (k.lat == null ? allPlaces().concat(hiddenPlaces()).find((p) => p.id === id) : k)).filter(Boolean);
  const sweep = async (name, keep) => { const c = await box(name); for (const q of await c.keys()) if (!keep.has(q.url)) await c.delete(q); };
  await sweep(TILES, new Set(left.flatMap((p) => packTiles(p)).map((k) => TERRAIN + k + ".webp")));
  await sweep(SKIC, new Set(left.flatMap((p) => packTiles(p, 10, 10)).map((k) => new URL(SKI + k, location.href).href)));
  if (left.length) await sweep(BASE, new Set(LETTERS.concat(left.flatMap(basePack)).map((k) => new URL(OFM + k).href))); else await wipe(BASE);
}
export async function removePack(id) {
  const line = (packs[id] || {}).line || id; delete packs[id]; put("packs", packs); await tidy();
  if (!Object.entries(packs).some(([i, k]) => (k.line || i) === line)) await (await caches.open(DATA)).delete("osm-" + line);
}
/** Areas saved with the old height tiles are saved again in the new form, quietly, while there's a connection. */
export async function renewPacks(places) {
  const old = places.filter((p) => { const k = packOf(p); return k && k.v !== PACK; });
  for (const p of old) { if (navigator.onLine === false) return 0; try { await savePack(p, () => {}); } catch { return 0; } }
  if (Object.values(packs).every((k) => k.v === PACK)) try { await caches.delete("sc-terrain"); } catch {}
  return old.length;
}
/** Last way out if something saved can't be shown: forget forecasts and reports, keep places and offline maps. */
export async function resetData() { ["reports", "levels", "pause"].forEach((k) => { try { localStorage.removeItem("sc." + k); } catch {} }); try { await caches.delete(DATA); } catch {} }
