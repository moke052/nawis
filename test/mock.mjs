// Simulated weather services in the documented formats. TEST DATA ONLY.
const H = 3600, D = 86400, OFF = 3600, rnd = (a, b) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };
export function meteo(url) {
  const q = new URL(url).searchParams, lats = q.get("latitude").split(","), el = (q.get("elevation") || "").split(","), now = Math.floor(Date.now() / 1000), day0 = Math.floor((now + OFF) / D) * D - OFF;
  const start = day0 - (+q.get("past_days") || 0) * D, n = ((+q.get("past_days") || 0) + +q.get("forecast_days")) * 24, vars = (q.get("hourly") || "").split(","), models = q.get("models") && q.get("models").split(",");
  const out = lats.map((la, i) => {
    const e = +el[i] || 1000, t = Array.from({ length: n }, (_, k) => start + k * H), h = { time: t }, storm = (k) => { const d = (t[k] - day0) / D; return Math.max(0, Math.sin((d + +la) * 1.7)) * 1.6; }, temp = (k) => 6 - e * 0.0065 + 4 * Math.sin(k / 24 * 6.28) - 3 * Math.sin(k / 70);
    (models || [""]).forEach((m, mi) => vars.forEach((v) => { const nm = m ? `${v}_${m}` : v; h[nm] = t.map((_, k) => ({ snowfall: storm(k) * 0.7 * (1 + mi * 0.25), rain: 0, showers: 0, precipitation: storm(k) * (1 + mi * 0.25), temperature_2m: temp(k), freezing_level_height: m === "ecmwf_ifs025" ? null : Math.max(0, e + temp(k) / 0.0065), wind_speed_10m: 15 + 20 * rnd(k, i), wind_gusts_10m: 30 + 50 * rnd(k, i), weather_code: storm(k) > 0.3 ? 73 : 2, snow_depth: 0.2 + i * 0.05, wind_direction_10m: 260, precipitation_probability: storm(k) > 0.3 ? 80 : 10 })[v]); }));
    const r = { latitude: +la, elevation: e, utc_offset_seconds: OFF, hourly: h };
    if (q.get("daily")) { const N = n / 24, T = Array.from({ length: N }, (_, k) => start + k * D); r.daily = { time: T, snowfall_sum: T.map((_, k) => (k % 9 < 2 ? 12 : 0)), rain_sum: T.map((_, k) => (k % 23 === 4 ? 3 : 0)), temperature_2m_max: T.map((_, k) => -4 + 6 * rnd(k, 1)), temperature_2m_min: T.map(() => -9), wind_gusts_10m_max: T.map((_, k) => 25 + 40 * rnd(k, 2)), sunshine_duration: T.map((_, k) => 25000 * rnd(k, 3)) }; }
    return r;
  });
  return out.length > 1 ? out : out[0];
}
const ymd = (o) => new Date(Date.now() + o * D * 1000).toISOString().slice(0, 10);
export function other(url, body) {
  if (url.includes("ratings.json")) { const d = url.match(/(\d{4}-\d\d-\d\d)\.ratings/)[1]; if (d === ymd(1) || (process.env.NO_TODAY && d === ymd(0))) return null; return { maxDangerRatings: { "PL-01": 1, "PL-01:high": 1, "PL-01:low": 0, "PL-02": 2, "PL-02:high": 2, "PL-02:low": 1, "PL-03": 1, "PL-12-01": 3, "PL-12-01:high": 3, "PL-12-01:low": 2, "PL-12-02": 2, "SK-05": 2, "AT-07-07": 4, "AT-07-10": 3, "AT-07-01": 5, "FR-10": 3 } }; }
  if (url.includes("synop")) return [["Kasprowy Wierch", "-7.1", "9"], ["Zakopane", "-2", "2"], ["Śnieżka", "-8", "14"]].map(([stacja, temperatura, predkosc_wiatru]) => ({ stacja, data_pomiaru: ymd(0), godzina_pomiaru: String(new Date().getUTCHours()), temperatura, predkosc_wiatru, suma_opadu: "1.2" }));
  if (url.includes("warningsmeteo")) return [{ nazwa_zdarzenia: "Zawieje <b>i</b> zamiecie", stopien: "1", prawdopodobienstwo: "80", obowiazuje_od: ymd(0) + " 12:00:00", obowiazuje_do: ymd(1) + " 12:00:00", tresc: "TEST: wiatr do 80 km/h.", teryt: ["1217011", "0206"] }];
  if (url.includes("interpreter")) { const b = decodeURIComponent(body).match(/\(([\d.]+),([\d.]+),([\d.]+),([\d.]+)\)/).slice(1).map(Number), la = (b[0] + b[2]) / 2, lo = (b[1] + b[3]) / 2, L = (dx, dy) => Array.from({ length: 30 }, (_, k) => ({ lat: la + dy * k / 30 + 0.002 * Math.sin(k), lon: lo + dx * k / 30 })); return { elements: [{ type: "way", tags: { "piste:type": "downhill", "piste:difficulty": "intermediate" }, geometry: L(0.03, 0.02) }, { type: "way", tags: { aerialway: "cable_car" }, geometry: L(-0.03, 0.03) }, { type: "way", geometry: L(0.05, -0.03) }, { type: "node", lat: la + 0.01, lon: lo + 0.01, tags: { natural: "peak", name: "Test Peak <i>", ele: "2155" } }, { type: "node", lat: la - 0.01, lon: lo, tags: { tourism: "alpine_hut", name: "Schronisko" } }] }; }
  return null;
}
// A few rows in the format of OpenSkiData's ski_areas.csv, awkward ones included.
export const SKI = `name,countries,regions,localities,status,has_downhill,has_nordic,downhill_distance_km,nordic_distance_km,vertical_m,min_elevation_m,max_elevation_m,lift_count,surface_lifts_count,run_convention,wikidata_id,websites,openskimap,id,geometry,lat,lng,sources
Szczyrk Mountain Resort,Poland,Silesian Voivodeship,Szczyrk,operating,yes,no,19,,616,591,1207,11,2,europe,,,x,a1,Polygon,49.688018,19.000586,s
COS Szczyrk,Poland,Silesian Voivodeship,Szczyrk,operating,yes,no,9,,705,539,1244,9,2,europe,,,x,a2,Polygon,49.69,19.03,s
Livigno,Italy,Lombardy,Livigno,operating,yes,yes,110,,980,1811,2791,37,5,europe,,,x,a3,Polygon,46.5386,10.1357,s
Livigno,Italy,Lombardy,Livigno,operating,yes,yes,90,,980,1811,2700,30,5,europe,,,x,a4,Polygon,46.54,10.14,s
"Zermatt - Breuil-Cervinia, Breuil-Cervinia ""Ski Paradise""","Switzerland;Italy",Valais,"Zermatt;Valtournenche",operating,yes,no,300,,2313,1559,3872,63,9,europe,,,x,a5,Polygon,45.98,7.72,s
Stary Stok,Poland,,Zakopane,abandoned,yes,no,1,,100,900,1000,1,1,europe,,,x,a6,Polygon,49.29,19.95,s
Bez Wysokości,Poland,,Zakopane,operating,yes,no,1,,,,,1,1,europe,,,x,a7,Polygon,49.29,19.95,s
<img src=x onerror=alert(1)>,Slovakia,Prešov,Vysoké Tatry,operating,yes,no,5,,500,900,1400,4,1,europe,,,x,a8,Polygon,49.13,20.2,s
Trysil,Norway,Innlandet,Trysil,operating,yes,no,70,,700,420,1100,31,20,europe,,,x,a9,Polygon,61.3,12.2,s
Røldal Skisenter,Norway,Vestland,Røldal,operating,yes,no,20,,500,800,1300,8,6,europe,,,x,b1,Polygon,59.83,6.77,s
`;
// Runs and lifts in OpenSkiData's format around a few places.
export function ski(runs) {
  const at = [[49.232, 19.9817], [49.2436, 20.0062], [45.2979, 6.58], [46.5386, 10.1357], [49.688, 19.0006]], out = [];
  at.forEach(([la, lo], a) => { for (let i = 0; i < 40; i++) { const c = Array.from({ length: 30 }, (_, k) => [lo + (i - 20) * 0.004 + k * 0.0012, la + (i % 7 - 3) * 0.006 + 0.0011 * Math.sin(k / 3 + i), 1000 + k]);
    if (runs) out.push({ type: "Feature", properties: { type: "run", uses: i % 9 === 8 ? ["skitour"] : i % 13 === 12 ? ["nordic"] : ["downhill"], id: `r${a}-${i}`, name: i % 3 ? null : `Trasa ${i}`, status: i === 5 ? "abandoned" : "operating", difficulty: ["novice", "easy", "intermediate", "advanced", null][i % 5], difficultyConvention: "europe" }, geometry: i === 7 ? { type: "Polygon", coordinates: [c.concat([c[0]])] } : { type: "LineString", coordinates: c } });
    else if (i % 4 === 0) out.push({ type: "Feature", properties: { type: "lift", liftType: "chair_lift", id: `l${a}-${i}`, status: "operating", name: `Wyciąg ${i}` }, geometry: { type: "LineString", coordinates: [c[0], c[29]] } }); } });
  return '{"type": "FeatureCollection", "features":[\n' + out.map((f) => JSON.stringify(f)).join("\n,\n") + "\n]}\n";
}
if (process.env.MOCK) {
  globalThis.ntfy = [];
  globalThis.fetch = async (u, o = {}) => { u = String(u); const ok = (j) => new Response(JSON.stringify(j), { status: 200 });
    if (process.env.LIMIT && u.includes("open-meteo")) return new Response('{"reason":"Daily API request limit exceeded. Please try again tomorrow.","error":true}', { status: 429 });
    if (u.includes("open-meteo")) return ok(meteo(u));
    if (u.includes("ski_areas.csv")) return new Response(SKI);
    if (/(runs|lifts)\.geojson$/.test(u)) return new Response(ski(u.includes("runs")));
    if (u.startsWith("https://ntfy")) { console.log("NTFY", o.body); return ok({}); }
    if (u.includes("site.test")) { const fs = await import("node:fs"); const f = new URL("../site/data/" + u.split("/data/")[1].split("?")[0], import.meta.url); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response("x", { status: 404 }); }
    const j = other(u, o.body); return j ? ok(j) : new Response("{}", { status: 404 }); };
}
