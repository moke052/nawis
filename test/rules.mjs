// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// Checks of the snow rules, no network needed: node test/rules.mjs
import assert from "node:assert/strict";
import * as K from "../site/js/core.js";
const H = 3600, now = Math.floor(Date.now() / 1000), t0 = Math.floor(now / 86400) * 86400 - 5 * 86400, n = 15 * 24, all = (v) => Array(n).fill(v);
const feed = (o) => ({ utc_offset_seconds: 0, hourly: { time: Array.from({ length: n }, (_, i) => t0 + i * H), snowfall: all(0), rain: all(0), showers: all(0), temperature_2m: all(-2), freezing_level_height: all(1500), wind_speed_10m: all(30), wind_gusts_10m: all(70), wind_direction_10m: all(225), weather_code: all(73), snow_depth: all(0.6), precipitation_probability: all(90), ...o } });
const near = (a, b, d = 0.11) => assert.ok(Math.abs(a - b) <= d, `${a} is not about ${b}`);
// Model rain well above the freezing level is snow, and nothing is lost.
let c = K.compactForecast(feed({ rain: all(1) }), 1800); near(c.s[0], 0.7); near(c.r[0], 0);
// Model snow far below it is rain.
c = K.compactForecast(feed({ snowfall: all(0.7), freezing_level_height: all(2600) }), 1000); near(c.s[0], 0); near(c.r[0], 1);
// No wet-snow sign in dry cold air; wind from the south-west loads north-east slopes.
c = K.compactForecast(feed({ rain: all(0.2) }), 1800); let f = K.readForecast(c, Date.now()), s = K.signs(f, null);
assert.ok(!s.some((x) => x.k === "drop")); assert.match(s.find((x) => x.k === "wind").d, /from the south-west: expect loaded slopes facing north-east/);
near(f.heights.at(-1).next, f.next72, 1.5);
// Real thaw does give one.
c = K.compactForecast(feed({ rain: all(0.3), temperature_2m: all(4), freezing_level_height: all(2600) }), 1500); f = K.readForecast(c, Date.now()); assert.ok(K.signs(f, null).some((x) => x.k === "drop"));
// Cold history with model "rain" gives dry layers; a mild rainy day gives a crust or wet layer.
const day = (i, o) => [t0 - (50 - i) * 86400, o.s ?? 0, o.r ?? 0, o.tx ?? -3, o.tn ?? -8, o.g ?? 20, o.sun ?? 2, 50];
let k = K.snowpack(Array.from({ length: 50 }, (_, i) => day(i, i % 5 < 2 ? { s: 6, r: 3 } : {})), 60); assert.ok(k.layers.length && k.layers.every((l) => l.type !== "wet"), "no rain layers in the cold"); assert.ok(k.layers.length <= 8);
near(k.layers.reduce((a, l) => a + l.cm, 0), 60, 0.5);
k = K.snowpack(Array.from({ length: 50 }, (_, i) => day(i, i % 10 < 2 ? { s: 8 } : i === 45 ? { r: 12, tx: 6, tn: 2 } : {})), 60); assert.ok(k.layers.some((l) => l.crust || l.type === "wet"), "rain leaves a trace");
// A tapped-in level counts for one day only.
assert.equal(K.enteredDanger({ n: 3, day: K.ymd(Date.now()), at: 1 }).n, 3); assert.equal(K.enteredDanger({ n: 3, day: "2020-01-01", at: 1 }), null);
// Your own position never borrows a neighbour's level.
const h = K.herePlace(49.27, 19.98, 1012); assert.deepEqual(h.eaws, []); assert.equal(K.service(h).short, "TOPR"); assert.equal(K.service(K.herePlace(52.2, 21, 100)).tel, "112"); assert.equal(K.dangerFor(K.herePlace(47.145, 10.245, 2000), { [K.ymd(Date.now())]: { "AT-07-07": [3, 3, 2] } }), null);
// Search: country decides the rescue service, even just across the border.
const G = (name, lat, lon, elev, cc, kind = "touring") => K.foundPlace({ name, region: "", lat, lon, elev, kind, cc });
assert.equal(K.service(G("Gerlach", 49.1641, 20.134, 2655, "SK")).short, "HZS"); assert.equal(K.service(G("Rysy", 49.17907, 20.08842, 2499, "PL")).short, "TOPR"); assert.equal(K.service(G("Tarnica", 49.07, 22.72, 1346, "PL")).short, "GOPR"); assert.equal(K.service(G("Wildspitze", 46.885, 10.867, 3768, "AT")).tel, "140"); assert.equal(K.service(G("Matterhorn", 45.976, 7.658, 4478, "CH")).tel, "112");
assert.equal(K.geoKind("PK"), "peak"); assert.equal(K.geoKind("PPLA3"), "town"); assert.equal(K.geoKind("ISL"), null);
const rows = [["Ski Arena Szrenica", "", "Szklarska Poręba", "PL", 50.8, 15.5, 700, 1300, 9], ["Szczyrk Mountain Resort", "", "Szczyrk", "PL", 49.7, 19, 591, 1207, 11], ["Biały Jar", "", "Karpacz", "PL", 50.7, 15.7, 800, 1100, 4]], hay = K.resortHay(rows), find = (q) => K.findResorts(rows, hay, q).map((r) => r[0]);
assert.deepEqual(find("szczyrk"), ["Szczyrk Mountain Resort"]); assert.deepEqual(find("PORĘBA szk"), ["Ski Arena Szrenica"]); assert.deepEqual(find("bialy"), ["Biały Jar"]); assert.deepEqual(find("  "), []); assert.deepEqual(find("xyz"), []);
// A resort shows snow at the bottom, middle and top of its slopes.
assert.deepEqual(K.readForecast(K.compactForecast(feed({}), 1207), Date.now(), Date.now(), 591).heights.map((x) => x.h), [590, 900, 1210]);
// The forecast on screen counts when we say whether forecasts agree.
assert.equal(K.agreement({ a: 29, b: 35, c: 42 }).level, "good"); const ag = K.agreement({ a: 29, b: 35, c: 42 }, 56); assert.equal(ag.level, "fair"); assert.equal(ag.hi, 56); assert.equal(K.agreement({ a: 29, b: 30 }, 90).level, "poor"); assert.equal(K.agreement({}, 5), null);
// Ski tiles: colours, which features count, clipping and thinning.
const { colour, tags, simplify, clip, add } = await import("../scripts/ski-tiles.mjs");
assert.equal(colour({ difficulty: "easy", difficultyConvention: "europe" }), "b"); assert.equal(colour({ difficulty: "easy", difficultyConvention: "north_america" }), "g"); assert.equal(colour({}), "x");
assert.equal(tags({ properties: { type: "run", uses: ["downhill"], status: "abandoned" } }), null); assert.equal(tags({ properties: { type: "run", uses: ["sled"] } }), null); assert.equal(tags({ properties: { type: "run", uses: ["skitour", "nordic"] } }).k, "s");
assert.deepEqual(simplify([[0, 0], [5, 0.1], [10, 0]]), [[0, 0], [10, 0]]); assert.equal(simplify([[0, 0], [5, 9], [10, 0]]).length, 3);
assert.deepEqual(clip([[-10, 5], [20, 5]], 0, 0, 10, 10), [[[0, 5], [10, 5]]]); assert.equal(clip([[5, 5], [15, 5], [5, 6]], 0, 0, 10, 10).length, 2); assert.equal(clip([[-5, -5], [-1, 20]], 0, 0, 10, 10).length, 0);
const tl = new Map(); add(tl, { properties: { type: "run", uses: ["downhill"], name: "A" }, geometry: { type: "LineString", coordinates: [[6.3, 45.3], [7.1, 45.3]] } }); assert.ok(tl.size >= 3, "a long run lands in every tile it crosses");
console.log("rules: all passed");
