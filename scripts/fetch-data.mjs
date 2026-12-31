// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// Runs on GitHub every few hours: downloads the weather once and writes small files for everyone.
// If a source fails, the previous copy (with its original time) is kept, never relabelled as new.
import { writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resortRows } from "./resorts.mjs";
import { build } from "./ski-tiles.mjs";
import { PLACES, STATIONS, norm, ymd, forecastURL, historyURL, modelsURL, gridURL, compactForecast, compactHistory, compactModels, compactModelDays, compactGrid, compactRatings, gridKeysFor, gridPoint, GRID_STEP, licensed, readForecast, setLang, dayAlerts, dayName } from "../site/js/core.js";

const OUT = new URL("../site/data/", import.meta.url);
const SITE = (process.env.SITE_URL || "").replace(/\/?$/, "/");
const WAIT = process.env.FAST ? 0 : 1;
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000 * WAIT));
const UA = { "User-Agent": `Nawis (${SITE})` };
const log = (...a) => console.log(...a);

async function getJSON(url, tries = 3, opts = {}) {
  for (let n = 1; ; n++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(90000), ...opts });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || j.error) throw new Error((j && j.reason) || `HTTP ${r.status}`);
      return j;
    } catch (e) {
      if (n >= tries || /daily|hourly/i.test(e.message)) throw e;
      await sleep(/minut/i.test(e.message) ? 65 : 10 * n);
    }
  }
}
const previous = async (name) => { if (SITE === "/") return null; try { return await getJSON(`${SITE}data/${name}?t=${Date.now()}`, 1); } catch { return null; } };
const asList = (j, n) => { const a = Array.isArray(j) ? j : [j]; if (a.length !== n) throw new Error("unexpected number of places"); return a; };
const step = async (name, fn) => { try { await fn(); log("ok  ", name); return true; } catch (e) { log("FAIL", name, "-", e.message, "(keeping previous copy)"); return false; } };

const now = Date.now();
const old = (await previous("latest.json")) || {};
const out = { v: 1, credits: "Weather data by Open-Meteo.com (CC BY 4.0), modified. Źródłem pochodzenia danych jest Instytut Meteorologii i Gospodarki Wodnej – Państwowy Instytut Badawczy; dane zostały przetworzone. Avalanche Warning Service of the Province of Tyrol, avalanche.report (CC BY 4.0).", built: now, spots: old.spots || {}, hist: old.hist || {}, models: old.models || {}, eaws: {}, synop: old.synop || null, warn: old.warn || null, sent: old.sent || [] };
await mkdir(new URL("osm/", OUT), { recursive: true });

await step("forecast", async () => {
  const a = asList(await getJSON(forecastURL(PLACES)), PLACES.length), spots = {};
  a.forEach((j, i) => { spots[PLACES[i].id] = { at: now, ...compactForecast(j, PLACES[i].elev) }; });
  out.spots = spots;
});
await sleep(20);
await step("history", async () => {
  const a = asList(await getJSON(historyURL(PLACES)), PLACES.length);
  out.hist = Object.fromEntries(a.map((j, i) => [PLACES[i].id, compactHistory(j)]));
});
await sleep(20);
await step("model comparison", async () => {
  const a = asList(await getJSON(modelsURL(PLACES)), PLACES.length);
  out.models = Object.fromEntries(a.map((j, i) => [PLACES[i].id, { at: now, m: compactModels(j, PLACES[i].elev, now / 1000), d: compactModelDays(j, PLACES[i].elev) }]));
});

// Avalanche bulletins, stored under the day they are valid for.
const regions = [...new Set(PLACES.flatMap((p) => p.eaws))].filter(licensed); // only bulletins we're licensed to republish
for (const d of [-1, 0, 1]) {
  const date = ymd(now + d * 86400000);
  if (old.eaws && old.eaws[date]) out.eaws[date] = Object.fromEntries(Object.entries(old.eaws[date]).filter(([r]) => licensed(r)));
  await step(`avalanche ${date}`, async () => {
    const r = compactRatings(await getJSON(`https://static.avalanche.report/eaws_bulletins/${date}/${date}.ratings.json`, 1), regions);
    if (Object.keys(r).length) out.eaws[date] = r;
  });
}
await step("IMGW stations", async () => {
  const j = await getJSON("https://danepubliczne.imgw.pl/api/data/synop"), want = new Set(STATIONS.map((s) => norm(s.name)));
  out.synop = { at: now, rows: j.filter((x) => want.has(norm(x.stacja))).map((x) => ({ n: x.stacja, d: x.data_pomiaru, h: x.godzina_pomiaru, T: x.temperatura, w: x.predkosc_wiatru, p: x.suma_opadu })) };
});
await step("IMGW warnings", async () => {
  const j = await getJSON("https://danepubliczne.imgw.pl/api/data/warningsmeteo"), codes = [...new Set(PLACES.flatMap((p) => p.teryt))];
  if (!Array.isArray(j)) throw new Error("not a list");
  out.warn = { at: now, rows: j.map((w) => ({ c: codes.filter((c) => (w.teryt || []).some((t) => String(t).startsWith(c))), n: w.nazwa_zdarzenia, l: w.stopien, a: w.obowiazuje_od, b: w.obowiazuje_do, t: w.tresc })).filter((w) => w.c.length) };
});

// Alerts to friends' phones through the free ntfy app (only if NTFY_TOPIC is set).
await step("alerts", async () => {
  setLang(process.env.ALERT_LANG || "pl");
  const today = ymd(now), fresh = [];
  out.sent = out.sent.filter((k) => k.slice(0, 10) >= today);
  for (const p of PLACES) {
    const s = out.spots[p.id], f = s && s.at === now && readForecast(s, s.at, now); if (!f) continue;
    f.days.slice(0, 3).forEach((d) => {
      const bits = []; if (d.snow >= 15) bits.push(["powder", dayAlerts(d)[0][1]]); if (d.gust >= 90) bits.push(["wind", dayAlerts(d).find(([k]) => k === "wind")[1]]);
      bits.forEach(([k, text]) => {
        const key = `${new Date((d.t + d.off) * 1000).toISOString().slice(0, 10)} ${p.id} ${k}`;
        if (!out.sent.includes(key)) fresh.push({ key, line: `${p.name}, ${dayName(d, true)}: ${text}` });
      });
    });
  }
  if (!fresh.length || !process.env.NTFY_TOPIC) return;
  const r = await fetch("https://ntfy.sh/", { method: "POST", body: JSON.stringify({ topic: process.env.NTFY_TOPIC, title: "Nawis", message: fresh.slice(0, 12).map((x) => x.line).join("\n") + (fresh.length > 12 ? `\n+${fresh.length - 12}` : ""), click: SITE }) });
  if (!r.ok) throw new Error(`ntfy HTTP ${r.status}`);
  out.sent.push(...fresh.map((x) => x.key));
});
if (!Object.keys(out.spots).length) { log("No forecast at all: phones will download their own."); }
await writeFile(new URL("latest.json", OUT), JSON.stringify(out));

// Snow-map points around every place.
let grid = (await previous("grid.json")) || { at: 0, step: GRID_STEP, pts: {} };
await sleep(40);
await step("snow map", async () => {
  const keys = [...new Set(PLACES.flatMap((p) => gridKeysFor(p)))], pts = {};
  for (let n = 0; n < keys.length; n += 50) {
    const part = keys.slice(n, n + 50), a = asList(await getJSON(gridURL(part.map(gridPoint))), part.length);
    a.forEach((j, i) => { pts[part[i]] = compactGrid(j); });
    await sleep(12);
  }
  grid = { at: now, step: GRID_STEP, pts };
});
await writeFile(new URL("grid.json", OUT), JSON.stringify(grid));

// Names and heights of ski resorts for the search, from OpenSkiData (ODbL); refreshed weekly, they allow one download a day.
let resorts = await previous("resorts.json");
if (!resorts || !(resorts.rows || []).length || now - resorts.at > 7 * 86400000) await step("ski resorts", async () => {
  const r = await fetch("https://tiles.openskimap.org/csv/ski_areas.csv", { headers: UA, signal: AbortSignal.timeout(120000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const rows = resortRows(await r.text()); if (rows.length < (process.env.MOCK ? 1 : 2000)) throw new Error(`only ${rows.length} resorts`);
  resorts = { licence: "ODbL 1.0, https://opendatacommons.org/licenses/odbl/1-0/", credits: "Data from OpenSkiData / OpenSkiMap.org, © OpenStreetMap contributors (ODbL), Skimap.org, Who's On First, © Mapterhorn", at: now, rows };
  log(`     ${rows.length} resorts`);
});
if (resorts) await writeFile(new URL("resorts.json", OUT), JSON.stringify(resorts));

// Ski runs and lifts everywhere, as small map tiles. GitHub keeps them between runs (see the cache step in update.yml), so the big download happens once a week.
const skiDir = fileURLToPath(new URL("ski", OUT)), haveSki = () => existsSync(skiDir + "/index.json");
if (process.env.SKI_FRESH !== "true" || !haveSki()) await step("ski runs and lifts", async () => { const r = await build(skiDir, { now, min: process.env.MOCK ? 1 : 50000 }); log("     " + JSON.stringify(r)); });
const skiOK = haveSki();

// Trails, peaks and huts from OpenStreetMap (pistes and lifts too, in case the ski tiles are missing); refreshed weekly.
const round = (v) => Math.round(v * 1e5) / 1e5;
function thin(g, tol = 0.00008) { // Douglas–Peucker, ~8 m
  if (g.length < 3) return g;
  const [a, b] = [g[0], g[g.length - 1]], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy; let m = 0, k = 0;
  for (let i = 1; i < g.length - 1; i++) { const t = L ? Math.max(0, Math.min(1, ((g[i][0] - a[0]) * dx + (g[i][1] - a[1]) * dy) / L)) : 0, d = Math.hypot(g[i][0] - a[0] - t * dx, g[i][1] - a[1] - t * dy); if (d > m) { m = d; k = i; } }
  return m < tol ? [a, b] : [...thin(g.slice(0, k + 1), tol), ...thin(g.slice(k), tol).slice(1)];
}
const SERVERS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
let fails = 0;
for (const p of PLACES) {
  let o = await previous(`osm/${p.id}.json`);
  if ((!o || now - o.at > 7 * 86400000) && fails < 3) {
    const b = `${p.lat - 0.06},${p.lon - 0.09},${p.lat + 0.06},${p.lon + 0.09}`;
    const q = `[out:json][timeout:60];(way["piste:type"~"downhill|skitour|nordic"](${b});way["aerialway"~"cable_car|gondola|chair_lift|mixed_lift|drag_lift|t-bar|platter|funicular"](${b}););out tags geom;rel["route"~"hiking|foot"](${b});way(r)(${b});out geom;(node["natural"="peak"]["name"](${b});node["tourism"="alpine_hut"](${b}););out;`;
    const ok = await step(`map lines ${p.name}`, async () => {
      let j, err; for (const s of SERVERS) { try { j = await getJSON(s, 2, { method: "POST", body: "data=" + encodeURIComponent(q), headers: { ...UA, "Content-Type": "application/x-www-form-urlencoded" } }); break; } catch (e) { err = e; } }
      if (!j) throw err;
      if (j.remark && /error/i.test(j.remark)) throw new Error(j.remark);
      const lines = [], points = [];
      j.elements.forEach((e) => {
        const t = e.tags || {};
        if (e.type === "node") points.push([round(e.lon), round(e.lat), t.name || "", t.ele ? Math.round(parseFloat(t.ele)) || 0 : 0, t.tourism ? "hut" : "peak"]);
        else if (e.geometry) lines.push([t["piste:type"] ? (t["piste:type"].includes("downhill") ? "d" : "s") : t.aerialway ? "l" : "t", t["piste:difficulty"] || "", thin(e.geometry.filter(Boolean).map((g) => [round(g.lon), round(g.lat)]))]);
      });
      if (!lines.length && !points.length) throw new Error("empty answer");
      o = { licence: "© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright", at: now, lines, points };
    });
    fails = ok ? 0 : fails + 1;
    await sleep(6);
  }
  if (o) await writeFile(new URL(`osm/${p.id}.json`, OUT), JSON.stringify(skiOK ? { ...o, lines: o.lines.filter((l) => l[0] === "t") } : o));
}
