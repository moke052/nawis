// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// Snow map. Terrain, snow and slope angles are computed on the phone, so saved areas work with no signal.
import { T, cm, snowShare } from "./core.js";
import * as Base from "./base.js";
import * as Gps from "./gps.js";
import { grid, gridSaved, loadGrid, terrainTile, osmLines, prefs, ski, skiReady, skiAround } from "./store.js";

// dem: decoded height tiles kept (1 MB each); snow, slope: pixels computed per 512 px tile; jobs: tiles drawn at once
const MODES = {
  outdoor: { pr: 1, d3: false, snow: 128, slope: 256, snowMax: 10, fade: 0, cache: 40, dem: 8, jobs: 1 },
  balanced: { pr: Math.min(2, devicePixelRatio || 2), d3: true, snow: 256, slope: 512, snowMax: 11, fade: 120, cache: 120, dem: 16, jobs: 2 },
  max: { pr: devicePixelRatio || 2, d3: true, snow: 512, slope: 512, snowMax: 12, fade: 250, cache: 300, dem: 32, jobs: 3 },
};
const C = () => MODES[prefs.perf] || MODES.balanced;
let M = null, host = null, spots = [], period = "72h", is3d = false, dark = false, dot = null, follow = false, selected = null, ver = 0, pins = [], binCache = {}, ready = false, lineId = null;
const on = { snow: true, slope: false, lines: true, aval: true, resorts: true };
export const layers = on;
export const getPeriod = () => period;

// ---- heights, snow and slopes: drawn in a worker (terrain.js), here only the queue ----
const engine = (() => {
  const wait = new Map(); let n = 0, here = null, made = null; // the worker starts with the first tile, not with the app
  const local = () => here || (here = import("./terrain.js"));
  const able = () => made || (made = new Promise((ok) => { // no worker, or one that can't draw (older iPhones): do the work on the page
    try {
      const w = new Worker(new URL("worker.js", import.meta.url), { type: "module" }), t = setTimeout(() => ok(null), 6000);
      w.onmessage = ({ data: d }) => { if ("able" in d) { clearTimeout(t); return ok(d.able ? w : null); } const p = wait.get(d.id); wait.delete(d.id); if (p) d.err ? p[1](new Error(d.err)) : p[0](d.r); };
      w.onerror = () => { clearTimeout(t); ok(null); wait.forEach((p) => p[1](new Error("worker"))); wait.clear(); };
    } catch { ok(null); }
  }));
  const ask = async (q, move) => { const w = await able(); if (!w) return (await local()).handle(q); return new Promise((ok, no) => { const id = ++n; wait.set(id, [ok, no]); w.postMessage({ ...q, id }, move); }); };
  return async (q, move = []) => { const r = await ask(q, move); return r && r.px ? createImageBitmap(new ImageData(new Uint8ClampedArray(r.px), r.N, r.N)) : r; };
})();
const ZMAX = 12, bufs = new Map(), heard = new Map();
const trim = (m, max, gone) => { while (m.size > max) { const k = m.keys().next().value; m.delete(k); if (gone) gone(k); } };
/** One download per height tile, shared by the shading, 3D, snow and slopes. */
function buffer(k) {
  let p = bufs.get(k); if (p) { bufs.delete(k); bufs.set(k, p); return p; }
  p = terrainTile(k); p.catch(() => bufs.delete(k)); bufs.set(k, p); trim(bufs, 40); return p;
}
function decoded(k) {
  let p = heard.get(k); if (p) { heard.delete(k); heard.set(k, p); return p; }
  p = buffer(k).then((b) => { const c = b.slice(0); return engine({ op: "dem", k, buf: c }, [c]); }); p.catch(() => heard.delete(k)); heard.set(k, p); trim(heard, C().dem, (x) => engine({ op: "drop", k: x })); return p;
}
/** Starts the downloads for a place before the map gets there. */
function prepare(p) { skiAround(p); const n = 2 ** 11, r = p.lat * Math.PI / 180; buffer(`11/${Math.floor((p.lon + 180) / 360 * n)}/${Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n)}`).catch(() => {}); }
/** Downloads the height tile to cut z/x/y from; a coarser saved one when the exact one can't be had. */
async function source(z, x, y) {
  let sz = z, sx = x, sy = y, err; while (sz > ZMAX) { sz--; sx >>= 1; sy >>= 1; }
  for (;;) { try { await buffer(`${sz}/${sx}/${sy}`); return [sz, sx, sy]; } catch (e) { err = e; if (navigator.onLine !== false || sz <= 5) throw err; sz--; sx >>= 1; sy >>= 1; } }
}
// A few tiles at a time, newest first: what you're looking at now comes before what you scrolled past.
let running = 0; const jobs = [];
const turn = (fn, ac) => new Promise((ok, no) => { jobs.push(() => { if (ac && ac.signal.aborted) { no(new Error("aborted")); return pump(); } running++; fn().then(ok, no).finally(() => { running--; pump(); }); }); pump(); });
function pump() { while (running < C().jobs && jobs.length) jobs.pop()(); }
let empty = null;
const emptyTile = async () => { if (!empty) { const c = document.createElement("canvas"); c.width = c.height = 1; c.getContext("2d"); empty = new Promise((r) => c.toBlob(r, "image/png")).then((b) => b.arrayBuffer()); } return { data: (await empty).slice(0) }; };
const soft = (fn) => async (params, ac) => { const [z, x, y] = params.url.split("//")[1].split("?")[0].split("/").map(Number); try { return await fn(z, x, y, ac); } catch (e) { if (ac && ac.signal.aborted) throw e; return emptyTile(); } };
const slopeTile = soft(async (z, x, y, ac) => { const from = await source(z, x, y); return turn(() => decoded(from.join("/")).then(() => engine({ op: "slope", z, x, y, from, N: C().slope })), ac).then((data) => ({ data })); });

// ---- snow by elevation ----
const BIN = 100, NBIN = 48;
function inPeriod(t, off) {
  const now = Date.now() / 1000;
  if (t + 3600 <= now) return false;
  if (period === "24h") return t < now + 86400; if (period === "72h") return t < now + 259200; if (period === "7d") return t < now + 604800;
  return Math.floor((t + off) / 86400) - Math.floor((now + off) / 86400) === +period.slice(1);
}
function bins(k) {
  const ck = k + period; if (ck in binCache) return binCache[ck];
  const p = grid.pts[k]; if (!p) return (binCache[ck] = null);
  const out = new Float32Array(NBIN);
  p.h.forEach(([h, mm, fl]) => { if (inPeriod(h * 3600, p.off)) for (let b = 0; b < NBIN; b++) { const f = snowShare(b * BIN, fl); if (f) out[b] += mm * f * (fl < b * BIN - 800 ? 1 : 0.75); } });
  return (binCache[ck] = out);
}
// One blue scale: deeper snow is brighter on the dark map and darker on the light one. Keep .legend in style.css in step.
const lut = (st) => {
  const l = new Uint8ClampedArray(321 * 4);
  for (let i = 0; i < 321; i++) { const v = i / 4; let s = 0; while (s < st.length - 2 && v > st[s + 1][0]) s++; const [a, A] = st[s], [b, B] = st[s + 1], f = Math.min(1, (v - a) / (b - a)); for (let c = 0; c < 4; c++) l[i * 4 + c] = A[c] + (B[c] - A[c]) * f; }
  return l;
};
const RAMP = {
  dark: lut([[0, [70, 104, 148, 0]], [0.6, [70, 104, 148, 0]], [1, [70, 104, 148, 110]], [3, [58, 108, 176, 150]], [10, [46, 122, 220, 185]], [20, [66, 168, 246, 200]], [35, [156, 220, 252, 220]], [60, [255, 255, 255, 235]], [80, [255, 255, 255, 240]]]),
  light: lut([[0, [165, 203, 240, 0]], [0.6, [165, 203, 240, 0]], [1, [165, 203, 240, 120]], [3, [130, 181, 236, 160]], [10, [74, 138, 222, 190]], [20, [34, 95, 188, 205]], [35, [21, 57, 134, 220]], [60, [13, 25, 72, 230]], [80, [13, 25, 72, 235]]]) };
const snowTile = soft(async (z, x, y, ac) => {
  await gridSaved(); const S = grid.step, n = 2 ** z, latOf = (yy) => Math.atan(Math.sinh(Math.PI * (1 - 2 * yy / n))) * 57.29578, w = x / n * 360 - 180, dl = 360 / n, cells = {}; let any = false;
  for (let i = Math.floor(latOf(y + 1) / S); i <= Math.floor(latOf(y) / S) + 1; i++) for (let j = Math.floor(w / S); j <= Math.floor((w + dl) / S) + 1; j++) { const b = bins(`${i}:${j}`); if (b) { cells[`${i}:${j}`] = b; any = true; } }
  if (!any) return emptyTile();
  const from = await source(z, x, y); return turn(() => decoded(from.join("/")).then(() => engine({ op: "snow", z, x, y, from, N: C().snow, step: S, cells, lut: dark ? RAMP.dark : RAMP.light, BIN, NBIN })), ac).then((data) => ({ data }));
});
// Shading and 3D: the original tile, or one rebuilt from a coarser saved tile.
async function demTile(params) {
  const [z, x, y] = params.url.split("//")[1].split("/").map(Number);
  try { return { data: (await buffer(`${z}/${x}/${y}`)).slice(0) }; } catch (e) { if (navigator.onLine !== false || z <= 5) throw e; }
  const from = await source(z - 1, x >> 1, y >> 1); await decoded(from.join("/")); return { data: await engine({ op: "rebuilt", z, x, y, from, N: 512 }) };
}

// ---- map ----
let libP = null;
const lib = () => libP || (libP = new Promise((res, rej) => {
  if (window.maplibregl) return res();
  const s = document.createElement("script"); s.src = "vendor/maplibre-gl-4.7.1.js"; s.onload = () => { maplibregl.addProtocol("snow", snowTile); maplibregl.addProtocol("slope", slopeTile); maplibregl.addProtocol("dem", demTile); Object.entries(Base.protocols).forEach(([k, f]) => maplibregl.addProtocol(k, f)); res(); }; s.onerror = () => { libP = null; rej(new Error("map")); }; document.head.append(s);
}));
const snowURL = () => `snow://{z}/{x}/{y}?${period}${ver}`;
const raster = (url, max, attribution) => ({ type: "raster", tiles: [url], tileSize: 256, maxzoom: max, attribution });
export async function openMap(o) {
  host = o; spots = o.spots; await lib();
  if (M) return;
  const c = C(), d = { type: "raster-dem", tiles: ["dem://{z}/{x}/{y}"], tileSize: 512, encoding: "terrarium", minzoom: 4, maxzoom: ZMAX };
  const vis = (v) => ({ visibility: v ? "visible" : "none" }), line = (id, kind, paint) => ({ id, type: "line", source: "osm", filter: ["==", "k", kind], layout: { "line-cap": "round", "line-join": "round" }, paint });
  ready = false; is3d = !!prefs.d3; dark = o.dark;
  M = window.__map = new maplibregl.Map({
    container: "gl", attributionControl: false, maxPitch: 75, pixelRatio: c.pr, antialias: prefs.perf === "max", fadeDuration: c.fade, maxTileCacheSize: c.cache, refreshExpiredTiles: false, minZoom: 5,
    center: [19.95, 49.25], zoom: 9,
    style: { version: 8, glyphs: Base.GLYPHS, sources: {
      base: Base.source, keep: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      topo: raster("https://tile.opentopomap.org/{z}/{x}/{y}.png", 17, "© OpenStreetMap, OpenTopoMap (CC-BY-SA)"),
      dem: d, hs: { ...d }, osm: { type: "geojson", data: { type: "FeatureCollection", features: [] }, attribution: "© OpenStreetMap" },
      slope: { type: "raster", tiles: ["slope://{z}/{x}/{y}"], tileSize: 512, minzoom: 9, maxzoom: ZMAX },
      ski: Base.skiSource, all: { type: "geojson", data: { type: "FeatureCollection", features: [] } }, tops: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      snow: { type: "raster", tiles: [snowURL()], tileSize: 512, minzoom: 5, maxzoom: c.snowMax, attribution: "Open-Meteo · Mapterhorn" } },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": "#E9EEF4" } },
      { id: "topo", type: "raster", source: "topo", layout: vis(false) },
      ...Base.ground,
      { id: "shade", type: "hillshade", source: "hs", paint: { "hillshade-exaggeration": 0.7, "hillshade-shadow-color": "#24364F", "hillshade-highlight-color": "#fff" } },
      { id: "snow", type: "raster", source: "snow", paint: { "raster-opacity": 0.8, "raster-fade-duration": c.fade } },
      { id: "slope", type: "raster", source: "slope", layout: vis(false), paint: { "raster-opacity": 0.8 } },
      ...Base.lines,
      line("trail", "t", { "line-color": "#7A3E00", "line-width": 1.6, "line-dasharray": [2, 1.5] }),
      line("tour", "s", { "line-color": "#C2185B", "line-width": 2.2, "line-dasharray": [3, 1.5] }),
      line("case", "d", { "line-color": "#fff", "line-width": 4.4, "line-opacity": 0.55 }),
      line("piste", "d", { "line-color": ["match", ["get", "g"], "novice", "#1E9E4A", "easy", "#1565D8", "intermediate", "#D32F2F", "advanced", "#111", "expert", "#111", "#1565D8"], "line-width": 2.6 }),
      line("lift", "l", { "line-color": "#111", "line-width": 1.6 }),
      ...Base.skiLines, ...Base.names] },
  });
  Gps.listen({ seen: (m) => { drawMe(); if (follow) toMe(); host.onHere(m); }, fail: (e) => { drawMe(); setFollow(false); host.onNoGps(e); }, turned: aim });
  M.on("zoom", sizeMe); M.on("dragstart", () => setFollow(false));
  M.on("rotate", () => host.onRotate(M.getBearing()));
  const setup = () => {
    if (ready || !M) return; ready = true; M.addImage("peak", Base.peakIcon(), { pixelRatio: 2 }); M.addImage("resort", Base.resortIcon(), { pixelRatio: 2 }); M.addImage("hut", Base.hutIcon(), { pixelRatio: 2 }); showResorts();
    setBase(navigator.onLine === false && prefs.base === "topo" ? "map" : prefs.base, true); // the topo map can't be saved for offline
    Object.keys(on).forEach((k) => setLayer(k, on[k])); set3d(is3d); drawPins();
    setTheme(dark); drawMe(); if (Gps.on()) Gps.start(); else if (prefs.gps !== false && prefs.perf !== "outdoor") Gps.allowed().then((y) => y && M && Gps.start());
    if (host.focus) focus(host.focus, true);
    else { const near = spots.filter((s) => s.p.lat > 49 && s.p.lat < 49.9 && s.p.lon < 20.5 && s.p.lon > 18.5); if (near.length) { const b = new maplibregl.LngLatBounds(); near.forEach((s) => b.extend([s.p.lon, s.p.lat])); M.fitBounds(b, { padding: room(), duration: 0, maxZoom: 10.5 }); } }
    skiReady().then((y) => { if (y && lineId) { const f = spots.find((x) => x.p.id === lineId); lineId = null; if (f) focus(f.p, true); } });
    loadGrid(host.focus).then((ch) => { if (ch) refreshSnow(); host.onGrid(); });
  };
  M.on("style.load", setup); M.on("load", setup);
  M.on("moveend", spread); if (host.bar) { let at = 0; const look = () => { at = performance.now(); tint(); }; M.on("idle", look); M.on("render", () => { if (!M.isMoving() && performance.now() - at > 600) look(); }); } pace(); // render: with a weak signal the map may never be done
  M.on("click", (e) => { if (held) { held = false; return; } const r = resortAt(e.point); if (r != null) host.onResort(r); else host.onEmpty(); });
  hold(); M.on("error", (e) => { if (!M.isStyleLoaded() && !ready) console.error(e.error && e.error.message); });
}
// Pins and their names in order of importance; one that would cover another, or sit under the buttons, waits until there is room.
function spread() {
  if (!M) return;
  // Pins first: the picked one, then the most snow. One that would overlap waits until you zoom in.
  const hit = (a, u) => a[0] < u[2] && a[2] > u[0] && a[1] < u[3] && a[3] > u[1], order = pins.slice().sort((a, b) => b.rank - a.rank), used = [], under = host.covers();
  order.forEach((m) => {
    const el = m.getElement(), q = m.at = M.project(m.getLngLat()), up = el.matches(".sel") ? 66 : 20, b = [q.x - 21, q.y - up, q.x + 21, q.y + (up > 20 ? 6 : 20)], ok = !used.some((u) => hit(b, u));
    el.style.visibility = ok ? "" : "hidden"; if (ok) used.push(b);
  });
  // Then their names, where there is room.
  order.forEach((m) => { const el = m.getElement(), l = el.lastElementChild, w = l.textContent.length * 3.7 + 4, q = m.at, dy = el.matches(".sel") ? 8 : 21, b = [q.x - w, q.y + dy, q.x + w, q.y + dy + 16], ok = el.style.visibility !== "hidden" && (el.matches(".sel") || !used.some((u) => hit(b, u)) && !under.some((u) => hit(b, u))); l.style.display = ok ? "" : "none"; if (ok) used.push(b); });
  // Tell the background map where our pins and names are, so its own names make way.
  const spot = (m, t, a, o, p) => ({ type: "Feature", properties: { t, a, o, p }, geometry: { type: "Point", coordinates: m.getLngLat().toArray() } }), keep = [];
  pins.forEach((m) => { const el = m.getElement(); if (el.style.visibility === "hidden") return; keep.push(spot(m, "o", "center", [0, el.matches(".sel") ? -2.4 : 0], 18)); if (el.lastElementChild.style.display !== "none") keep.push(spot(m, el.lastElementChild.textContent, "top", [0, el.matches(".sel") ? 0.7 : 1.6], 3)); });
  if (dot) keep.push(spot(dot.top, "o", "center", [0, 0], 18));
  const s = ready && M.getSource("keep"); if (s) s.setData({ type: "FeatureCollection", features: keep });
}
// Free part of the map, so the sheet never covers what was picked.
function room() {
  const p = host.pad(), W = M.getContainer().clientWidth, H = M.getContainer().clientHeight, b = Math.min(p.bottom, H * 0.55);
  return { top: Math.min(100, H * 0.12), bottom: b + 44, left: Math.min(p.left, W * 0.6) + 40, right: 84 };
}
// ---- the strip behind the phone's clock and battery ----
let sky = "";
/** Reads the colour of the map's upper edge and gives it to the status bar, so the bar looks like part of the map. Works only right after the map has drawn. */
function tint() {
  if (!M) return; const c = M.getCanvas(), g = c.getContext("webgl2") || c.getContext("webgl"); if (!g) return; const w = c.width, h = 6, d = new Uint8Array(w * h * 4); g.readPixels(0, c.height - h, w, h, g.RGBA, g.UNSIGNED_BYTE, d);
  const s = [0, 0, 0]; let n = 0; for (let i = 0; i < d.length; i += 28) { if (d[i + 3] < 200) continue; n++; s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; } if (!n) return;
  const v = `rgb(${s.map((x) => Math.round(x / n / 3) * 3).join(", ")})`; if (v !== sky) { sky = v; host.onSky(v); }
}
// ---- smooth movement on slower phones ----
/** Times the frames while the map moves. A phone that can't keep up gets plain panels instead of frosted glass until the map stops. */
function pace() {
  let slow = Math.min(prefs.slow || 0, 3), first = true, last = 0, gaps = [], moving = false;
  const tick = (t) => { if (!moving) return; if (last) gaps.push(t - last); last = t; requestAnimationFrame(tick); };
  M.on("movestart", (e) => { if (moving) return; moving = true; last = 0; gaps = []; if (slow >= 2 && !first) host.calm(true); requestAnimationFrame(tick); });
  M.on("moveend", () => {
    if (!moving) return; moving = false; host.calm(false); if (gaps.length < 14) return; const mid = gaps.slice(3).sort((a, b) => a - b)[Math.floor((gaps.length - 3) / 2)], calm = slow >= 2 && !first; first = false;
    if (!calm) { const was = slow; slow = Math.max(0, Math.min(3, slow + (mid > 24 ? 1 : -1))); if (slow !== was) { prefs.slow = slow; host.savePrefs(); } }
  });
}
// ---- every ski resort: tap a name for its forecast, hold it to add the resort ----
let resorts = [], skip = new Set(), held = false;
export function setResorts(rows, own) { const s = [...own].join(); if (rows === resorts && s === [...skip].join()) return; resorts = rows; skip = own; showResorts(); }
function showResorts() { const s = M && ready && M.getSource("all"); if (s) s.setData({ type: "FeatureCollection", features: resorts.flatMap((r, i) => (skip.has(i) ? [] : [{ type: "Feature", properties: { i, n: r[0], l: r[8] }, geometry: { type: "Point", coordinates: [r[5], r[4]] } }])) }); }
function resortAt(p) { if (!on.resorts || !ready) return null; const f = M.queryRenderedFeatures([[p.x - 6, p.y - 6], [p.x + 6, p.y + 6]], { layers: ["r-all"] })[0]; return f ? f.properties.i : null; }
function hold() {
  const c = M.getCanvasContainer(); let t = 0, at = null, id = null;
  const stop = () => { clearTimeout(t); t = 0; if (at) c.classList.remove("holding"); at = null; };
  c.addEventListener("pointerdown", (e) => {
    stop(); held = false; if (!e.isPrimary || e.button || e.target.closest("button")) return; const b = c.getBoundingClientRect(), p = { x: e.clientX - b.left, y: e.clientY - b.top }; id = resortAt(p); if (id == null) return;
    at = [e.clientX, e.clientY]; c.classList.add("holding"); t = setTimeout(() => { stop(); held = true; if (navigator.vibrate) navigator.vibrate(18); host.onHoldResort(id); }, 480);
  });
  c.addEventListener("pointermove", (e) => { if (at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 9) stop(); });
  ["pointerup", "pointercancel", "pointerleave"].forEach((n) => c.addEventListener(n, stop));
  c.addEventListener("contextmenu", (e) => { const b = c.getBoundingClientRect(), i = resortAt({ x: e.clientX - b.left, y: e.clientY - b.top }); if (i == null) return; e.preventDefault(); if (e.pointerType !== "touch" && !held) host.onHoldResort(i); }); // right click does the same on a computer
}
/** Dark or light map, following the rest of the app. */
export function setTheme(v) {
  const turned = dark !== v; dark = v; if (!M || !ready) return; if (turned) refreshSnow(); const p = (l, k, x) => M.setPaintProperty(l, k, x);
  p("bg", "background-color", Base.LAND[v ? 1 : 0]); Base.paint(M, v);
  p("topo", "raster-brightness-max", v ? 0.56 : 1); p("topo", "raster-saturation", v ? -0.92 : -0.3); p("topo", "raster-opacity", v ? 0.72 : 0.72); p("topo", "raster-contrast", v ? 0.1 : 0);
  p("shade", "hillshade-shadow-color", v ? (base === "map" ? "#1A212B" : "#0C1118") : "#24364F"); p("shade", "hillshade-highlight-color", v ? "#8896A8" : "#fff");
  p("trail", "line-color", v ? "#E0AE76" : "#7A3E00"); p("tour", "line-color", v ? "#FF7FB0" : "#C2185B"); p("lift", "line-color", v ? "#E9EDF2" : "#111"); Base.paintSki(M, v);
}
/** Ground height from the height tile; works offline in saved areas. */
export async function heightAt(lat, lon) {
  const r = lat * Math.PI / 180, X = (lon + 180) / 360, Y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2, n = 2 ** ZMAX, [z, x, y] = await source(ZMAX, Math.floor(X * n), Math.floor(Y * n)), k = `${z}/${x}/${y}`;
  await decoded(k); return engine({ op: "at", k, fx: X * 2 ** z - x, fy: Y * 2 ** z - y });
}
// ---- your position: a blue dot, a ring for how exact it is and a beam for the way you face ----
function drawMe() {
  const m = Gps.me;
  if (!M || !m) { if (dot) { dot.flat.remove(); dot.top.remove(); dot = null; drawPins(); } return; }
  if (!dot) {
    const f = document.createElement("div"), b = document.createElement("button"); f.className = "meflat"; f.innerHTML = '<i class="ring"></i><i class="beam"></i>'; b.className = "medot"; b.setAttribute("aria-label", T("You are here. Show the coordinates", "Jesteś tutaj. Pokaż współrzędne")); b.addEventListener("click", (e) => { e.stopPropagation(); host.onMe(); });
    const at = [m.lon, m.lat]; dot = { flat: new maplibregl.Marker({ element: f, rotationAlignment: "map", pitchAlignment: "map" }).setLngLat(at).addTo(M), top: new maplibregl.Marker({ element: b, opacityWhenCovered: "0.9" }).setLngLat(at).addTo(M) };
    drawPins(); aim();
  }
  dot.flat.setLngLat([m.lon, m.lat]); dot.top.setLngLat([m.lon, m.lat]); sizeMe();
}
function sizeMe() { if (!dot || !Gps.me) return; const px = Gps.me.acc * 2 / (40075016.686 * Math.cos(Gps.me.lat * Math.PI / 180) / (512 * 2 ** M.getZoom())), r = dot.flat.getElement().firstChild; r.style.width = r.style.height = `${Math.min(px, 3000)}px`; r.hidden = px < 26; }
function aim() { if (!dot) return; dot.flat.getElement().lastChild.hidden = Gps.heading == null; if (Gps.heading != null) dot.flat.setRotation(Gps.heading); }
function toMe() { const r = room(); M.easeTo({ center: [Gps.me.lon, Gps.me.lat], zoom: Math.max(13, M.getZoom()), offset: [(r.left - r.right) / 2, (r.top - r.bottom) / 2], duration: C().fade ? 600 : 0 }); }
const setFollow = (v) => { if (follow !== v) { follow = v; host.onFollow(v); } };
export const following = () => follow;
/** The arrow button: go to where you are and stay with you until the map is dragged. */
export function locate() { if (!M) return; Gps.start(true); setFollow(true); if (Gps.me) toMe(); }
/** Shows the dot without moving the map. */
export function showMe(tapped) { Gps.start(tapped); drawMe(); }
export function hideMe() { Gps.stop(); setFollow(false); drawMe(); }
export const me = () => Gps.me;
export const north = () => M && M.easeTo({ bearing: 0, duration: C().fade ? 300 : 0 });
let base = prefs.base;
export const baseNow = () => base;
export const isOpen = () => !!M;
export const bearing = () => (M ? M.getBearing() : 0);
export const resize = () => M && M.resize();
let drawn = "";
export function setSpots(s) { spots = s; const k = JSON.stringify([period, selected, !!dot, on.aval, s.map((x) => [x.p.id, x.p.name, x.p.kind, x.p.lat, x.p.lon, x.f && Math.round(sumFor(x.f) * 10), x.danger && [x.danger.n, x.danger.today]])]); if (k === drawn && pins.length) return; drawn = k; drawPins(); }
export function closeMap() { if (M) { M.remove(); M = null; dot = null; follow = false; window.__map = null; pins = []; lineId = null; selected = null; ready = false; jobs.length = 0; drawn = ""; held = false; } }
export function setBase(b, silent) {
  if (!silent) { prefs.base = b; host.savePrefs(); }
  base = b; if (!M || !ready) return b;
  M.setLayoutProperty("topo", "visibility", b === "topo" ? "visible" : "none");
  Base.ids.forEach((id) => M.setLayoutProperty(id, "visibility", b === "map" ? "visible" : "none"));
  M.setPaintProperty("shade", "hillshade-exaggeration", { topo: 0.3, map: 0.5 }[b] || 0.7); M.setPaintProperty("snow", "raster-opacity", { topo: 0.8, map: 0.7 }[b] || 0.62); if (!silent) setTheme(dark); host.onBase(b); return b;
}
export function set3d(v) { is3d = prefs.d3 = v; host.savePrefs(); if (!M || !ready) return; const ms = C().fade ? 500 : 0; if (v) { M.setTerrain({ source: "dem", exaggeration: 1.3 }); M.easeTo({ pitch: 55, duration: ms }); } else { M.setTerrain(null); M.easeTo({ pitch: 0, bearing: 0, duration: ms }); } host.on3d(v); }
export const toggle3d = () => set3d(!is3d);
export function setLayer(k, v) {
  on[k] = v; if (!M || !ready) return;
  if (k === "lines") { ["trail", "tour", "case", "piste", "lift", ...Base.skiIds].forEach((l) => M.setLayoutProperty(l, "visibility", v ? "visible" : "none")); M.setLayoutProperty("o-peak", "visibility", v ? "visible" : "none"); }
  else if (k === "resorts") M.setLayoutProperty("r-all", "visibility", v ? "visible" : "none");
  else if (k === "aval") drawPins(); else M.setLayoutProperty(k, "visibility", v ? "visible" : "none");
}
export function setPeriod(p) { period = p; refreshSnow(); drawPins(); }
export function refreshSnow() { binCache = {}; ver++; const s = M && ready && M.getSource("snow"); if (s) s.setTiles([snowURL()]); }
const sumFor = (f) => (period === "24h" ? f.next24 : period === "72h" ? f.next72 : period === "7d" ? f.days.slice(0, 7).reduce((a, d) => a + d.snow, 0) : (f.days[+period.slice(1)] || { snow: 0 }).snow);
export const periodSum = sumFor;
function drawPins() {
  if (!M) return; pins.forEach((m) => m.remove()); pins = [];
  spots.forEach((s) => {
    if (s.p.id === "here" && dot) return; // the blue dot already marks it, and more exactly
    const b = document.createElement("button"); b.className = `pin ${s.p.kind}${selected === s.p.id ? " sel" : ""}`;
    const v = s.f ? sumFor(s.f) : null, c = document.createElement("span"), t = document.createElement("small"); c.innerHTML = v == null ? "–" : `${v > 0 && v < 1 ? "<1" : Math.round(v)}<i>cm</i>`; t.textContent = s.p.name; b.append(c, t); b.setAttribute("aria-label", `${s.p.name}, ${cm(v)}`);
    if (on.aval && s.danger && s.danger.today) { const d = document.createElement("em"); d.textContent = s.danger.n; d.style.background = s.danger.color; d.style.color = s.danger.fg; c.append(d); }
    b.addEventListener("click", (e) => { e.stopPropagation(); host.onPin(s.p); });
    const m = new maplibregl.Marker({ element: b, anchor: "center", opacityWhenCovered: "0.9" }).setLngLat([s.p.lon, s.p.lat]).addTo(M); m.rank = selected === s.p.id ? 1e6 : s.f ? sumFor(s.f) : -1; pins.push(m);
  });
  if (ready) Base.without(M, spots.map((s) => s.p.name));
  spread();
}
export async function focus(p, jump) {
  selected = p ? p.id : null; if (!M || !ready) return; drawPins(); if (!p) return;
  if (p.id !== "here") setFollow(false); const r = room(), c = p.id === "here" && Gps.me ? Gps.me : p, z = Math.max(11.8, M.getZoom()); prepare(c);
  // Far away: go straight there. Gliding across half of Europe would load the whole way.
  const q = M.project([c.lon, c.lat]), W = M.getContainer(), far = Math.hypot(q.x - W.clientWidth / 2, q.y - W.clientHeight / 2) * 2 ** (z - M.getZoom()) > 4 * Math.max(W.clientWidth, W.clientHeight);
  M.easeTo({ center: [c.lon, c.lat], zoom: z, offset: [(r.left - r.right) / 2, (r.top - r.bottom) / 2], duration: jump || far || !C().fade ? 0 : 500 });
  loadGrid(p).then((ch) => { if (ch) refreshSnow(); host.onGrid(); });
  if (lineId === p.id) return; const o = await osmLines(p.near || p.id); if (!M || selected !== p.id) return;
  lineId = p.id;
  M.getSource("osm").setData({ type: "FeatureCollection", features: ((o && o.lines) || []).filter(([k]) => k === "t" || !ski.at).map(([k, g, c]) => ({ type: "Feature", properties: { k, g }, geometry: { type: "LineString", coordinates: c } })) });
  M.getSource("tops").setData({ type: "FeatureCollection", features: ((o && o.points) || []).filter((x) => x[2]).map(([lon, lat, n, e, t]) => ({ type: "Feature", properties: { n: e ? `${n}\n${e} m` : n, e, i: t === "hut" ? "hut" : "peak" }, geometry: { type: "Point", coordinates: [lon, lat] } })) });
}
