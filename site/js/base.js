// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// The plain background map: OpenStreetMap data from OpenFreeMap, drawn in our own quiet colours.
// Saved areas carry their tiles and lettering with them, so this map also works with no signal.
import { T } from "./core.js";
import { baseTile, glyphs, skiTile } from "./store.js";

export const protocols = { vt: async (q, ac) => ({ data: await baseTile(q.url.slice(5), ac && ac.signal) }), gl: async (q) => ({ data: await glyphs(q.url.slice(5)) }), ski: async (q, ac) => ({ data: await skiTile(q.url.slice(6), ac && ac.signal) }) };
/** Ski runs and lifts everywhere, from OpenSkiMap's open data (scripts/ski-tiles.mjs). */
export const skiSource = { type: "vector", tiles: ["ski://{z}/{x}/{y}"], minzoom: 10, maxzoom: 10 };
export const source = { type: "vector", tiles: ["vt://{z}/{x}/{y}"], minzoom: 0, maxzoom: 14 };
export const GLYPHS = "gl://{fontstack}/{range}.pbf";

const R = ["Noto Sans Regular"], B = ["Noto Sans Bold"], I = ["Noto Sans Italic"];
const by = (...stops) => ["interpolate", ["exponential", 1.5], ["zoom"], ...stops], cls = (...c) => ["in", ["get", "class"], ["literal", c]];
const poly = ["==", ["geometry-type"], "Polygon"], onLand = ["!=", ["get", "brunnel"], "tunnel"];
const fill = (id, layer, filter, extra) => ({ id, type: "fill", source: "base", "source-layer": layer, ...(filter && { filter }), ...extra });
const road = (id, filter, width, extra) => ({ id, type: "line", source: "base", "source-layer": "transportation", filter: ["all", filter, onLand], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-width": width }, ...extra });
const text = (id, layer, filter, size, font, extra = {}, layout = {}) => ({ id, type: "symbol", source: "base", "source-layer": layer, ...(filter && { filter }), layout: { "text-field": ["get", "name"], "text-font": font, "text-size": size, "text-max-width": 8, "text-padding": 6, ...layout }, paint: { "text-halo-width": 1.3 }, ...extra });
const MOTOR = cls("motorway", "trunk"), MAJOR = cls("primary", "secondary"), MINOR = cls("tertiary", "minor");

/** Land cover: goes under the terrain shading and the snow. */
export const ground = [
  fill("b-home", "landuse", cls("residential", "suburb", "neighbourhood", "commercial", "industrial", "retail")),
  fill("b-grass", "landcover", cls("grass", "farmland", "wetland")),
  fill("b-park", "park", poly, { maxzoom: 11 }),
  fill("b-wood", "landcover", cls("wood")),
  fill("b-rock", "landcover", cls("rock", "sand")),
  fill("b-ice", "landcover", cls("ice")),
];
/** Water, roads and borders: above the snow, so you can still find your way. */
export const lines = [
  fill("b-water", "water", onLand),
  { id: "b-river", type: "line", source: "base", "source-layer": "waterway", minzoom: 9, filter: ["all", cls("river", "stream", "canal"), onLand], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-width": by(9, 0.5, 14, ["match", ["get", "class"], "river", 3, 1.2], 17, ["match", ["get", "class"], "river", 8, 3]) } },
  fill("b-house", "building", null, { minzoom: 14.5 }),
  road("b-path", cls("path", "track"), by(13, 0.6, 17, 2), { minzoom: 13, layout: {} }),
  road("b-rail", cls("rail"), by(9, 0.6, 15, 1.6), { minzoom: 9, layout: {} }),
  road("b-minor2", MINOR, by(10, 0.8, 13, 2.4, 17, 13), { minzoom: 10 }),
  road("b-major2", MAJOR, by(7, 0.9, 12, 3.6, 17, 18), { minzoom: 7 }),
  road("b-motor2", MOTOR, by(5, 1.2, 12, 5, 17, 22), { minzoom: 5 }),
  road("b-minor", MINOR, by(10, 0.3, 13, 1.4, 17, 11), { minzoom: 11 }),
  road("b-major", MAJOR, by(7, 0.4, 12, 2.4, 17, 16), { minzoom: 7 }),
  road("b-motor", MOTOR, by(5, 0.6, 12, 3.6, 17, 20), { minzoom: 5 }),
  { id: "b-border", type: "line", source: "base", "source-layer": "boundary", filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1]], layout: { "line-join": "round" }, paint: { "line-width": by(5, 0.9, 12, 2), "line-dasharray": [4, 2] } },
];
/** Names. Later ones win when two collide; the last two are invisible and hold the space of our own pins. */
export const names = [
  text("b-road-name", "transportation_name", cls("motorway", "trunk", "primary", "secondary", "tertiary", "minor"), 11, R, { minzoom: 13 }, { "symbol-placement": "line", "symbol-spacing": 320 }),
  text("b-lake", "water_name", ["==", ["geometry-type"], "Point"], 12, I, { minzoom: 11 }),
  text("b-peak", "mountain_peak", ["has", "name"], 12, B, { minzoom: 11 }, { "icon-image": "peak", "icon-anchor": "bottom", "text-anchor": "top", "text-offset": [0, 0.15], "symbol-sort-key": ["-", 0, ["coalesce", ["get", "ele"], 0]] }),
  text("b-village", "place", cls("village", "suburb"), by(10, 11, 14, 14), R, { minzoom: 10.5 }),
  { id: "r-all", type: "symbol", source: "all", minzoom: 5, layout: { "icon-image": "resort", "icon-size": by(5, 0.6, 10, 1), "icon-padding": 3, "text-field": ["get", "n"], "text-font": B, "text-size": by(5, 10.5, 12, 13), "text-anchor": "top", "text-offset": [0, 0.85], "text-max-width": 9, "text-optional": true, "text-padding": 4, "symbol-sort-key": ["-", 0, ["get", "l"]] }, paint: { "text-halo-width": 1.4 } },
  text("b-town", "place", cls("town"), by(8, 11.5, 14, 17), R, { minzoom: 7.5 }),
  text("b-city", "place", cls("city"), by(5, 12, 11, 20), B, { maxzoom: 14 }, { "symbol-sort-key": ["coalesce", ["get", "rank"], 20] }),
  text("b-country", "place", cls("country"), by(4, 12, 7, 17), B, { maxzoom: 7 }),
  // Summits and huts around the place that is open
  { id: "o-peak", type: "symbol", source: "tops", minzoom: 10.5, layout: { "icon-image": ["get", "i"], "icon-anchor": "bottom", "text-field": ["get", "n"], "text-font": B, "text-size": 12, "text-anchor": "top", "text-offset": [0, 0.15], "text-max-width": 8, "text-padding": 6, "symbol-sort-key": ["case", ["==", ["get", "i"], "hut"], -9999, ["-", 0, ["get", "e"]]] }, paint: { "text-halo-width": 1.3 } },
  ...[["b-keep", 3], ["b-pins", 18]].map(([id, p]) => ({ id, type: "symbol", source: "keep", filter: ["==", ["get", "p"], p], layout: { "text-field": ["get", "t"], "text-font": B, "text-size": 13, "text-anchor": ["get", "a"], "text-offset": ["get", "o"], "text-max-width": 40, "text-padding": p, "text-allow-overlap": true }, paint: { "text-opacity": 0 } })),
];
export const ids = [...ground, ...lines, ...names].map((l) => l.id).filter((i) => i !== "r-all" && i !== "o-peak");
// Runs, touring routes, cross-country and lifts. k: kind, c: colour of the run, n: name.
const w = (a, b, c) => by(10, a, 13, b, 17, c), sk = (id, k, paint, extra) => ({ id, type: "line", source: "ski", "source-layer": "ski", minzoom: 10, filter: ["==", ["get", "k"], k], layout: { "line-cap": "round", "line-join": "round" }, paint, ...extra });
const along = (id, k, zoom) => ({ id, type: "symbol", source: "ski", "source-layer": "ski", minzoom: zoom, filter: ["all", ["==", ["get", "k"], k], ["has", "n"]], layout: { "symbol-placement": "line", "symbol-spacing": 260, "text-field": ["get", "n"], "text-font": B, "text-size": 11.5, "text-padding": 3 }, paint: { "text-halo-width": 1.5 } });
export const skiLines = [
  sk("s-cross", "n", { "line-width": w(0.5, 1.4, 3), "line-dasharray": [2, 1.6] }, { minzoom: 11, layout: {} }),
  sk("s-case", "d", { "line-width": w(1.6, 4.6, 11), "line-opacity": 0.55 }),
  sk("s-run", "d", { "line-width": w(0.9, 2.7, 7) }),
  sk("s-tour", "s", { "line-width": w(0.8, 2.3, 5), "line-dasharray": [3, 1.5] }, { layout: {} }),
  sk("s-lift", "l", { "line-width": w(0.6, 1.7, 3) }),
  along("s-name", "d", 13.5), along("s-liftname", "l", 13.5),
];
export const skiIds = skiLines.map((l) => l.id);
/** Runs in their usual colours; black turns light on the dark map so it can still be seen. */
export function paintSki(M, dark) {
  const run = ["match", ["get", "c"], "g", dark ? "#3CC46B" : "#1E9E4A", "b", dark ? "#4C9BFF" : "#1565D8", "r", dark ? "#FF5A52" : "#D32F2F", "k", dark ? "#0B0D10" : "#111111", "o", "#F08A00", dark ? "#AAB3BF" : "#6B7280"], halo = dark ? "rgba(20,25,32,.92)" : "rgba(255,255,255,.94)";
  M.setPaintProperty("s-run", "line-color", run); M.setPaintProperty("s-case", "line-color", dark ? ["match", ["get", "c"], "k", "#F2F4F7", "#FFFFFF"] : "#FFFFFF"); M.setPaintProperty("s-case", "line-opacity", dark ? ["match", ["get", "c"], "k", 0.95, 0.35] : 0.6);
  M.setPaintProperty("s-tour", "line-color", dark ? "#FF7FB0" : "#C2185B"); M.setPaintProperty("s-cross", "line-color", dark ? "#5FD3C4" : "#0B8577"); M.setPaintProperty("s-lift", "line-color", dark ? "#E9EDF2" : "#111111");
  M.setPaintProperty("s-name", "text-color", ["match", ["get", "c"], "k", dark ? "#FFFFFF" : "#111111", run]); M.setPaintProperty("s-liftname", "text-color", dark ? "#E9EDF2" : "#222222"); M.setPaintProperty("r-all", "text-color", dark ? "#9CCBFF" : "#0B4FA8");
  M.setPaintProperty("o-peak", "text-color", dark ? "#FFF6E9" : "#3A2610"); ["s-name", "s-liftname", "r-all", "o-peak"].forEach((l) => M.setPaintProperty(l, "text-halo-color", halo));
}

// [light, dark]
const FILL = { "b-home": ["#EDEAE4", "#454C57"], "b-grass": ["#E4EED6", "#38463F"], "b-park": ["#DDEBCD", "#36473E"], "b-wood": ["#CFE3BD", "#30453A"], "b-rock": ["#E6E3DC", "#434852"], "b-ice": ["#EEF6FB", "#44515E"], "b-water": ["#8FCBEE", "#1D5F94"], "b-house": ["#E0DCD4", "#434952"] };
const LINE = { "b-river": ["#8FCBEE", "#3F83B5"], "b-path": ["#B9AE9C", "#6E7884"], "b-rail": ["#B4B0A9", "#5F6772"], "b-minor2": ["#D3CEC4", "#262B32"], "b-major2": ["#CFC7B6", "#23282F"], "b-motor2": ["#E2B552", "#23282F"], "b-minor": ["#FFFFFF", "#76808D"], "b-major": ["#FFFFFF", "#939DAA"], "b-motor": ["#FFDD8A", "#C9AE6A"], "b-border": ["#9A8FA6", "#8D93A8"] };
const TEXT = { "b-road-name": ["#6B665D", "#C3CAD3"], "b-lake": ["#2C6E9B", "#8FC4EA"], "b-peak": ["#4A3215", "#F3E9DA"], "b-village": ["#3A3D42", "#E4E8EE"], "b-town": ["#2E3136", "#E8ECF1"], "b-city": ["#16181B", "#FFFFFF"], "b-country": ["#4A4D52", "#E8ECF1"] };
export const LAND = ["#F6F2EA", "#3A414B"];
export function paint(M, dark) {
  const i = dark ? 1 : 0, set = (o, k) => Object.entries(o).forEach(([id, c]) => M.setPaintProperty(id, k, c[i]));
  set(FILL, "fill-color"); set(LINE, "line-color"); set(TEXT, "text-color");
  const name = ["coalesce", ["get", T("name:en", "name:pl")], ["get", "name"]], local = ["coalesce", ["get", T("name:latin", "name:pl")], ["get", "name"]];
  Object.keys(TEXT).forEach((id) => { M.setPaintProperty(id, "text-halo-color", dark ? "rgba(20,25,32,.9)" : "rgba(255,255,255,.92)"); M.setLayoutProperty(id, "text-field", id === "b-peak" ? ["case", ["has", "ele"], ["concat", local, "\n", ["to-string", ["get", "ele"]], " m"], local] : id === "b-city" || id === "b-country" ? name : local); });
}
/** Leaves out town and summit names that our own pins already show. */
export function without(M, taken) {
  const free = ["all", ["!", ["in", ["get", "name"], ["literal", taken]]], ["!", ["in", ["coalesce", ["get", "name:pl"], ""], ["literal", taken]]]];
  names.filter((l) => TEXT[l.id] && (l["source-layer"] === "place" || l.id === "b-peak")).forEach((l) => M.setFilter(l.id, ["all", l.filter, free]));
}
/** A small blue disc with a gondola, for resorts that aren't on your list. */
export function resortIcon() {
  const c = document.createElement("canvas"); c.width = c.height = 40; const x = c.getContext("2d");
  x.beginPath(); x.arc(20, 20, 17, 0, 7); x.fillStyle = "#0A6CF0"; x.fill(); x.lineWidth = 3; x.strokeStyle = "#fff"; x.stroke();
  x.lineWidth = 2.4; x.lineCap = "round"; x.beginPath(); x.moveTo(11, 14); x.lineTo(29, 10.5); x.moveTo(20, 12.500); x.lineTo(20, 17); x.stroke(); x.fillStyle = "#fff"; x.beginPath(); x.roundRect ? x.roundRect(12.500, 17, 15, 11, 3) : x.rect(12.500, 17, 15, 11); x.fill();
  return x.getImageData(0, 0, 40, 40);
}
/** A small house for mountain huts. */
export function hutIcon() {
  const c = document.createElement("canvas"); c.width = c.height = 36; const x = c.getContext("2d");
  x.beginPath(); x.moveTo(18, 6); x.lineTo(32, 18); x.lineTo(28, 18); x.lineTo(28, 31); x.lineTo(8, 31); x.lineTo(8, 18); x.lineTo(4, 18); x.closePath(); x.lineJoin = "round"; x.lineWidth = 5; x.strokeStyle = "#fff"; x.stroke(); x.fillStyle = "#B4552D"; x.fill(); x.fillStyle = "#fff"; x.fillRect(15, 22, 6, 9);
  return x.getImageData(0, 0, 36, 36);
}
/** A small mountain sign, drawn here so there's no icon file to load. */
export function peakIcon() {
  const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d");
  x.beginPath(); x.moveTo(16, 6); x.lineTo(28, 27); x.lineTo(4, 27); x.closePath(); x.lineJoin = "round"; x.lineWidth = 5; x.strokeStyle = "#fff"; x.stroke(); x.fillStyle = "#8A5A33"; x.fill();
  return x.getImageData(0, 0, 32, 32);
}
