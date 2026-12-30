// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// Snow map. Terrain, snow and slope angles are computed on the phone, so saved areas work with no signal.
import { T, cm, snowShare } from "./core.js";
import { grid, loadGrid, terrainTile, osmLines, prefs } from "./store.js";

const MODES = {
  outdoor: { pr: 1, d3: false, res: 128, snowMax: 10, slopeMax: 13, fade: 0, cache: 40, dem: 24, jobs: 1 },
  balanced: { pr: Math.min(2, devicePixelRatio || 2), d3: true, res: 256, snowMax: 12, slopeMax: 14, fade: 120, cache: 120, dem: 48, jobs: 2 },
  max: { pr: devicePixelRatio || 2, d3: true, res: 256, snowMax: 13, slopeMax: 15, fade: 250, cache: 300, dem: 80, jobs: 3 },
};
const C = () => MODES[prefs.perf] || MODES.balanced;
const SLOPE = [[27, 30, [242, 226, 74]], [30, 35, [245, 166, 35]], [35, 40, [232, 69, 44]], [40, 45, [181, 23, 158]], [45, 91, [61, 14, 107]]];
let M = null, host = null, spots = [], period = "72h", is3d = true, selected = null, ver = 0, pins = [], peaks = [], binCache = {}, ready = false, lineId = null;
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
const LUT = (() => {
  const st = [[0, [170, 215, 255, 0]], [0.6, [170, 215, 255, 0]], [1, [170, 215, 255, 95]], [3, [121, 184, 255, 150]], [10, [62, 124, 255, 185]], [20, [122, 77, 255, 195]], [35, [200, 69, 230, 205]], [60, [255, 79, 163, 215]], [80, [255, 79, 163, 225]]], l = new Uint8ClampedArray(321 * 4);
  for (let i = 0; i < 321; i++) { const v = i / 4; let s = 0; while (s < st.length - 2 && v > st[s + 1][0]) s++; const [a, A] = st[s], [b, B] = st[s + 1], f = Math.min(1, (v - a) / (b - a)); for (let c = 0; c < 4; c++) l[i * 4 + c] = A[c] + (B[c] - A[c]) * f; }
  return l;
})();
const snowTile = soft(async (z, x, y, ac) => {
  const S = grid.step, n = 2 ** z, latOf = (yy) => Math.atan(Math.sinh(Math.PI * (1 - 2 * yy / n))) * 57.29578, w = x / n * 360 - 180, dl = 360 / n;
  let any = false; for (let i = Math.floor(latOf(y + 1) / S); i <= Math.ceil(latOf(y) / S) && !any; i++) for (let j = Math.floor(w / S); j <= Math.ceil((w + dl) / S); j++) if (grid.pts[`${i}:${j}`]) { any = true; break; }
  if (!any) return emptyTile();
  const N = C().res, E = await elevGrid(z, x, y, N);
  return cpu(() => paint(N, (o) => {
    for (let r = 0; r < N; r++) {
      const fi = latOf(y + (r + 0.5) / N) / S, i = Math.floor(fi), fy = fi - i; let lj = null, q;
      for (let c = 0; c < N; c++) {
        const fj = (w + dl * (c + 0.5) / N) / S, j = Math.floor(fj), fx = fj - j;
        if (j !== lj) { lj = j; q = [bins(`${i}:${j}`), bins(`${i}:${j + 1}`), bins(`${i + 1}:${j}`), bins(`${i + 1}:${j + 1}`)]; }
        const W = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy], h = Math.max(0, Math.min(NBIN - 1.001, E[r * N + c] / BIN)), b = Math.floor(h), f = h - b; let v = 0, ws = 0;
        for (let m = 0; m < 4; m++) if (q[m]) { ws += W[m]; v += W[m] * (q[m][b] * (1 - f) + q[m][b + 1] * f); }
        if (ws < 0.25) continue;
        const li = Math.min(320, Math.round(v / ws * 4)) * 4, k = (r * N + c) * 4; o[k] = LUT[li]; o[k + 1] = LUT[li + 1]; o[k + 2] = LUT[li + 2]; o[k + 3] = LUT[li + 3];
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
  const s = document.createElement("script"); s.src = "vendor/maplibre-gl.js"; s.onload = () => { maplibregl.addProtocol("snow", snowTile); maplibregl.addProtocol("slope", slopeTile); maplibregl.addProtocol("dem", demTile); res(); }; s.onerror = () => { libP = null; rej(new Error("map")); }; document.head.append(s);
}));
const snowURL = () => `snow://{z}/{x}/{y}?${period}${ver}`;
const raster = (url, max, attribution) => ({ type: "raster", tiles: [url], tileSize: 256, maxzoom: max, attribution });
export async function openMap(o) {
  host = o; spots = o.spots; await lib();
  if (M) { M.resize(); refreshSnow(); drawPins(); if (o.focus) select(o.focus); return; }
  const c = C(), d = { type: "raster-dem", tiles: ["dem://{z}/{x}/{y}"], tileSize: 256, encoding: "terrarium", minzoom: 7, maxzoom: 13 };
  const vis = (v) => ({ visibility: v ? "visible" : "none" }), line = (id, kind, paint) => ({ id, type: "line", source: "osm", filter: ["==", "k", kind], layout: { "line-cap": "round", "line-join": "round" }, paint });
  ready = false; is3d = c.d3;
  M = window.__map = new maplibregl.Map({
    container: "gl", attributionControl: false, maxPitch: 75, pixelRatio: c.pr, antialias: prefs.perf === "max", fadeDuration: c.fade, maxTileCacheSize: c.cache, refreshExpiredTiles: false, minZoom: 5,
    center: [19.95, 49.25], zoom: 9,
    style: { version: 8, sources: {
      topo: raster("https://tile.opentopomap.org/{z}/{x}/{y}.png", 17, "© OpenStreetMap, OpenTopoMap (CC-BY-SA)"),
      dem: d, hs: { ...d }, osm: { type: "geojson", data: { type: "FeatureCollection", features: [] }, attribution: "© OpenStreetMap" },
      slope: { type: "raster", tiles: ["slope://{z}/{x}/{y}"], tileSize: 256, minzoom: 10, maxzoom: c.slopeMax },
      snow: { type: "raster", tiles: [snowURL()], tileSize: 256, minzoom: 6, maxzoom: c.snowMax, attribution: "Open-Meteo · Terrain: Mapzen/AWS" } },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": "#E9EEF4" } },
      { id: "topo", type: "raster", source: "topo", layout: vis(false) },
      { id: "shade", type: "hillshade", source: "hs", paint: { "hillshade-exaggeration": 0.7, "hillshade-shadow-color": "#24364F", "hillshade-highlight-color": "#fff" } },
      { id: "snow", type: "raster", source: "snow", paint: { "raster-opacity": 0.8, "raster-fade-duration": c.fade } },
      { id: "slope", type: "raster", source: "slope", layout: vis(false), paint: { "raster-opacity": 0.8 } },
      line("trail", "t", { "line-color": "#7A3E00", "line-width": 1.6, "line-dasharray": [2, 1.5] }),
      line("tour", "s", { "line-color": "#C2185B", "line-width": 2.2, "line-dasharray": [3, 1.5] }),
      line("piste", "d", { "line-color": ["match", ["get", "g"], "novice", "#1E9E4A", "easy", "#1565D8", "intermediate", "#D32F2F", "advanced", "#111", "expert", "#111", "#1565D8"], "line-width": 2.6 }),
      line("lift", "l", { "line-color": "#111", "line-width": 1.6 })] },
  });
  M.addControl(new maplibregl.NavigationControl({ showZoom: false, visualizePitch: true }), "top-right");
  M.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), "top-right");
  M.addControl(new maplibregl.AttributionControl({ compact: true }), "top-right");
  M.once("idle", () => { const a = document.querySelector(".maplibregl-ctrl-attrib"); if (a) { a.classList.remove("maplibregl-compact-show"); a.removeAttribute("open"); } });
  const setup = () => {
    if (ready || !M) return; ready = true;
    setBase(navigator.onLine === false ? "relief" : prefs.base, true);
    Object.keys(on).forEach((k) => setLayer(k, on[k])); set3d(is3d); drawPins();
    if (host.focus) select(host.focus, true);
    else { const near = spots.filter((s) => s.p.lat > 49 && s.p.lat < 49.9 && s.p.lon < 20.5 && s.p.lon > 18.5); if (near.length) { const b = new maplibregl.LngLatBounds(); near.forEach((s) => b.extend([s.p.lon, s.p.lat])); M.fitBounds(b, { padding: { top: 130, bottom: 260, left: 40, right: 60 }, duration: 0, maxZoom: 10.5 }); } }
    loadGrid(host.focus).then((ch) => { if (ch) refreshSnow(); host.onGrid(); });
  };
  M.on("style.load", setup); M.on("load", setup);
  M.on("moveend", spreadPeaks);
  M.on("click", () => host.onSelect(null)); M.on("error", () => {});
}
// Names in order of importance; one that would cover a pin or an earlier name stays hidden.
function spreadPeaks() {
  if (!M) return; const show = M.getZoom() >= 11, W = M.getContainer().clientWidth, H = M.getContainer().clientHeight;
  const used = pins.map((m) => { const q = M.project(m.getLngLat()); return [q.x - 36, q.y - 36, q.x + 36, q.y + 2]; });
  peaks.forEach((m) => {
    const el = m.getElement(); let ok = show;
    if (ok) { const q = M.project(m.getLngLat()), b = [q.x, q.y - 10, q.x + el.textContent.length * 7.4 + 6, q.y + 10]; ok = b[2] > 0 && b[0] < W && b[3] > 0 && b[1] < H && !used.some((u) => b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]); if (ok) used.push(b); }
    el.style.display = ok ? "" : "none";
  });
}
export function closeMap() { if (M) { M.remove(); M = null; window.__map = null; pins = []; peaks = []; lineId = null; selected = null; ready = false; jobs.length = 0; } }
export function setBase(b, silent) {
  if (!silent) { prefs.base = b; host.savePrefs(); }
  if (!M || !ready) return b;
  M.setLayoutProperty("topo", "visibility", b === "topo" ? "visible" : "none");
  M.setPaintProperty("shade", "hillshade-exaggeration", b === "topo" ? 0.3 : 0.7); M.setPaintProperty("snow", "raster-opacity", b === "relief" ? 0.62 : 0.8); host.onBase(b); return b;
}
export function set3d(v) { is3d = v; if (!M || !ready) return; const ms = C().fade ? 500 : 0; if (v) { M.setTerrain({ source: "dem", exaggeration: 1.3 }); M.easeTo({ pitch: 55, duration: ms }); } else { M.setTerrain(null); M.easeTo({ pitch: 0, bearing: 0, duration: ms }); } host.on3d(v); }
export const toggle3d = () => set3d(!is3d);
export function setLayer(k, v) {
  on[k] = v; if (!M || !ready) return;
  if (k === "lines") { ["trail", "tour", "piste", "lift"].forEach((l) => M.setLayoutProperty(l, "visibility", v ? "visible" : "none")); peaks.forEach((m) => m.getElement().classList.toggle("off", !v)); }
  else if (k === "aval") drawPins(); else M.setLayoutProperty(k, "visibility", v ? "visible" : "none");
}
export function setPeriod(p) { period = p; refreshSnow(); drawPins(); }
export function refreshSnow() { binCache = {}; ver++; const s = M && ready && M.getSource("snow"); if (s) s.setTiles([snowURL()]); }
const sumFor = (f) => (period === "24h" ? f.next24 : period === "72h" ? f.next72 : period === "7d" ? f.days.slice(0, 7).reduce((a, d) => a + d.snow, 0) : (f.days[+period.slice(1)] || { snow: 0 }).snow);
export const periodSum = sumFor;
function drawPins() {
  if (!M) return; pins.forEach((m) => m.remove()); pins = [];
  spots.forEach((s) => {
    const b = document.createElement("button"); b.className = "pin" + (selected === s.p.id ? " sel" : "");
    if (on.aval && s.danger && s.danger.today) { const d = document.createElement("i"); d.textContent = s.danger.n; d.style.background = s.danger.color; d.style.color = s.danger.fg; b.append(d); }
    const t = document.createElement("span"); t.textContent = s.f ? cm(sumFor(s.f)) : "—"; b.append(t); b.setAttribute("aria-label", s.p.name);
    b.addEventListener("click", (e) => { e.stopPropagation(); select(s.p); });
    pins.push(new maplibregl.Marker({ element: b, anchor: "bottom", opacityWhenCovered: "0.9" }).setLngLat([s.p.lon, s.p.lat]).addTo(M));
  });
}
export async function select(p, jump) {
  selected = p.id; drawPins(); host.onSelect(p);
  M.easeTo({ center: [p.lon, p.lat], zoom: Math.max(jump ? 12 : 11.5, M.getZoom()), offset: [0, -110], duration: jump || !C().fade ? 0 : 700 });
  loadGrid(p).then((ch) => { if (ch) refreshSnow(); host.onGrid(); });
  if (lineId === p.id) return; const o = await osmLines(p.id); if (!M || selected !== p.id) return;
  lineId = p.id; peaks.forEach((m) => m.remove()); peaks = [];
  M.getSource("osm").setData({ type: "FeatureCollection", features: ((o && o.lines) || []).map(([k, g, c]) => ({ type: "Feature", properties: { k, g }, geometry: { type: "LineString", coordinates: c } })) });
  ((o && o.points) || []).filter((x) => x[2]).sort((a, b) => (b[4] === "hut") - (a[4] === "hut") || b[3] - a[3]).slice(0, 60).forEach(([lon, lat, n, e, t]) => {
    const d = document.createElement("div"); d.className = "peak" + (on.lines ? "" : " off"); d.textContent = `${t === "hut" ? "⌂" : "▲"} ${n}${e ? " " + e : ""}`;
    peaks.push(new maplibregl.Marker({ element: d, anchor: "left" }).setLngLat([lon, lat]).addTo(M));
  });
  spreadPeaks();
}
