// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// Makes small map tiles of every ski run and lift from OpenSkiData's downloads (ODbL, https://openskidata.org/). One zoom level (10),
// one layer "ski": k = d run, s touring route, n cross-country, l lift; c = colour of the run; n = name.
// Run by hand: node scripts/ski-tiles.mjs site/data/ski   (downloads about 300 MB; they allow one automatic download a day)
import { mkdir, writeFile, rm } from "node:fs/promises";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
const Z = 10, N = 2 ** Z, EXT = 8192, BUF = 96, TOL = 1.4; // units of about 3 m in the Alps
const SRC = "https://tiles.openskimap.org/geojson/";

// ---- geometry in tile units over the whole world ----
const px = ([lon, lat]) => { const s = Math.sin(Math.max(-85, Math.min(85, lat)) * Math.PI / 180); return [(lon + 180) / 360 * N * EXT, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N * EXT]; };
/** Leaves out points that don't change the line (Douglas–Peucker, without recursion). */
export function simplify(p, tol = TOL) {
  if (p.length < 3) return p; const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const todo = [[0, p.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop(), [ax, ay] = p[a], dx = p[b][0] - ax, dy = p[b][1] - ay, L = dx * dx + dy * dy; let m = tol, k = 0;
    for (let i = a + 1; i < b; i++) { const t = L ? Math.max(0, Math.min(1, ((p[i][0] - ax) * dx + (p[i][1] - ay) * dy) / L)) : 0, d = Math.hypot(p[i][0] - ax - t * dx, p[i][1] - ay - t * dy); if (d > m) { m = d; k = i; } }
    if (k) { keep[k] = 1; todo.push([a, k], [k, b]); }
  }
  return p.filter((_, i) => keep[i]);
}
/** The parts of a line inside a box. */
export function clip(p, x0, y0, x1, y1) {
  const out = []; let cur = null;
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1], dx = p[i][0] - ax, dy = p[i][1] - ay; let a = 0, b = 1, ok = true;
    for (const [q, r] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) { if (q === 0) { if (r < 0) ok = false; } else { const t = r / q; if (q < 0) a = Math.max(a, t); else b = Math.min(b, t); } }
    if (!ok || a > b) { cur = null; continue; }
    if (!cur || a > 0) out.push(cur = [[ax + a * dx, ay + a * dy]]);
    cur.push([ax + b * dx, ay + b * dy]); if (b < 1) cur = null;
  }
  return out;
}

// ---- Mapbox vector tile, just the parts we need ----
const varint = (o, v) => { while (v > 127) { o.push(v & 127 | 128); v = Math.floor(v / 128); } o.push(v); };
const field = (o, n, bytes) => { varint(o, n << 3 | 2); varint(o, bytes.length); for (const b of bytes) o.push(b); };
const text = new TextEncoder(), zig = (v) => (v < 0 ? -v * 2 - 1 : v * 2);
/** features: [{ tags: { k, c, n }, lines: [[[x, y], …], …] }] in tile units. */
export function encode(features) {
  const layer = [], keys = [], vals = [], idx = (list, v) => { let i = list.indexOf(v); if (i < 0) i = list.push(v) - 1; return i; }, valAt = new Map();
  varint(layer, 15 << 3); varint(layer, 2); field(layer, 1, text.encode("ski"));
  for (const f of features) {
    const g = []; let cx = 0, cy = 0, any = false;
    for (const l of f.lines) {
      const q = []; for (const [x, y] of l) { const r = [Math.round(x), Math.round(y)], w = q[q.length - 1]; if (!w || w[0] !== r[0] || w[1] !== r[1]) q.push(r); } if (q.length < 2) continue; any = true;
      varint(g, 1 << 3 | 1); varint(g, zig(q[0][0] - cx)); varint(g, zig(q[0][1] - cy)); [cx, cy] = q[0]; varint(g, (q.length - 1) << 3 | 2);
      for (let i = 1; i < q.length; i++) { varint(g, zig(q[i][0] - cx)); varint(g, zig(q[i][1] - cy)); [cx, cy] = q[i]; }
    }
    if (!any) continue; const t = [], o = [];
    for (const [k, v] of Object.entries(f.tags)) if (v) { varint(t, idx(keys, k)); let i = valAt.get(v); if (i == null) { i = vals.push(v) - 1; valAt.set(v, i); } varint(t, i); }
    field(o, 2, t); varint(o, 3 << 3); varint(o, 2); field(o, 4, g); field(layer, 2, o);
  }
  keys.forEach((k) => field(layer, 3, text.encode(k))); vals.forEach((v) => { const o = []; field(o, 1, text.encode(v)); field(layer, 4, o); });
  varint(layer, 5 << 3); varint(layer, EXT); const out = []; field(out, 3, layer); return Uint8Array.from(out);
}

// ---- from OpenSkiData's features to ours ----
const EASY = { europe: { novice: "g", easy: "b", intermediate: "r" }, japan: { novice: "g", easy: "g", intermediate: "r" }, north_america: { novice: "g", easy: "g", intermediate: "b" } };
export const colour = (p) => ({ advanced: "k", expert: "k", freeride: "o", extreme: "o" }[p.difficulty] || (EASY[p.difficultyConvention] || EASY.europe)[p.difficulty] || "x");
export function tags(f) {
  const p = f.properties || {}; if (p.status && p.status !== "operating") return null; const n = String(p.name || p.ref || "").slice(0, 48);
  if (p.type === "lift" || p.liftType) return /^(railway)$/.test(p.liftType) ? null : { k: "l", n };
  const u = p.uses || []; if (u.includes("downhill")) return { k: "d", c: colour(p), n }; if (u.includes("skitour")) return { k: "s", n }; if (u.includes("nordic")) return { k: "n" }; return null;
}
/** Adds one feature to the tiles it crosses. */
export function add(tiles, f) {
  const t = tags(f), g = f.geometry; if (!t || !g) return 0; const lines = g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : []; let n = 0;
  for (const l of lines) {
    if (l.length < 2 || !l.every((c) => Number.isFinite(c[0]) && Number.isFinite(c[1]))) continue; const p = simplify(l.map(px)); n++;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of p) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
    for (let x = Math.floor((a - BUF) / EXT); x <= Math.floor((c + BUF) / EXT); x++) for (let y = Math.floor((b - BUF) / EXT); y <= Math.floor((d + BUF) / EXT); y++) {
      const ox = x * EXT, oy = y * EXT, parts = clip(p, ox - BUF, oy - BUF, ox + EXT + BUF, oy + EXT + BUF).map((q) => q.map(([u, v]) => [u - ox, v - oy])); if (!parts.length) continue;
      const k = `${x}/${y}`, m = tiles.get(k) || new Map(), key = `${t.k}|${t.c || ""}|${t.n || ""}`; if (!tiles.has(k)) tiles.set(k, m); const e = m.get(key); if (e) e.lines.push(...parts); else m.set(key, { tags: t, lines: parts });
    }
  }
  return n;
}
/** Reads a big FeatureCollection line by line (OpenSkiData writes one feature per line). */
async function read(url, on) {
  const r = await fetch(url, { headers: { "User-Agent": "Nawis (https://github.com/moke052/nawis)" }, signal: AbortSignal.timeout(600000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
  let n = 0; for await (const l of createInterface({ input: Readable.fromWeb(r.body), crlfDelay: Infinity })) { const s = l.replace(/^,|,$/g, ""); if (s[0] !== "{" || s.slice(0, 60).includes("FeatureCollection")) continue; on(JSON.parse(s)); n++; } return n;
}
export async function build(dir, { min = 50000, now = Date.now() } = {}) {
  const tiles = new Map(); let lines = 0; const seen = [];
  for (const f of ["runs", "lifts"]) seen.push(await read(`${SRC}${f}.geojson`, (x) => { lines += add(tiles, x); }));
  if (lines < min) throw new Error(`only ${lines} lines from ${seen.join(" + ")} features`);
  await rm(dir, { recursive: true, force: true }); const has = {}; let bytes = 0, big = 0;
  for (const [k, m] of tiles) {
    const b = encode([...m.values()]), [x, y] = k.split("/"); if (b.length < 40) continue; await mkdir(`${dir}/${Z}/${x}`, { recursive: true }); await writeFile(`${dir}/${Z}/${x}/${y}.pbf`, b); (has[x] ||= []).push(+y); bytes += b.length; big = Math.max(big, b.length);
  }
  await writeFile(`${dir}/index.json`, JSON.stringify({ at: now, licence: "ODbL 1.0, https://opendatacommons.org/licenses/odbl/1-0/", credits: "Data from OpenSkiData / OpenSkiMap.org, © OpenStreetMap contributors (ODbL)", tiles: has }));
  return { features: seen, lines, tiles: Object.values(has).flat().length, mb: +(bytes / 1e6).toFixed(1), biggestKB: Math.round(big / 1024) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(await build(process.argv[2] || "site/data/ski"));
