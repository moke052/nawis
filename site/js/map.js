// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// Snow map. Terrain, snow and slope angles are computed on the phone, so saved areas work with no signal.
import { T, cm, snowShare } from "./core.js";
import * as Base from "./base.js";
import * as Gps from "./gps.js";
import { grid, loadGrid, terrainTile, osmLines, prefs } from "./store.js";

const MODES = {
  outdoor: { pr: 1, d3: false, res: 128, snowMax: 10, slopeMax: 13, fade: 0, cache: 40, dem: 24, jobs: 1 },
  balanced: { pr: Math.min(2, devicePixelRatio || 2), d3: true, res: 256, snowMax: 12, slopeMax: 14, fade: 120, cache: 120, dem: 48, jobs: 2 },
  max: { pr: devicePixelRatio || 2, d3: true, res: 256, snowMax: 13, slopeMax: 15, fade: 250, cache: 300, dem: 80, jobs: 3 },
};
const C = () => MODES[prefs.perf] || MODES.balanced;
const SLOPE = [[27, 30, [242, 226, 74]], [30, 35, [245, 166, 35]], [35, 40, [232, 69, 44]], [40, 45, [181, 23, 158]], [45, 91, [61, 14, 107]]];
let M = null, host = null, spots = [], period = "72h", is3d = false, dark = false, dot = null, follow = false, selected = null, ver = 0, pins = [], peaks = [], binCache = {}, ready = false, lineId = null;
const on = { snow: true, slope: false, lines: true, aval: true };
export const layers = on;
export const getPeriod = () => period;

// ---- terrain ----
const dem = new Map();
function elevTile(k) {
  if (dem.has(k)) return dem.get(k);
  const p = terrainTile(k).then((b) => createImageBitmap(new Blob([b], { type: "image/png" }), { colorSpaceConversion: "none", premultiplyAlpha: "none" })).then((img) => {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, 256, 256).data, e = new Float32Array(65536);
    for (let i = 0; i < 65536; i++) e[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
    return e;
  });
  p.catch(() => dem.delete(k)); dem.set(k, p);
  while (dem.size > C().dem) dem.delete(dem.keys().next().value);
  return p;
}
/** Heights (N×N) for any tile; falls back to a coarser saved tile when the exact one isn't available. */
async function elevGrid(z, x, y, N) {
  let sz = z, sx = x, sy = y, e = null, err;
  while (sz >= 7) { try { e = await elevTile(`${sz}/${sx}/${sy}`); break; } catch (er) { err = er; if (sz <= 12 && navigator.onLine !== false) throw er; sz--; sx >>= 1; sy >>= 1; } }
  if (!e) throw err || new Error("no terrain");
  const f = 2 ** (z - sz), ox = (x - sx * f) * 256 / f, oy = (y - sy * f) * 256 / f, s = 256 / f / N, out = new Float32Array(N * N);
  if (f === 1 && N === 256) return e;
  for (let r = 0; r < N; r++) {
    const v = Math.max(0, Math.min(255, oy + (r + 0.5) * s - 0.5)), y0 = Math.floor(v), y1 = Math.min(255, y0 + 1), fy = v - y0;
    for (let c = 0; c < N; c++) {
      const u = Math.max(0, Math.min(255, ox + (c + 0.5) * s - 0.5)), x0 = Math.floor(u), x1 = Math.min(255, x0 + 1), fx = u - x0;
      out[r * N + c] = (e[y0 * 256 + x0] * (1 - fx) + e[y0 * 256 + x1] * fx) * (1 - fy) + (e[y1 * 256 + x0] * (1 - fx) + e[y1 * 256 + x1] * fx) * fy;
    }
  }
  return out;
}
// Per-pixel work runs a few tiles at a time so scrolling stays smooth.
let running = 0; const jobs = [];
const cpu = (fn, ac) => new Promise((res, rej) => { jobs.push(() => { if (ac && ac.signal.aborted) { rej(new Error("aborted")); return pump(); } running++; setTimeout(() => { try { res(fn()); } catch (e) { rej(e); } running--; pump(); }, 0); }); pump(); });
function pump() { while (running < C().jobs && jobs.length) jobs.pop()(); }
let empty = null;
const png = (c) => new Promise((r) => c.toBlob(r, "image/png")).then((b) => b.arrayBuffer());
const emptyTile = async () => { if (!empty) { const c = document.createElement("canvas"); c.width = c.height = 1; c.getContext("2d"); empty = png(c); } return { data: (await empty).slice(0) }; };
const soft = (fn) => async (params, ac) => { const [z, x, y] = params.url.split("//")[1].split("?")[0].split("/").map(Number); try { return await fn(z, x, y, ac); } catch (e) { if (ac && ac.signal.aborted) throw e; return emptyTile(); } };
const paint = (N, fn) => { const c = document.createElement("canvas"); c.width = c.height = N; const x = c.getContext("2d"), im = x.createImageData(N, N); fn(im.data); x.putImageData(im, 0, 0); return c; };

const slopeTile = soft(async (z, x, y, ac) => {
  const N = C().res, E = await elevGrid(z, x, y, N);
  return cpu(() => {
    const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 0.5) / 2 ** z))), px = 40075016.686 * Math.cos(lat) / (N * 2 ** z);
    return paint(N, (o) => {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const l = Math.max(0, c - 1), R = Math.min(N - 1, c + 1), u = Math.max(0, r - 1), d = Math.min(N - 1, r + 1);
        const a = Math.atan(Math.hypot((E[r * N + R] - E[r * N + l]) / ((R - l) * px), (E[d * N + c] - E[u * N + c]) / ((d - u) * px))) * 57.2958;
        const s = SLOPE.find((q) => a >= q[0] && a < q[1]); if (s) { const k = (r * N + c) * 4; o[k] = s[2][0]; o[k + 1] = s[2][1]; o[k + 2] = s[2][2]; o[k + 3] = 175; }
      }
    });
  }, ac).then(png).then((data) => ({ data }));
});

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
  const S = grid.step, n = 2 ** z, latOf = (yy) => Math.atan(Math.sinh(Math.PI * (1 - 2 * yy / n))) * 57.29578, w = x / n * 360 - 180, dl = 360 / n;
  let any = false; for (let i = Math.floor(latOf(y + 1) / S); i <= Math.ceil(latOf(y) / S) && !any; i++) for (let j = Math.floor(w / S); j <= Math.ceil((w + dl) / S); j++) if (grid.pts[`${i}:${j}`]) { any = true; break; }
  if (!any) return emptyTile();
  const N = C().res, E = await elevGrid(z, x, y, N);
  return cpu(() => paint(N, (o) => {
    const LUT = dark ? RAMP.dark : RAMP.light;
    for (let r = 0; r < N; r++) {
      const fi = latOf(y + (r + 0.5) / N) / S, i = Math.floor(fi), fy = fi - i; let lj = null, q;
      for (let c = 0; c < N; c++) {
        const fj = (w + dl * (c + 0.5) / N) / S, j = Math.floor(fj), fx = fj - j;
        if (j !== lj) { lj = j; q = [bins(`${i}:${j}`), bins(`${i}:${j + 1}`), bins(`${i + 1}:${j}`), bins(`${i + 1}:${j + 1}`)]; }
        const W = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy], h = Math.max(0, Math.min(NBIN - 1.001, E[r * N + c] / BIN)), b = Math.floor(h), f = h - b; let v = 0, ws = 0;
        for (let m = 0; m < 4; m++) if (q[m]) { ws += W[m]; v += W[m] * (q[m][b] * (1 - f) + q[m][b + 1] * f); }
        if (ws < 0.02) continue;
        const li = Math.min(320, Math.round(v / ws * 4)) * 4, k = (r * N + c) * 4; o[k] = LUT[li]; o[k + 1] = LUT[li + 1]; o[k + 2] = LUT[li + 2]; o[k + 3] = LUT[li + 3] * ws; // fades out where the forecast points end, instead of a hard edge
      }
    }
  }), ac).then(png).then((data) => ({ data }));
});
// 3D/hillshade source: the original tile, or one rebuilt from a coarser saved tile.
async function demTile(params) {
  const [z, x, y] = params.url.split("//")[1].split("/").map(Number);
  try { return { data: await terrainTile(`${z}/${x}/${y}`) }; } catch (e) { if (z <= 7) throw e; }
  const E = await elevGrid(z, x, y, 256);
  const c = paint(256, (o) => { for (let i = 0; i < 65536; i++) { const v = Math.max(0, E[i] + 32768); o[i * 4] = v >> 8; o[i * 4 + 1] = v & 255; o[i * 4 + 2] = (v % 1) * 256; o[i * 4 + 3] = 255; } });
  return { data: await png(c) };
}

// ---- map ----
let libP = null;
const lib = () => libP || (libP = new Promise((res, rej) => {
  if (window.maplibregl) return res();
  const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "vendor/maplibre-gl.css"; document.head.append(l);
  const s = document.createElement("script"); s.src = "vendor/maplibre-gl.js"; s.onload = () => { maplibregl.addProtocol("snow", snowTile); maplibregl.addProtocol("slope", slopeTile); maplibregl.addProtocol("dem", demTile); Object.entries(Base.protocols).forEach(([k, f]) => maplibregl.addProtocol(k, f)); res(); }; s.onerror = () => { libP = null; rej(new Error("map")); }; document.head.append(s);
}));
const snowURL = () => `snow://{z}/{x}/{y}?${period}${ver}`;
const raster = (url, max, attribution) => ({ type: "raster", tiles: [url], tileSize: 256, maxzoom: max, attribution });
export async function openMap(o) {
  host = o; spots = o.spots; await lib();
  if (M) return;
  const c = C(), d = { type: "raster-dem", tiles: ["dem://{z}/{x}/{y}"], tileSize: 256, encoding: "terrarium", minzoom: 7, maxzoom: 13 };
  const vis = (v) => ({ visibility: v ? "visible" : "none" }), line = (id, kind, paint) => ({ id, type: "line", source: "osm", filter: ["==", "k", kind], layout: { "line-cap": "round", "line-join": "round" }, paint });
  ready = false; is3d = !!prefs.d3; dark = o.dark;
  M = window.__map = new maplibregl.Map({
    container: "gl", attributionControl: false, maxPitch: 75, pixelRatio: c.pr, antialias: prefs.perf === "max", fadeDuration: c.fade, maxTileCacheSize: c.cache, refreshExpiredTiles: false, minZoom: 5,
    center: [19.95, 49.25], zoom: 9,
    style: { version: 8, glyphs: Base.GLYPHS, sources: {
      base: Base.source, keep: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      topo: raster("https://tile.opentopomap.org/{z}/{x}/{y}.png", 17, "© OpenStreetMap, OpenTopoMap (CC-BY-SA)"),
      dem: d, hs: { ...d }, osm: { type: "geojson", data: { type: "FeatureCollection", features: [] }, attribution: "© OpenStreetMap" },
      slope: { type: "raster", tiles: ["slope://{z}/{x}/{y}"], tileSize: 256, minzoom: 10, maxzoom: c.slopeMax },
      snow: { type: "raster", tiles: [snowURL()], tileSize: 256, minzoom: 6, maxzoom: c.snowMax, attribution: "Open-Meteo · Terrain: Mapzen/AWS" } },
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
      ...Base.names] },
  });
  Gps.listen({ seen: (m) => { drawMe(); if (follow) toMe(); host.onHere(m); }, fail: (e) => { drawMe(); setFollow(false); host.onNoGps(e); }, turned: aim });
  M.on("zoom", sizeMe); M.on("dragstart", () => setFollow(false));
  M.on("rotate", () => host.onRotate(M.getBearing()));
  const setup = () => {
    if (ready || !M) return; ready = true; M.addImage("peak", Base.peakIcon(), { pixelRatio: 2 });
    setBase(navigator.onLine === false && prefs.base === "topo" ? "map" : prefs.base, true); // the topo map can't be saved for offline
    Object.keys(on).forEach((k) => setLayer(k, on[k])); set3d(is3d); drawPins();
    setTheme(dark); drawMe(); if (Gps.on()) Gps.start(); else if (prefs.gps !== false && prefs.perf !== "outdoor") Gps.allowed().then((y) => y && M && Gps.start());
    if (host.focus) focus(host.focus, true);
    else { const near = spots.filter((s) => s.p.lat > 49 && s.p.lat < 49.9 && s.p.lon < 20.5 && s.p.lon > 18.5); if (near.length) { const b = new maplibregl.LngLatBounds(); near.forEach((s) => b.extend([s.p.lon, s.p.lat])); M.fitBounds(b, { padding: room(), duration: 0, maxZoom: 10.5 }); } }
    loadGrid(host.focus).then((ch) => { if (ch) refreshSnow(); host.onGrid(); });
  };
  M.on("style.load", setup); M.on("load", setup);
  M.on("moveend", spreadPeaks);
  M.on("click", () => host.onEmpty()); M.on("error", (e) => { if (!M.isStyleLoaded() && !ready) console.error(e.error && e.error.message); });
}
// Names in order of importance; one that would cover a pin or an earlier name stays hidden.
function spreadPeaks() {
  if (!M) return;
  // Pins first: the picked one, then the most snow. One that would overlap waits until you zoom in.
  const hit = (a, u) => a[0] < u[2] && a[2] > u[0] && a[1] < u[3] && a[3] > u[1], order = pins.slice().sort((a, b) => b.rank - a.rank), used = [];
  order.forEach((m) => {
    const el = m.getElement(), q = m.at = M.project(m.getLngLat()), up = el.matches(".sel") ? 66 : 20, b = [q.x - 21, q.y - up, q.x + 21, q.y + (up > 20 ? 6 : 20)], ok = !used.some((u) => hit(b, u));
    el.style.visibility = ok ? "" : "hidden"; if (ok) used.push(b);
  });
  // Then their names, where there is room.
  order.forEach((m) => { const el = m.getElement(), l = el.lastElementChild, w = l.textContent.length * 3.7 + 4, q = m.at, dy = el.matches(".sel") ? 8 : 21, b = [q.x - w, q.y + dy, q.x + w, q.y + dy + 16], ok = el.style.visibility !== "hidden" && (el.matches(".sel") || !used.some((u) => hit(b, u))); l.style.display = ok ? "" : "none"; if (ok) used.push(b); });
  const show = M.getZoom() >= 11, W = M.getContainer().clientWidth, H = M.getContainer().clientHeight;
  peaks.forEach((m) => {
    const el = m.getElement(); let ok = show;
    if (ok) { const q = M.project(m.getLngLat()), b = [q.x, q.y - 10, q.x + el.textContent.length * 7.4 + 6, q.y + 10]; ok = b[2] > 0 && b[0] < W && b[3] > 0 && b[1] < H && !used.some((u) => hit(b, u)); if (ok) used.push(b); }
    el.style.display = ok ? "" : "none"; m.shown = ok;
  });
  // Tell the background map where our pins and names are, so its own names make way.
  const spot = (m, t, a, o, p) => ({ type: "Feature", properties: { t, a, o, p }, geometry: { type: "Point", coordinates: m.getLngLat().toArray() } }), keep = [];
  pins.forEach((m) => { const el = m.getElement(); if (el.style.visibility === "hidden") return; keep.push(spot(m, "o", "center", [0, el.matches(".sel") ? -2.4 : 0], 18)); if (el.lastElementChild.style.display !== "none") keep.push(spot(m, el.lastElementChild.textContent, "top", [0, el.matches(".sel") ? 0.7 : 1.6], 3)); });
  if (dot) keep.push(spot(dot.top, "o", "center", [0, 0], 18));
  peaks.forEach((m) => { if (m.shown && on.lines) keep.push(spot(m, m.getElement().textContent.slice(2), "left", [1, 0], 3)); });
  const s = ready && M.getSource("keep"); if (s) s.setData({ type: "FeatureCollection", features: keep });
}
// Free part of the map, so the sheet never covers what was picked.
function room() {
  const p = host.pad(), W = M.getContainer().clientWidth, H = M.getContainer().clientHeight, b = Math.min(p.bottom, H * 0.55);
  return { top: Math.min(100, H * 0.12), bottom: b + 44, left: Math.min(p.left, W * 0.6) + 40, right: 84 };
}
/** Dark or light map, following the rest of the app. */
export function setTheme(v) {
  const turned = dark !== v; dark = v; if (!M || !ready) return; if (turned) refreshSnow(); const p = (l, k, x) => M.setPaintProperty(l, k, x);
  p("bg", "background-color", Base.LAND[v ? 1 : 0]); Base.paint(M, v);
  p("topo", "raster-brightness-max", v ? 0.56 : 1); p("topo", "raster-saturation", v ? -0.92 : -0.3); p("topo", "raster-opacity", v ? 0.72 : 0.72); p("topo", "raster-contrast", v ? 0.1 : 0);
  p("shade", "hillshade-shadow-color", v ? (base === "map" ? "#1A212B" : "#0C1118") : "#24364F"); p("shade", "hillshade-highlight-color", v ? "#8896A8" : "#fff");
  p("trail", "line-color", v ? "#E0AE76" : "#7A3E00"); p("tour", "line-color", v ? "#FF7FB0" : "#C2185B"); p("lift", "line-color", v ? "#E9EDF2" : "#111");
}
/** Ground height from the terrain tile; works offline in saved areas. */
export async function heightAt(lat, lon) {
  const z = 12, n = 2 ** z, r = lat * Math.PI / 180, fx = (lon + 180) / 360 * n, fy = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n, x = Math.floor(fx), y = Math.floor(fy), e = await elevGrid(z, x, y, 256);
  return e[Math.min(255, Math.floor((fy - y) * 256)) * 256 + Math.min(255, Math.floor((fx - x) * 256))];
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
export function setSpots(s) { spots = s; drawPins(); }
export function closeMap() { if (M) { M.remove(); M = null; dot = null; follow = false; window.__map = null; pins = []; peaks = []; lineId = null; selected = null; ready = false; jobs.length = 0; } }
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
  if (k === "lines") { ["trail", "tour", "case", "piste", "lift"].forEach((l) => M.setLayoutProperty(l, "visibility", v ? "visible" : "none")); peaks.forEach((m) => m.getElement().classList.toggle("off", !v)); }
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
  spreadPeaks();
}
export async function focus(p, jump) {
  selected = p ? p.id : null; if (!M || !ready) return; drawPins(); if (!p) return;
  if (p.id !== "here") setFollow(false); const r = room(), c = p.id === "here" && Gps.me ? Gps.me : p; M.easeTo({ center: [c.lon, c.lat], zoom: Math.max(11.8, M.getZoom()), offset: [(r.left - r.right) / 2, (r.top - r.bottom) / 2], duration: jump || !C().fade ? 0 : 700 });
  loadGrid(p).then((ch) => { if (ch) refreshSnow(); host.onGrid(); });
  if (lineId === p.id) return; const o = await osmLines(p.near || p.id); if (!M || selected !== p.id) return;
  lineId = p.id; peaks.forEach((m) => m.remove()); peaks = [];
  M.getSource("osm").setData({ type: "FeatureCollection", features: ((o && o.lines) || []).map(([k, g, c]) => ({ type: "Feature", properties: { k, g }, geometry: { type: "LineString", coordinates: c } })) });
  ((o && o.points) || []).filter((x) => x[2]).sort((a, b) => (b[4] === "hut") - (a[4] === "hut") || b[3] - a[3]).slice(0, 60).forEach(([lon, lat, n, e, t]) => {
    const d = document.createElement("div"); d.className = "peak" + (on.lines ? "" : " off"); d.textContent = `${t === "hut" ? "⌂" : "▲"} ${n}${e ? " " + e : ""}`;
    peaks.push(new maplibregl.Marker({ element: d, anchor: "left" }).setLngLat([lon, lat]).addTo(M));
  });
  spreadPeaks();
}
