// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// OpenSkiData's ski_areas.csv → short rows: [name, other names, town, country code, lat, lon, bottom, top, lifts], most lifts first.
import { fold, km } from "../site/js/core.js";
export function csv(text) {
  const out = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c !== '"') f += c; else if (text[i + 1] === '"') { f += c; i++; } else q = false; }
    else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; } else if (c === "\n") { row.push(f); out.push(row); row = []; f = ""; } else if (c !== "\r") f += c;
  }
  if (f || row.length) { row.push(f); out.push(row); }
  const [head, ...rows] = out; return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}
const names = new Intl.DisplayNames(["en"], { type: "region" }), CODE = {};
for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) { const c = String.fromCharCode(a, b); try { const n = names.of(c); if (n && n !== c && !CODE[fold(n)]) CODE[fold(n)] = c; } catch {} }
Object.assign(CODE, { "united states of america": "US", turkey: "TR", "czech republic": "CZ", "north macedonia": "MK", macedonia: "MK", "bosnia and herzegovina": "BA" });
export function resortRows(text) {
  const rows = csv(text).filter((a) => a.has_downhill === "yes" && a.name && !/abandoned|proposed|disused/.test(a.status) && +a.max_elevation_m > 0 && +a.lift_count > 0 && +a.max_elevation_m - +a.min_elevation_m >= 30 && Number.isFinite(+a.lat) && Number.isFinite(+a.lng)).map((a) => {
    const [name, ...more] = a.name.split(/,\s*/), first = (s) => s.split(/[;,]/)[0].trim();
    return [name.slice(0, 60), more.join(" ").slice(0, 80), first(a.localities) || first(a.regions), CODE[fold(first(a.countries))] || "", +(+a.lat).toFixed(4), +(+a.lng).toFixed(4), Math.round(+a.min_elevation_m), Math.round(+a.max_elevation_m), +a.lift_count];
  }).sort((a, b) => b[8] - a[8]);
  // The same resort is sometimes listed twice.
  const seen = new Map(); return rows.filter((r) => { const k = fold(r[0]), l = seen.get(k) || []; if (l.some((x) => km({ lat: x[4], lon: x[5] }, { lat: r[4], lon: r[5] }) < 5)) return false; seen.set(k, [...l, r]); return true; });
}
