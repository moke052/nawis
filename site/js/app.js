// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
import * as K from "./core.js";
import * as S from "./store.js";
import * as X from "./map.js";
import { ic, wx } from "./icons.js";
const { T, cm, deg } = K, $ = (q, r = document) => r.querySelector(q), P = S.prefs;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let tab = "list", detail = null, scroll = 0, places = [], cache = {}, busy = false, failed = false, packing = null, finding = false, query = "", found = null, browse = false, resume = null, hay = [];

// ---------- data for one place ----------
const kept = new Map(), slot = () => Math.floor(Date.now() / 300000);
/** Remembers a result until its key changes (new forecast, language, five more minutes, …). */
function once(name, key, make) { const o = kept.get(name); if (o && o.key === key) return o.v; const v = make(); kept.set(name, { key, v }); if (kept.size > 600) kept.clear(); return v; }
function info(p) {
  if (cache[p.id]) return cache[p.id];
  const s = S.spotOf(p.id), f = once(`f${p.id}`, `${s && s.at}|${p.elev}|${p.base}|${Math.floor(Date.now() / 60000)}`, () => (K.goodSpot(s) && s.e === Math.round(p.elev) ? K.readForecast(s, s.at, Date.now(), p.base) : null)), danger = K.dangerFor(p, S.shared.eaws) || K.enteredDanger(S.levels[K.service(p).key]);
  return (cache[p.id] = { p, f, danger, expired: !!s && !f, ready: f && K.readyToSki(p, f), tour: f && K.freetouring(p, f, danger) });
}
const onMap = () => places.filter((p) => (p.id !== "here" && !p.temp) || detail === p.id).map(info);
const oldest = () => { const a = places.map((p) => S.spotOf(p.id)).filter(Boolean).map((s) => s.at); return a.length ? Math.min(...a) : null; };
const offline = () => navigator.onLine === false || failed;
const ageHTML = (at) => { if (!at) return `<span class="age bad">${busy ? T("Loading…", "Wczytuję…") : T("No forecast yet", "Brak prognozy")}</span>`; const a = K.age(at); return `<span class="age ${a.level}">${offline() ? ic("offline") + T("No signal. ", "Brak zasięgu. ") : ""}${T("Forecast from", "Prognoza:")} ${a.text}${busy ? ", " + T("updating…", "aktualizuję…") : ""}</span>`; };
const toast = (t) => { const e = $("#toast"); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (e.hidden = true), 4000); };

// ---------- credits (required next to the data) ----------
const METEO = () => `<p class="small muted cr"><a href="https://open-meteo.com/" target="_blank" rel="noopener">Weather data by Open-Meteo.com</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>), ${T("modified: rain and snow recalculated for height", "zmodyfikowane: deszcz i śnieg przeliczone dla wysokości")}</p>`;
const IMGW = `<p class="small muted">Źródłem pochodzenia danych jest Instytut Meteorologii i Gospodarki Wodnej – Państwowy Instytut Badawczy. Dane Instytutu Meteorologii i Gospodarki Wodnej – Państwowego Instytutu Badawczego zostały przetworzone.</p>`;
// ---------- pieces ----------
const clock = (t) => new Date(t).toLocaleTimeString(K.lang(), { hour: "2-digit", minute: "2-digit" });
// Daily snow: two past days, today marked, then the forecast. Hatching runs from the lowest to the highest model.
function chart(id, f, ahead = 8) {
  const past = f.prev5.slice(-2), days = [...past, ...f.days.slice(0, ahead)], rg = S.rangesOf(id), top = Math.min(40, Math.max(20, ...days.map((d) => Math.max(d.snow, (rg[d.n] || [0, 0])[1])))), y = (v) => Math.min(100, v / top * 100);
  return `<div class="ch" style="--ten:${1000 / top}%">${days.map((d, i) => {
    const now = i === past.length, was = i < past.length, r = !was && rg[d.n], m = r && [Math.min(r[0], d.snow), Math.max(r[1], d.snow)], wide = m && m[1] - m[0] >= 2, snow = Math.round(d.snow), sign = d.gust >= 60 ? ["wind", T(`gusts ${d.gust} km/h`, `porywy ${d.gust} km/h`)] : d.rain >= 1 ? ["drop", T(`rain ${Math.round(d.rain)} mm`, `deszcz ${Math.round(d.rain)} mm`)] : null;
    return `<div class="${now ? "now" : was ? "was" : ""}" title="${K.shortDate(d)}: ${cm(d.snow)}${sign ? ", " + sign[1] : ""}"><b${snow ? "" : ' class="nil"'}>${snow}</b><span class="pl">${wide ? `<s style="bottom:${y(m[0])}%;height:${Math.max(4, y(m[1]) - y(m[0]))}%"></s>` : ""}${d.snow >= 0.5 ? `<i style="height:${Math.max(4, y(d.snow))}%"></i>` : ""}</span><small>${K.dayName(d).slice(0, 2)}</small><em>${sign ? ic(sign[0], sign[0]) : ""}</em></div>`;
  }).join("")}</div>`;
}
const key = () => `<p class="key"><span><s></s>${T("range between weather models", "rozrzut między modelami")}</span><span>${ic("wind", "wind")}${T("gusts of 60 km/h or more", "porywy od 60 km/h")}</span><span>${ic("drop", "drop")}${T("rain", "deszcz")}</span></p>`;
const maxGust = (f) => Math.max(...f.hours.slice(0, 12).map((h) => h.gust));
const status = (level, text) => `<span class="st ${level}">${text}</span>`;
function avalTag({ danger: d }) {
  if (!d) return `<span class="st chk">${ic("warn")}${T("Check the avalanche bulletin", "Sprawdź komunikat lawinowy")}</span>`;
  return `<span class="st dg${d.today ? "" : " past"}" style="--dc:${d.color};--df:${d.fg}"><i>${d.today ? d.n : "?"}</i>${d.mine ? T("Avalanche danger, your entry", "Zagrożenie lawinowe, Twój wpis") : d.today ? T("Avalanche danger", "Zagrożenie lawinowe") : T("Old bulletin", "Stary biuletyn")}</span>`;
}
const states = (i) => `<div class="sts">${status(i.ready.level, i.ready.short)}${status(i.tour.level, `${T("Off-piste", "Poza trasą")}: ${i.tour.label.toLowerCase()}`)}${avalTag(i)}</div>`;
function agreeHTML(id, f) {
  const a = K.agreement(S.modelsOf(id), f.next120); if (!a) return "";
  const t = { good: T("Models agree", "Modele zgodne"), fair: T("Models differ a bit", "Modele trochę się różnią"), poor: T("Models disagree: low confidence", "Modele niezgodne: mała pewność") }[a.level];
  return `<p class="ag">${status(a.level, t)}<span class="sub">${T(`${a.n} forecasts: ${cm(a.lo)} to ${cm(a.hi)} in 5 days`, `${a.n} prognozy: od ${cm(a.lo)} do ${cm(a.hi)} w 5 dni`)}</span></p>`;
}
const five = (p, d) => `<div class="lv" role="group" aria-label="${T("Level in the bulletin", "Stopień w komunikacie")}">${[1, 2, 3, 4, 5].map((n) => `<button data-lv="${p.id}:${n}" class="${d && d.n === n ? "on" : ""}" style="--dc:${K.DANGER[n][2]};--df:${K.DANGER[n][3]}" aria-label="${n}, ${T(K.DANGER[n][0], K.DANGER[n][1])}">${n}</button>`).join("")}</div>`;
function dangerHTML(p, d) {
  const sv = K.service(p), name = sv.link, url = sv.url, link = `<a href="${url}" target="_blank" rel="noopener">${esc(name)}</a>`, open = `<a class="btn main" href="${url}" target="_blank" rel="noopener">${esc(T(`Open the ${name}`, `Otwórz ${name.replace("Komunikat", "komunikat")}`))}</a>`;
  if (d && d.mine) return `<div class="dgr" style="--dc:${d.color};--df:${d.fg}"><i>${d.n}</i><div><b>${d.name}</b><br><span class="small muted">${T(`Entered by you today at ${clock(d.mine)}`, `Wpisane przez Ciebie dziś o ${clock(d.mine)}`)}</span></div></div><p class="small">${T(`Gone after midnight. Changed? Read the ${name} and tap the new level.`, `Zniknie po północy. Zmiana? Sprawdź ${name.replace("Komunikat", "komunikat")} i stuknij nowy stopień.`)}</p>${five(p, d)}<div class="two"><a class="btn" href="${url}" target="_blank" rel="noopener">${esc(sv.short)}</a><button class="btn red" data-lv="${p.id}:0">${T("Clear", "Wyczyść")}</button></div>`;
  if (!d) return `<p>${(p.eaws || []).some(K.licensed) ? T("Today's bulletin isn't loaded, so no level is shown.", "Dzisiejszy biuletyn nie jest wczytany, więc nie pokazuję stopnia.") : T("Nawis has no permission to copy the level here. Read the official bulletin, then tap the level it gives. It stays on your map until midnight.", "Nawis nie ma zgody na kopiowanie stopnia. Przeczytaj oficjalny komunikat i stuknij podany stopień. Zostanie na Twojej mapie do północy.")}</p>${open}${five(p)}`;
  const hl = d.hi && d.lo && d.hi !== d.lo ? `<br><span class="small">${T(`${d.hi} higher up, ${d.lo} lower down`, `${d.hi} wyżej, ${d.lo} niżej`)}</span>` : "";
  if (!d.today) return `<div class="note"><b>${T("Old bulletin", "Stary biuletyn")}</b><br>${T(`Level ${d.n} was for ${d.date}. Today's isn't loaded and may be higher.`, `Stopień ${d.n} dotyczył dnia ${d.date}. Dzisiejszy nie jest wczytany i może być wyższy.`)}</div><p>${link}</p>`;
  return `<div class="dgr" style="--dc:${d.color};--df:${d.fg}"><i>${d.n}</i><div><b>${d.name}</b><br><span class="small muted">${T("Valid today", "Ważny dziś")}, ${d.date}</span>${hl}</div></div><p class="small">${T("Slopes, heights and problems", "Wystawy, wysokości i problemy")}: ${link}</p><p class="small muted">${T("Source: Avalanche Warning Service of the Province of Tyrol, avalanche.report", "Źródło: Avalanche Warning Service of the Province of Tyrol, avalanche.report")} (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>)</p>`;
}
function imgwHTML(p) {
  const s = S.shared.synop, near = K.STATIONS.map((x) => ({ x, d: K.km(p, x) })).filter((a) => a.d <= 45).sort((a, b) => a.d - b.d)[0];
  if (!near) return "";
  const r = s && s.rows.find((x) => K.norm(x.n) === K.norm(near.x.name)), num = (v) => (v == null || v === "" ? null : parseFloat(String(v).replace(",", ".")));
  const seen = r && Date.parse(`${r.d}T${String(r.h).padStart(2, "0")}:00:00Z`), fresh = seen && Date.now() - seen < 12 * 3600000;
  const w = ((S.shared.warn && S.shared.warn.rows) || []).filter((x) => x.c.some((c) => (p.teryt || []).includes(c)) && !(Date.parse(String(x.b || "").replace(" ", "T")) < Date.now()));
  return `<h2>IMGW</h2>${w.map((x) => `<div class="note"><b>${esc(x.n)}${x.l ? `, ${T("level", "stopień")} ${esc(x.l)}` : ""}</b><br><span class="small">${esc(String(x.a || "").slice(0, 16))} → ${esc(String(x.b || "").slice(0, 16))}</span>${x.t ? `<p class="small">${esc(x.t)}</p>` : ""}</div>`).join("")}
  <div class="card">${fresh ? `<div class="stats"><div><span>${T("Temp.", "Temp.")}</span><b>${deg(num(r.T))}C</b></div><div><span>${T("Wind", "Wiatr")}</span><b>${num(r.w) == null ? "—" : Math.round(num(r.w) * 3.6)} km/h</b></div><div><span>${T("Precip.", "Opad")}</span><b>${num(r.p) ?? "—"} mm</b></div></div><p class="small muted">${T("Measured at", "Pomiar")}: ${esc(near.x.name)} (${near.x.elev} m, ${Math.round(near.d)} km), ${new Date(seen).toLocaleTimeString(K.lang(), { hour: "2-digit", minute: "2-digit" })}</p>` : `<p class="muted">${T("No recent station reading.", "Brak świeżego pomiaru ze stacji.")}</p>`}${IMGW}</div>`;
}
function hourlyHTML(f) {
  const lab = `<div class="hl"><span>&nbsp;</span><span>&nbsp;</span><span>${T("Snow cm", "Śnieg cm")}</span><span>Temp.</span><span>${T("Gusts", "Porywy")}</span><span>${T("Snow from", "Śnieg od")}</span></div>`;
  return `<div class="card"><div class="hourly">${lab}<div class="hs">${f.hours.map((h, i) => `<div class="${h.hr === 0 ? "nd" : ""}"><span class="muted">${i === 0 ? T("now", "teraz") : h.hr === 0 ? K.dayName(h) + " 0" : h.hr}</span><span title="${K.weather(h.code)}">${wx(h.code)}</span><span class="sn">${h.snow >= 0.1 ? h.snow.toFixed(1) : "–"}</span><span>${deg(h.temp)}</span><span class="${h.gust >= 60 ? "w" : ""}">${h.gust}</span><span class="muted">${h.snowLevel == null ? "–" : h.snowLevel}</span></div>`).join("")}</div></div></div>`;
}
function signsHTML(p, f) {
  const a = K.signs(f, packOf(p, f));
  return `<div class="card"><h3>${T("Warning signs in the weather", "Sygnały ostrzegawcze w pogodzie")}</h3>${a.map((x) => `<div class="sg"><span class="bd find">${ic(x.k)}</span><span class="gr"><b>${x.t}</b><br><span class="sub">${x.d}</span></span></div>`).join("") || `<p>${(f.depth || 0) < 10 && f.next72 < 10 ? T("Very little snow at this height.", "Bardzo mało śniegu na tej wysokości.") : T("No clear signs in the weather models. That doesn't mean it is safe.", "Brak wyraźnych sygnałów w modelach pogody. To nie znaczy, że jest bezpiecznie.")}</p>`}<p class="small muted">${T("Worked out by Nawis from weather models. Not a danger level, and not from the rescue service.", "Wyliczone przez Nawis z modeli pogodowych. To nie jest stopień zagrożenia ani informacja od ratowników.")}</p></div>`;
}
function rescueHTML(p) {
  const s = K.service(p), row = (n, sub, tel) => `<a class="row" href="tel:${tel}"><span class="bd sos">${ic("phone")}</span><span class="gr"><b>${n}</b><br><span class="sub">${sub}</span></span></a>`;
  return `<div class="card">${row(s.name, s.show, s.tel)}${s.tel === "112" ? "" : row(T("European emergency number", "Europejski numer alarmowy"), "112", "112")}${p.id === "here" && ["TOPR", "GOPR"].includes(s.short) && p.lat < 49.62 ? row("HZS", T("18 300, if you are on the Slovak side", "18 300, jeśli jesteś po słowackiej stronie"), "18300") : ""}</div>`;
}
function gainHTML(f) {
  const plus = (v) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)} cm`), top = Math.max(10, ...f.heights.map((x) => Math.max(x.next, x.past)));
  const kv = (a) => `<dl class="kv">${a.map(([l, v]) => `<div><dt>${l}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
  return `<h2>${T("Snow gain", "Przyrost śniegu")}</h2><div class="card">${kv([[T("Last 24 h", "Ostatnie 24 h"), cm(f.last24)], [T("Last 72 h", "Ostatnie 72 h"), cm(f.past72)], [T("Last 5 days", "Ostatnie 5 dni"), cm(f.prev5Sum)], [T("Next 24 h", "Następne 24 h"), cm(f.next24)], [T("Next 72 h", "Następne 72 h"), cm(f.next72)], [T("Next 5 days", "Następne 5 dni"), cm(f.next5)], [T("On the ground", "Pokrywa"), cm(f.depth)], [T("Change, 72 h", "Zmiana, 72 h"), plus(f.depth72)], [T("Days 6–10", "Dni 6–10"), cm(f.next6_10)]])}</div>
  ${f.heights.length ? `<div class="card"><h3>${T("New snow by height", "Nowy śnieg wg wysokości")}</h3><div class="ht"><span></span><span class="sub">${T("Last 72&nbsp;h", "Ostatnie 72&nbsp;h")}</span><span class="sub">${T("Next 72&nbsp;h", "Następne 72&nbsp;h")}</span>${f.heights.slice().reverse().map((x) => `<b>${x.h} m</b>${[["past", x.past], ["next", x.next]].map(([c, v]) => `<span class="hb ${c}"><i style="width:${Math.max(v >= 0.5 ? 4 : 0, v / top * 50)}%"></i>${cm(v)}</span>`).join("")}`).join("")}</div><p class="small muted">${T("Fallen snow settles, so the ground gains less than the sum.", "Śnieg osiada, więc pokrywa rośnie mniej niż suma opadów.")}</p></div>` : ""}`;
}
const packOf = (p, f) => { const h = S.histOf(p.id); return once(`p${p.id}`, `${P.lang}|${f.depth}|${f.at}|${h && h.length && h[h.length - 1][0]}|${slot()}`, () => K.snowpack(h, f.depth)); };
const surface = (p, f) => { const k = packOf(p, f); return k && k.layers[0] || null; };
function packHTML(p, f) {
  const k = packOf(p, f); if (!k) return ""; const t = k.layers[0], n = (l) => Math.max(1, Math.round(l.cm)); let from = 0;
  return `<h2>${T("Type of snow", "Rodzaj śniegu")}</h2><div class="card">${t ? `<h3>${T("On top", "Na wierzchu")}: ${(t.hard || t.label).toLowerCase()}</h3><p class="muted">${t.crust ? T("Hard surface over softer snow.", "Twarda powierzchnia na miększym śniegu.") : t.feel + "."}</p><div class="pack">${k.layers.map((l) => { const a = Math.round(from); from += l.cm; return `<div class="layer ${l.type}${l.weak ? " weak" : ""}" style="min-height:${Math.min(120, Math.max(60, l.cm * 1.1))}px"><span class="cmn">${a} cm</span><span class="sw2"></span><span class="gr"><b>${l.label}</b><br><span class="sub">${l.feel}. ${T("Fell", "Spadł")} ${l.dates}.${l.crust ? ` ${l.crust}.` : ""}</span></span><b>${n(l)} cm</b></div>`; }).join("")}<div class="layer ground"><span class="cmn">${Math.round(from)} cm</span><span class="sw2"></span><span class="gr sub">${T("Ground", "Grunt")}</span></div></div>` : `<p>${T("No snowpack at this height.", "Brak pokrywy na tej wysokości.")}</p>`}<p class="small muted">${T("An estimate from 60 days of model weather, not a measured profile. Wind can make it very different from slope to slope.", "Szacunek z 60 dni pogody modelowej, nie zmierzony profil. Przez wiatr na każdym stoku może być inaczej.")}</p></div>`;
}
// ---------- friend reports ----------
const SURF = { powder: ["Powder", "Puch"], packed: ["Wind-packed", "Zbity przez wiatr"], crust: ["Crust", "Szreń"], wet: ["Wet", "Mokry"], ice: ["Icy", "Lód"], groomed: ["Groomed", "Wyratrakowane"], thin: ["Thin, rocks", "Cienko, kamienie"] };
const RATE = [["Not worth it", "Nie warto"], ["OK", "W porządku"], ["Great", "Super"]];
const cleanReport = (r) => { if (!r || typeof r !== "object" || !K.PLACES.some((p) => p.id === r.p) || !Object.hasOwn(SURF, String(r.s)) || ![0, 1, 2].includes(r.q) || typeof r.t !== "number" || !(r.t <= Date.now() + 600000 && r.t > Date.now() - 3 * 86400000)) return null; return { p: r.p, s: r.s, q: r.q, t: +r.t, n: line(r.n, 140), w: line(r.w, 24) }; }, line = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
const enc = (r) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(r)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const dec = (s) => { try { return cleanReport(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))))); } catch { return null; } };
const reportsFor = (id) => S.reports.filter((r) => r.p === id && Date.now() - r.t < 3 * 86400000).sort((a, b) => b.t - a.t);
const reportHTML = (r) => `<div class="row"><div><b>${K.pick(SURF[r.s])}, ${K.pick(RATE[r.q]).toLowerCase()}</b><br>${r.n ? esc(r.n) + "<br>" : ""}<span class="small muted">${esc(r.w || T("Friend", "Znajomy"))}, ${K.age(r.t).text}</span></div></div>`;

// ---------- screens ----------
const rb = (a, icon, label, on) => `<button class="rb${on ? " on" : ""}" data-a="${a}" aria-label="${label}">${ic(icon)}</button>`;
const shut = (attr = 'data-a="back"') => `<button class="rb x" ${attr} aria-label="${T("Close", "Zamknij")}">${ic("close")}</button>`;
const title = (t, sub, x) => `<header class="hd"><div><h1>${t}</h1>${sub || ""}</div>${x}</header>`;
const searchBar = () => `<header class="hd find"><label class="sb">${ic("search")}<input id="q" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="${T("Resort, peak or town", "Ośrodek, szczyt lub miasto")}" aria-label="${T("Search places", "Szukaj miejsc")}" value="${esc(query)}"></label>${query || browse ? shut('data-a="cancel"') : `<button class="rb" data-t="more" aria-label="${T("Settings", "Ustawienia")}">${ic("sliders")}</button>`}</header>`;
const segments = () => `<div class="seg">${[["resort", T("Resorts", "Ośrodki")], ["touring", T("Touring", "Skitury")]].map(([v, l]) => `<button data-set="kind:${v}" class="${tab === "list" && P.kind === v ? "on" : ""}">${l}</button>`).join("")}<button data-t="outlook" class="${tab === "outlook" ? "on" : ""}">${T("Outlook", "Przegląd")}</button></div>`;
const section = (left) => `<div class="sec"><div>${left}${ageHTML(oldest())}</div><button class="rb${busy ? " busy" : ""}" data-a="refresh" aria-label="${T("Refresh", "Odśwież")}">${ic("refresh")}</button></div>`;
const badge = (p) => `<span class="bd ${p.kind}">${ic(p.kind === "touring" ? "peak" : "lift")}</span>`;
const SORT = () => [["5d", T("Most snow in 5 days", "Najwięcej śniegu w 5 dni")], ["610", T("Most snow on days 6–10", "Najwięcej śniegu w dniach 6–10")], ["near", T("Nearest to me", "Najbliżej mnie")], ["mine", T("My order", "Moja kolejność")]];
const away = (p) => (S.here ? K.km(S.here, p) : null), awayText = (p) => (S.here && p.id !== "here" ? `, ${Math.round(away(p))}&nbsp;km` : "");
const hereRow = () => {
  const p = places.find((x) => x.id === "here"), i = p && info(p);
  return `<div class="card slim"><button class="row" data-a="here"><span class="bd me">${ic("locate")}</span><span class="gr"><b>${T("My location", "Moja lokalizacja")}</b><br><span class="sub">${finding ? T("Finding you…", "Szukam Cię…") : i && i.f ? `${Math.round(p.elev)} m, ${K.age(S.here ? S.here.at : i.f.at).text}` : T("Snow and avalanche info where you are", "Śnieg i lawiny tam, gdzie jesteś")}</span></span>${i && i.f ? `<span class="tot"><b>${cm(i.f.next5)}</b><span class="sub">${T("in 5 days", "w 5 dni")}</span></span>` : ic("next", "go")}</button></div>`;
};
function listHTML() {
  const all = places.filter((p) => p.kind === P.kind && p.id !== "here" && !p.temp).map(info), late = P.sort === "610", sum = (i) => (i.f ? (late ? i.f.next6_10 : i.f.next5) : -1), order = P.sort === "near" && S.here ? all.slice().sort((a, b) => away(a.p) - away(b.p)) : P.sort === "mine" ? all : all.slice().sort((a, b) => sum(b) - sum(a));
  return searchBar() + segments() + section(`<button class="h2" data-a="sort">${SORT().find(([k]) => k === P.sort)[1]}${ic("down")}</button>`)
    + hereRow() + `<div class="card list">`
    + order.map((i) => (i.f ? `<button class="place" data-d="${i.p.id}"><span class="r">${badge(i.p)}<span class="gr"><span class="nm">${esc(i.p.name)}</span><span class="sub">${esc(K.pick(i.p.region))}, ${Math.round(i.p.elev)}&nbsp;m${awayText(i.p)}</span></span><span class="tot"><b>${cm(sum(i))}</b><span class="sub">${late ? T("days 6–10", "dni 6–10") : T("in 5 days", "w 5 dni")}</span></span></span>${chart(i.p.id, i.f)}${states(i)}<span class="sub">${((t) => (t ? T(`On top: ${(t.hard || t.label).toLowerCase()}. `, `Na wierzchu: ${(t.hard || t.label).toLowerCase()}. `) : ""))(surface(i.p, i.f))}${T(`Gusts to ${maxGust(i.f)} km/h`, `Porywy do ${maxGust(i.f)} km/h`)}${i.f.now.freeze == null ? "" : T(`, 0° at ${i.f.now.freeze} m`, `, 0° na ${i.f.now.freeze} m`)}${reportsFor(i.p.id).length ? `, ${T("friends' reports", "relacje znajomych")}: ${reportsFor(i.p.id).length}` : ""}</span></button>`
      : `<div class="place"><span class="nm">${esc(i.p.name)}</span><p class="muted">${busy ? T("Loading…", "Wczytuję…") : i.expired ? T("The saved forecast has run out. Connect to update.", "Zapisana prognoza wygasła. Połącz się, aby odświeżyć.") : T("No forecast saved. Connect and refresh.", "Brak zapisanej prognozy. Połącz się i odśwież.")}</p></div>`)).join("")
    + (order.length ? "" : `<p>${T("Nothing here yet. Search for one above.", "Nic tu jeszcze nie ma. Wyszukaj je powyżej.")}</p>`) + `</div>${key()}${METEO()}`;
}
const REF = { lat: 49.3, lon: 19.9 }, mid = () => S.here || REF; // closer places first; without a position, seen from the Tatras
const foundRow = (attr, kind, name, sub, m) => `<button class="row" ${attr}><span class="bd ${kind}">${ic(kind === "resort" ? "lift" : kind === "touring" ? "peak" : "map")}</span><span class="gr"><b>${esc(name)}</b><br><span class="sub">${esc(sub)}</span></span><span class="tot m"><b>${m == null ? "" : `${m}&nbsp;m`}</b></span></button>`;
const resortRow = (r, n) => foundRow(`data-r="${n}"`, "resort", r[0], [r[2], r[3] && K.country(r[3])].filter(Boolean).join(", ") + (S.here ? `, ${Math.round(K.km(S.here, { lat: r[4], lon: r[5] }))} km` : ""), r[7]);
let shown = []; // resorts on screen, for data-r
function searchHTML() {
  if (!hay.length && S.resorts.rows.length) hay = K.resortHay(S.resorts.rows);
  const q = K.fold(query), box = (t, rows, note) => (rows.length || note ? `<h2>${t}</h2><div class="card">${rows.join("")}${note || ""}</div>` : ""), R = T("Ski resorts", "Ośrodki narciarskie"), credit = `<p class="small muted">${T("Resorts", "Ośrodki")}: OpenSkiMap.org, <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>, Skimap.org. ${T("Peaks and towns", "Szczyty i miejscowości")}: GeoNames</p>`;
  if (!q) { // nothing typed yet: resorts to look through
    shown = S.here ? S.resorts.rows.map((r) => [K.km(S.here, { lat: r[4], lon: r[5] }), r]).sort((a, b) => a[0] - b[0]).slice(0, 12).map((x) => x[1]) : S.resorts.rows.slice(0, 12);
    return searchBar() + (shown.length ? box(S.here ? T("Ski resorts near you", "Ośrodki narciarskie blisko Ciebie") : T("Biggest ski resorts", "Największe ośrodki narciarskie"), shown.map(resortRow)) + credit : `<p class="muted">${T("Type a ski resort, a peak or a town.", "Wpisz ośrodek narciarski, szczyt lub miejscowość.")}</p>`);
  }
  const own = places.filter((p) => !p.temp && q.split(" ").every((w) => ` ${K.fold(p.name + " " + K.pick(p.region))}`.includes(" " + w))).map(info), ownRow = (i) => `<button class="row" data-d="${i.p.id}">${badge(i.p)}<span class="gr"><b>${esc(i.p.name)}</b><br><span class="sub">${esc(K.pick(i.p.region))}, ${Math.round(i.p.elev)}&nbsp;m</span></span>${i.f ? `<span class="tot"><b>${cm(i.f.next5)}</b><span class="sub">${T("in 5 days", "w 5 dni")}</span></span>` : ""}</button>`;
  const have = (name, lat, lon, km) => places.some((p) => !p.temp && K.km(p, { lat, lon }) < km && (km < 3 || K.fold(p.name) === K.fold(name)));
  shown = K.findResorts(S.resorts.rows, hay, query).filter((r) => !have(r[0], r[4], r[5], 5));
  const now = found && found.q === query.trim() ? found : null, geo = (now && now.a) || [], pick = (k) => geo.map((x, n) => [x, n]).filter(([x]) => K.geoKind(x.feature_code) === k && !(k === "peak" && have(x.name, x.latitude, x.longitude, 1.5))).map(([x, n]) => foundRow(`data-i="${n}"`, k === "peak" ? "touring" : "find", x.name, area(x), x.elevation > -500 ? Math.round(x.elevation) : null));
  const peaks = own.filter((i) => i.p.kind === "touring").map(ownRow).concat(pick("peak")), towns = pick("town"), lifts = own.filter((i) => i.p.kind === "resort").map(ownRow).concat(shown.map(resortRow));
  const state = q.length < 3 ? "" : !now || !now.a && !now.error ? `<p class="muted">${T("Searching peaks and towns…", "Szukam szczytów i miejscowości…")}</p>` : now.error ? `<p class="muted">${T("Peaks and towns couldn't be searched. Check your connection.", "Wyszukiwanie szczytów i miejscowości nie powiodło się. Sprawdź połączenie.")}</p><button class="btn" data-a="geo">${T("Try again", "Spróbuj ponownie")}</button>` : "";
  return searchBar() + box(R, lifts) + box(T("Peaks and touring", "Szczyty i skitury"), peaks) + box(T("Towns", "Miejscowości"), towns) + state + (now && now.a && !lifts.length && !peaks.length && !towns.length ? `<p>${T("Nothing found. Try the nearest town.", "Nic nie znaleziono. Spróbuj najbliższej miejscowości.")}</p>` : "") + credit;
}
const packRow = (p) => { const k = S.packOf(p); if (packing && packing.id === p.id) return `<p>${T("Saving the map…", "Zapisuję mapę…")}</p><progress max="1" value="${packing.v}"></progress>`; return k ? `<p class="ok">${ic("check")}${T("Saved", "Zapisane")} ${K.age(k.at).text} (${T((k.bytes / 1e6).toFixed(1), (k.bytes / 1e6).toFixed(1).replace(".", ","))} MB)${k.lines ? "" : `. ${T("Trails weren't available.", "Szlaki były niedostępne.")}`}${k.base ? "" : ` ${T("The background map is missing, so tap Update.", "Brakuje podkładu mapy, stuknij Aktualizuj.")}`}${k.snow ? "" : ` ${T("Snow layer wasn't available.", "Warstwa śniegu była niedostępna.")}`}</p><div class="two"><button class="btn" data-pack="${p.id}">${T("Update", "Aktualizuj")}</button><button class="btn red" data-unpack="${p.id}">${T("Delete", "Usuń")}</button></div>` : `<p class="small muted">${T("Saves the map, slopes and forecast within 12 km. Do it on Wi-Fi before you leave.", "Zapisuje mapę, nachylenia i prognozę w promieniu 12 km. Zrób to na Wi-Fi przed wyjazdem.")}</p><button class="btn main" data-pack="${p.id}">${ic("save")}${T("Save for offline", "Zapisz offline")}</button>`; };
function detailHTML(p) {
  const i = info(p), f = i.f, sv = K.service(p), rep = K.PLACES.some((x) => x.id === p.id), rs = reportsFor(p.id), saved = S.packOf(p);
  const act = (attr, icon, label, main) => `<button class="act${main ? " main" : ""}" ${attr}>${ic(icon)}${label}</button>`;
  const h = title(esc(p.name), `<p class="where">${esc(K.pick(p.region))}, ${p.base != null ? `${p.base}–${p.top}` : Math.round(p.elev)}&nbsp;m${S.here && p.id !== "here" ? T(`, ${Math.round(away(p))} km away`, `, ${Math.round(away(p))} km stąd`) : ""}</p>${ageHTML((S.spotOf(p.id) || {}).at || null)}`, shut())
    + `<div class="acts">${p.temp ? act(`data-keep="${p.id}"`, "plus", T("Add", "Dodaj"), true) : act(`data-pack="${p.id}"`, saved ? "check" : "save", saved ? T("Saved", "Zapisane") : T("Offline", "Offline"), true)}<a class="act" href="${sv.url}" target="_blank" rel="noopener" title="${esc(sv.link)}">${ic("warn")}${T("Avalanches", "Lawiny")}</a>${rep ? act(`data-rep="${p.id}"`, "note", T("Report", "Relacja")) : ""}${act(`data-map="${p.id}"`, "map", T("Map", "Mapa"))}</div>`;
  if (!f) return h + `<div class="card">${T("No valid forecast. Connect to update.", "Brak ważnej prognozy. Połącz się, aby odświeżyć.")}</div><h2>${T("Avalanche danger", "Zagrożenie lawinowe")}</h2><div class="card">${dangerHTML(p, i.danger)}</div>${rescueHTML(p)}`;
  return h + `<dl class="strip">${[[T("Now", "Teraz"), `${wx(f.now.code)}${deg(f.now.temp)}`], [T("5 days", "5 dni"), cm(f.next5)], [T("Gusts, 12 h", "Porywy, 12 h"), `${maxGust(f)} km/h`], [T("0° level", "Poziom 0°"), f.now.freeze == null ? "—" : `${f.now.freeze} m`]].map(([l, v]) => `<div><dt>${l}</dt><dd>${v}</dd></div>`).join("")}</dl>
  <div class="card">${chart(p.id, f)}${agreeHTML(p.id, f)}</div>
  <h2>${T("Avalanche danger", "Zagrożenie lawinowe")}</h2><div class="card">${dangerHTML(p, i.danger)}</div>${signsHTML(p, f)}${rescueHTML(p)}
  ${gainHTML(f)}
  ${packHTML(p, f)}
  <h2>${T("Conditions", "Warunki")}</h2><div class="card"><div class="cond"><h3>${status(i.ready.level, i.ready.short)}</h3><p>${i.ready.detail}</p></div><div class="cond"><h3>${status(i.tour.level, `${T("Off-piste snow", "Śnieg poza trasą")}: ${i.tour.label.toLowerCase()}`)}</h3><p>${i.tour.detail}</p><p class="small muted">${T("Describes the snow, not how safe it is.", "Opisuje śnieg, a nie bezpieczeństwo.")}${p.note ? " " + esc(K.pick(p.note)) : ""}</p></div></div>
  ${rep ? `<h2>${T("Friends' reports", "Relacje znajomych")}</h2><div class="card">${rs.map(reportHTML).join("") || `<p class="muted">${T("None in the last 3 days.", "Brak z ostatnich 3 dni.")}</p>`}<div class="two" style="margin-top:8px"><button class="btn" data-rep="${p.id}">${T("Send yours", "Wyślij swoją")}</button><button class="btn" data-a="paste">${T("Add from link", "Dodaj z linku")}</button></div></div>` : ""}
  <h2>${T("Offline map", "Mapa offline")}</h2><div class="card" id="pack">${packRow(p)}</div>
  <h2>${T("Next 48 hours", "Najbliższe 48 godzin")}</h2>${hourlyHTML(f)}
  <h2>${T("Day by day", "Dzień po dniu")}</h2><div class="card">${f.days.map((d) => `<div class="day"><div class="wn"><b>${K.dayName(d)}</b><br><span class="small muted">${K.shortDate(d)}</span></div><div class="ic" title="${K.weather(d.code)}">${wx(d.code)}</div><div class="in"><b class="${d.snow >= 1 ? "hot" : ""}">${cm(d.snow)}</b>${d.rain >= 1 ? `, ${T("rain", "deszcz")} ${Math.round(d.rain)} mm` : ""}<br><span class="small muted">${T("gusts", "porywy")} ${d.gust} km/h${d.freeze != null ? `, 0° ${T("at", "na")} ${Math.round(d.freeze / 50) * 50} m` : ""}</span></div><div class="tp"><b>${deg(d.tMax)}</b><br><span class="small muted">${deg(d.tMin)}</span></div></div>`).join("")}</div>
  ${imgwHTML(p)}
  ${K.isTouring(p) ? "" : `<h2>${T("Lifts", "Wyciągi")}</h2><div class="card"><p>${K.openText(p)}</p><div class="opts">${[["auto", T("Automatic", "Automatycznie")], ["open", T("Open", "Otwarte")], ["closed", T("Closed", "Zamknięte")]].map(([v, l]) => `<button data-st="${p.id}:${v}" class="${(p.status || "auto") === v ? "on" : ""}">${l}</button>`).join("")}</div></div>`}
  ${p.group === "custom" && !p.temp && p.id !== "here" ? `<h2>${T("This place", "To miejsce")}</h2><div class="card"><p class="sub">${T("Show it under", "Pokazuj w zakładce")}</p><div class="opts">${[["resort", T("Resorts", "Ośrodki")], ["touring", T("Touring", "Skitury")]].map(([k, l]) => `<button data-kind="${p.id}:${k}" class="${p.kind === k ? "on" : ""}">${l}</button>`).join("")}</div><label>${T("Height for the forecast (m)", "Wysokość dla prognozy (m)")}<input id="el" data-id="${p.id}" type="number" inputmode="numeric" min="0" max="8800" value="${Math.round(p.elev)}"></label>${p.base != null ? `<p class="small muted">${T(`Set by itself to the top of the slopes. They run from ${p.base} to ${p.top} m.`, `Ustawiona sama na górę tras. Trasy: od ${p.base} do ${p.top} m.`)}</p>` : ""}</div>` : ""}
  ${METEO()}${p.temp ? "" : `<button class="btn red" data-hide="${p.id}">${T("Remove this place", "Usuń to miejsce")}</button>`}`;
}
function outlookHTML() {
  const groups = {}; places.filter((p) => !p.temp).map(info).filter((i) => i.f).forEach((i) => (groups[i.p.group || "custom"] ||= []).push(i));
  return searchBar() + segments() + section(`<span class="h2">${T("Next 5 days by region", "Najbliższe 5 dni wg regionu")}</span>`) + Object.keys(K.GROUPS).filter((g) => groups[g]).map((g) => {
    const a = groups[g].sort((x, y) => y.f.next5 - x.f.next5), top = a[0], hi = top.f.next5, days = top.f.days, big = days.slice(0, 5).reduce((m, d) => (d.snow > m.snow ? d : m)), gust = days.slice(0, 5).reduce((m, d) => (d.gust > m.gust ? d : m)), dg = a.map((i) => i.danger).filter((d) => d && d.today).sort((x, y) => y.n - x.n)[0], ag = K.agreement(S.modelsOf(top.p.id), top.f.next120);
    const t = [hi >= 1 ? T(`Up to ${cm(hi)} in 5 days at ${top.p.name}, most on ${K.dayName(big, true)} (${cm(big.snow)}).`, `Do ${cm(hi)} w 5 dni: ${top.p.name}, najwięcej: ${K.dayName(big, true)} (${cm(big.snow)}).`) : T("No meaningful snow in the next 5 days.", "Bez istotnych opadów śniegu przez 5 dni.")];
    if (gust.gust >= 60) t.push(T(`Gusts near ${gust.gust} km/h on ${K.dayName(gust, true)}.`, `Porywy ok. ${gust.gust} km/h: ${K.dayName(gust, true)}.`));
    if (hi >= 1 && ag && ag.level === "poor") t.push(T("Models disagree, so check again later.", "Modele są niezgodne, sprawdź ponownie później."));
    if (dg) t.push(T(`Avalanche danger up to ${dg.n} today.`, `Zagrożenie lawinowe dziś do ${dg.n}.`));
    return `<h2>${K.pick(K.GROUPS[g])}</h2><div class="card">${chart(top.p.id, top.f)}<p>${esc(t.join(" "))}</p>${a.map((i) => `<button class="row" style="width:100%" data-d="${i.p.id}"><span>${esc(i.p.name)}</span><b class="${i.f.next5 >= 1 ? "hot" : ""}">${cm(i.f.next5)}</b></button>`).join("")}</div>`;
  }).join("") + `<p class="small muted">${T("Written automatically from weather models.", "Tekst tworzony automatycznie z modeli pogodowych.")}</p>` + METEO();
}
function moreHTML() {
  const opt = (k, o) => `<div class="opts">${o.map(([v, l]) => `<button data-set="${k}:${v}" class="${P[k] === v ? "on" : ""}">${l}</button>`).join("")}</div>`, pk = Object.keys(S.packs), hid = S.hiddenPlaces();
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  return `${title(T("Settings", "Ustawienia"), "", shut('data-t="list"'))}${standalone ? "" : `<div class="note"><b>${T("Install Nawis", "Zainstaluj Nawis")}</b><br>${T("iPhone: Share → Add to Home Screen. Android: menu → Install app. Install first, then save maps, so your phone keeps them.", "iPhone: Udostępnij → Do ekranu początkowego. Android: menu → Zainstaluj aplikację. Najpierw zainstaluj, potem zapisuj mapy, żeby telefon ich nie usunął.")}</div>`}
  <div class="card"><div class="row"><div><b>${T("Sun mode", "Tryb słoneczny")}</b><br><span class="small muted">${T("Black on white, bigger text and buttons", "Czarne na białym, większy tekst i przyciski")}</span></div><button class="sw${P.sun ? " on" : ""}" data-a="sun" role="switch" aria-checked="${P.sun}" aria-label="${T("Sun mode", "Tryb słoneczny")}"></button></div></div>
  <h2>${T("Language", "Język")}</h2>${opt("lang", [["pl", "Polski"], ["en", "English"]])}
  <h2>${T("Map performance", "Wydajność mapy")}</h2>${opt("perf", [["outdoor", T("Outdoor (saves battery)", "W terenie (oszczędza baterię)")], ["balanced", T("Balanced", "Zrównoważona")], ["max", T("Maximum", "Maksymalna")]])}
  <h2>${T("Places", "Miejsca")}</h2><button class="btn main" data-a="add">${ic("plus")}${T("Add a place", "Dodaj miejsce")}</button>${hid.map((p) => `<button class="btn" data-un="${p.id}">${T("Show again:", "Przywróć:")} ${esc(p.name)}</button>`).join("")}
  <h2>${T("Offline maps", "Mapy offline")}</h2><div class="card">${pk.length ? pk.map((id) => `<div class="row"><span>${esc(S.packs[id].name)}<br><span class="small muted">${K.age(S.packs[id].at).text}, ${(S.packs[id].bytes / 1e6).toFixed(1)} MB</span></span><button class="btn red" data-unpack="${id}">${T("Delete", "Usuń")}</button></div>`).join("") : `<p>${T("None saved. Open a place and tap Save for offline.", "Brak. Otwórz miejsce i stuknij Zapisz offline.")}</p>`}</div>
  <h2>${T("Sources", "Źródła")}</h2><div class="card small">${METEO()}<p>${T("Weather models", "Modele pogodowe")}: DWD, ECMWF, NOAA. ${T("Place search", "Wyszukiwanie miejsc")}: GeoNames</p><p>${T("Ski resorts, runs and lifts", "Ośrodki, trasy i wyciągi")}: <a href="https://openskidata.org/" target="_blank" rel="noopener">OpenSkiData / OpenSkiMap.org</a>, © OpenStreetMap contributors (ODbL), Skimap.org, Who's On First, © Mapterhorn</p>${IMGW}<p>${T("Avalanche level for Tyrol only", "Stopień lawinowy tylko dla Tyrolu")}: Avalanche Warning Service of the Province of Tyrol, avalanche.report (CC BY 4.0)</p><p>${T("Trails, huts", "Szlaki, schroniska")}: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a> (ODbL)</p><p>${T("Background map", "Podkład mapy")}: <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a>, ${T("data from", "dane z")} <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></p><p>${T("Topo map", "Mapa topo")}: © OpenStreetMap, SRTM, OpenTopoMap (CC-BY-SA)</p><p>${T("Terrain", "Teren")}: <a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">© Mapterhorn, ${T("full list of sources", "pełna lista źródeł")}</a></p></div><h2>${T("Privacy", "Prywatność")}</h2><div class="card small"><p>${T("No accounts, no ads, no tracking. Your settings, places and reports stay on this phone. Your location is used only if you allow it: for the map, distances and My location. The exact position is only shown on the map and never saved. This phone keeps it rounded to about 1 km. If you open My location, that rounded position goes to Open-Meteo to get its forecast.", "Bez kont, reklam i śledzenia. Ustawienia, miejsca i relacje zostają w tym telefonie. Lokalizacja jest używana tylko za Twoją zgodą: na mapie, do odległości i w Mojej lokalizacji. Dokładna pozycja jest tylko pokazywana na mapie, nigdy zapisywana. Telefon zapamiętuje ją w zaokrągleniu do ok. 1 km. Gdy otworzysz Moją lokalizację, ta zaokrąglona pozycja trafia do Open-Meteo po prognozę.")}</p><p>${T("Like any website, the services that deliver data can see your IP address: GitHub, Open-Meteo, OpenFreeMap, OpenTopoMap and Mapterhorn (terrain).", "Jak przy każdej stronie, usługi dostarczające dane widzą Twój adres IP: GitHub, Open-Meteo, OpenFreeMap, OpenTopoMap i Mapterhorn (teren).")}</p></div>${S.here ? `<button class="btn red" data-a="forget">${T("Delete my position", "Usuń moją pozycję")}</button>` : ""}<h2>${T("Safety", "Bezpieczeństwo")}</h2><div class="card small"><p>${T("Unofficial app, not connected with TOPR, GOPR, IMGW or any avalanche service. Nawis is a planning aid. It doesn't replace the avalanche bulletin or your own judgement.", "Aplikacja nieoficjalna, niezwiązana z TOPR, GOPR, IMGW ani służbami lawinowymi. Nawis pomaga w planowaniu. Nie zastępuje biuletynu lawinowego ani własnej oceny.")}</p></div>`;
}

// ---------- map and sheet ----------
// One map behind everything, one sheet on top. On wide or sideways screens the sheet becomes a side panel.
const side = matchMedia("(min-width:820px),(orientation:landscape) and (max-height:520px)");
const root = document.documentElement, sheet = $("#sheet"), view = $("#view");
// Phones colour their status bar after the page. There the map's own colour goes up behind the clock, see tint in map.js.
const bar = !!navigator.standalone || matchMedia("(display-mode:standalone) and (pointer:coarse)").matches || /iP(hone|ad|od)/.test(navigator.userAgent); root.classList.toggle("bar", bar);
const skyMeta = (c) => document.querySelectorAll('meta[name="theme-color"]').forEach((m) => (m.content = c));
const dark = () => !P.sun && matchMedia("(prefers-color-scheme:dark)").matches;
let snap = "half", listSnap = "half", mapWanted = false, mapFailed = false;
const thrifty = () => P.perf === "outdoor" || !!(navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || "")));
const safeB = () => parseInt(getComputedStyle(root).getPropertyValue("--b")) || 0;
const height = (s) => (s === "peek" ? 90 : s === "half" ? Math.round(innerHeight * 0.5) : innerHeight - 14 - (parseInt(getComputedStyle(root).getPropertyValue("--t")) || 0));
const put = (h) => root.style.setProperty("--sh", h + "px");
function setSnap(s) { snap = s; put(height(s)); sheet.dataset.snap = s; root.classList.toggle("full", s === "full"); if (s !== "full") startMap(); }
function setSnap0() { put(height(snap)); sheet.dataset.snap = snap; root.classList.toggle("full", snap === "full"); }
function mapUI() {
  const L = X.layers, per = X.getPeriod(), name = { "24h": "24 h", "72h": "72 h", "7d": T("7 days", "7 dni") }[per] || (periods().find(([k]) => k === per) || [])[1];
  $("#mapui").innerHTML = mapWanted && !mapFailed ? `<div class="ctl"><div>${rb("layers", "layers", T("Map layers", "Warstwy mapy"))}${rb("locate", "locate", T("Show my position", "Pokaż moją pozycję"), X.following())}${rb("sun", "sun", T("Sun mode", "Tryb słoneczny"), P.sun)}</div><button class="rb${P.d3 ? " on" : ""}" id="m3" data-a="3d">3D</button><button class="rb" id="cmp" data-a="north" aria-label="${T("Turn north up", "Obróć na północ")}" hidden><svg class="i" id="needle" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 3.600 9H8.400z" fill="#FF453A" stroke="none"/><path d="m12 21-3.600-9h7.200z" fill="currentColor" stroke="none"/></svg></button></div>
  <button class="legend" data-a="layers">${L.snow ? `<b>${T("New snow", "Nowy śnieg")}, ${name}</b><i></i><span><u>1</u><u>10</u><u>20</u><u>35</u><u>60 cm</u></span>` : `<b>${T("Map layers", "Warstwy mapy")}</b>`}${L.slope ? `<span class="sl">${[["27°", "#F2E24A"], ["30°", "#F5A623"], ["35°", "#E8452C"], ["40°", "#B5179E"], ["45°", "#3D0E6B"]].map(([a, c]) => `<u><em style="background:${c}"></em>${a}</u>`).join("")}</span>` : ""}</button>
  <div class="mcr"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>, ${{ map: `<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a>, `, topo: `SRTM, <a href="https://opentopomap.org" target="_blank" rel="noopener">© OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC-BY-SA</a>), ` }[X.baseNow()] || ""}<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>, <a href="https://openskimap.org/" target="_blank" rel="noopener">OpenSkiMap</a>, <a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">© Mapterhorn</a></div>`
    : `<div class="nomap">${mapFailed ? `<p>${T("The map couldn't open.", "Nie udało się otworzyć mapy.")}</p>` : `<button class="btn" data-a="openmap">${ic("map")}${T("Open the map", "Otwórz mapę")}</button>`}</div>`;
  turn(X.bearing());
}
const mapStatus = () => { const e = $("#mst"); if (e) e.textContent = S.grid.at ? T(`Snow data from ${K.age(S.grid.at).text}`, `Dane o śniegu: ${K.age(S.grid.at).text}`) : T("No snow data yet", "Brak danych o śniegu"); };
const turn = (b) => { const e = $("#needle"); if (!e) return; $("#cmp").hidden = Math.abs(b) < 1; e.style.transform = `rotate(${-b}deg)`; };
const periods = () => { const f = places.map(info).find((i) => i.f); return [["24h", "24 h"], ["72h", "72 h"], ["7d", T("7 days", "7 dni")]].concat(((f && f.f.days) || []).slice(0, 7).map((d, i) => ["d" + i, i ? K.dayName(d, true) : T("today", "dziś")])); };
function layersDialog() {
  const sw = (k, l, sub) => `<div class="row"><div>${l}${sub ? `<br><span class="sub">${sub}</span>` : ""}</div><button class="sw${X.layers[k] ? " on" : ""}" data-l="${k}" role="switch" aria-checked="${X.layers[k]}" aria-label="${l}"></button></div>`, o = (d, l, on) => `<button data-${d} class="${on ? "on" : ""}">${l}</button>`;
  openDlg(`<h1>${T("Map layers", "Warstwy mapy")}</h1><p class="sub" id="mst"></p><h2>${T("New snow for", "Nowy śnieg z okresu")}</h2><div class="opts">${periods().map(([k, l]) => o(`p="${k}"`, l, X.getPeriod() === k)).join("")}</div><div class="card">${sw("snow", T("New snow", "Nowy śnieg"))}${sw("slope", T("Slope angle", "Nachylenie"), T("Terrain over 27°", "Teren powyżej 27°"))}${sw("aval", T("Avalanche level", "Stopień lawinowy"), T("Tyrol, and levels you entered", "Tyrol i stopnie wpisane przez Ciebie"))}${sw("resorts", T("All ski resorts", "Wszystkie ośrodki narciarskie"), T("Tap a name for the forecast, hold it to add the resort", "Stuknij nazwę, by zobaczyć prognozę, przytrzymaj, by dodać"))}${sw("lines", T("Ski runs, lifts and trails", "Trasy narciarskie, wyciągi i szlaki"), T("Zoom in to see them. Hiking trails: around the place you open", "Widoczne po przybliżeniu. Szlaki: wokół otwartego miejsca"))}</div><h2>${T("Background", "Podkład")}</h2><div class="opts">${o('b="map"', T("Map", "Mapa"), P.base === "map")}${o('b="topo"', T("Topo map", "Mapa topo"), P.base === "topo")}${o('b="relief"', T("Relief only", "Sama rzeźba"), P.base === "relief")}</div><p class="small muted">${T("The topo map has contour lines but needs signal. The other two work offline in saved areas.", "Mapa topo ma poziomice, ale wymaga zasięgu. Pozostałe działają offline w zapisanych obszarach.")}</p>${closeBtn()}`, "low"); mapStatus();
}
/** The map is about 1 MB, so it waits until the list is on screen, and in battery or data-saving mode until someone asks. */
async function startMap(ask) {
  if (mapWanted && X.isOpen()) return; if (!ask && !mapWanted && thrifty()) return;
  mapWanted = true; mapFailed = false; mapUI();
  try {
    await X.openMap({ onHere: (m) => { const was = S.here, moved = !was || K.km(was, m) > 1.5; if (!moved && Date.now() - was.at < 300000) return; S.setHere(m.lat, m.lon); if (moved && !query && !dlg.open) render(true); }, onNoGps: noGps, onMe: meDialog, onResort: (n) => preview(fromResort(S.resorts.rows[n])), onHoldResort: (n) => addResort(S.resorts.rows[n]), onFollow: (v) => { const e = $(".ctl [data-a=locate]"); if (e) e.classList.toggle("on", v); }, spots: onMap(), bar, onSky: (c) => { root.style.setProperty("--sky", c); skyMeta(c); }, calm: (v) => root.classList.toggle("calm", v),
      covers: () => { const o = $("#map").getBoundingClientRect(); return [...document.querySelectorAll(".ctl>*,.legend,.mcr"), ...(side.matches ? [] : [sheet])].map((e) => e.getBoundingClientRect()).filter((q) => q.width).map((q) => [q.left - o.left, q.top - o.top, q.right - o.left, q.bottom - o.top]); }, focus: places.find((p) => p.id === detail) || null, dark: dark(), savePrefs: S.savePrefs, onGrid: mapStatus, onRotate: turn, onBase: () => mapUI(),
      pad: () => (side.matches ? { left: sheet.offsetWidth + 16, bottom: 0 } : { left: 0, bottom: height(snap) + 8 }),
      onPin: (p) => openPlace(p.id), onEmpty: () => { if (!side.matches && snap !== "peek") setSnap("peek"); },
      on3d: (v) => { const e = $("#m3"); if (e) e.classList.toggle("on", v); } });
    S.loadResorts().then((y) => { if (y) X.setResorts(S.resorts.rows, ownResorts()); });
  } catch (e) { mapFailed = true; mapUI(); console.warn(e); }
}
/** Resorts that already have a pin of their own, so they aren't drawn twice. */
let ownFor = "", ownSet = new Set();
function ownResorts() {
  const mine = places.filter((p) => p.id !== "here" && !p.temp && p.kind === "resort"), k = S.resorts.rows.length + mine.map((p) => p.id).join(); if (k === ownFor) return ownSet; ownFor = k; ownSet = new Set();
  const names = mine.map((p) => K.fold(p.name)); S.resorts.rows.forEach((r, i) => { const at = { lat: r[4], lon: r[5] }; mine.forEach((p, n) => { if (Math.abs(p.lat - r[4]) < 0.06 && (K.foundPlace(fromResort(r)).id === p.id || K.km(p, at) < 5 && K.fold(r[0]) === names[n])) ownSet.add(i); }); }); return ownSet;
}
/** Long press on a resort's name: straight onto the list, with its forecast. */
function addResort(r) {
  const p = K.foundPlace(fromResort(r)); if (S.allPlaces().some((x) => x.id === p.id && !x.temp)) return toast(T(`${p.name} is already on your list`, `${p.name}: już na liście`));
  S.addCustom(p); if (S.temp && S.temp.id === p.id) S.setTemp(null); render(true); update(); toast(T(`${p.name} added to Resorts`, `Dodano do ośrodków: ${p.name}`));
}
const noGps = (e) => toast(e && e.code === 1 ? T("Location is off for Nawis. Allow it in your phone's or browser's settings.", "Lokalizacja jest wyłączona dla Nawis. Włącz ją w ustawieniach telefonu lub przeglądarki.") : T("No position found. Try again under open sky.", "Nie znaleziono pozycji. Spróbuj pod gołym niebem."));
const whereAmI = () => new Promise((ok, no) => (navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => ok(p.coords), no, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 }) : no({ code: 2 })));
const within = (ms, p) => Promise.race([p.catch(() => null), new Promise((ok) => setTimeout(ok, ms, null))]);
/** Exact coordinates, for a rescue call or a friend. Works with no signal. */
const meLine = (m, h) => `${m.lat.toFixed(5)}, ${m.lon.toFixed(5)}${h == null ? "" : ` (${Math.round(h)} m)`}`;
let myHeight = null;
async function meDialog() {
  const m = X.me(); if (!m) return; myHeight = m.alt == null ? null : m.alt;
  const show = (h) => openDlg(`${closeBtn()}<h1>${T("You are here", "Jesteś tutaj")}</h1><p class="coord">${m.lat.toFixed(5)}, ${m.lon.toFixed(5)}</p><p class="sub">${h == null ? "" : `${Math.round(h)} m, `}${T("exact to about", "dokładność ok.")} ${Math.max(1, Math.round(m.acc))} m, ${K.age(m.at).text}</p><button class="btn main" data-a="sendme">${ic("note")}${T("Send or copy", "Wyślij lub skopiuj")}</button>${rescueHTML(K.herePlace(m.lat, m.lon, h || 0))}<p class="small muted">${T("Read the coordinates out if you call for rescue.", "Podaj współrzędne, gdy wzywasz pomoc.")}</p>`, "low");
  // The coordinates come first; the height may need the network, so it is filled in when it arrives.
  show(myHeight); const h = await within(5000, X.heightAt(m.lat, m.lon)); if (h != null && $("#dlg .coord")) { myHeight = h; if (dlg.open) show(h); }
}
async function sendMe() {
  const m = X.me(); if (!m) return; const q = `${m.lat.toFixed(5)}`, w = `${m.lon.toFixed(5)}`, text = `${T("I'm here", "Jestem tutaj")}: ${meLine(m, myHeight)}, ${new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}. https://www.openstreetmap.org/?mlat=${q}&mlon=${w}#map=16/${q}/${w}`;
  try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast(T("Copied.", "Skopiowano.")); } } catch (e) { if (e.name !== "AbortError") toast(T("Sharing didn't work.", "Udostępnianie nie powiodło się.")); }
}
/** Finds the phone once and remembers it. With `forecast`, also makes "My location" a place with its own forecast. */
async function findMe(forecast) {
  if (finding) return; finding = true; render(true);
  try {
    const c = await whereAmI(); S.setHere(c.latitude, c.longitude); P.gps = true; S.savePrefs(); X.showMe(true);
    if (forecast) {
      let h = await within(8000, X.heightAt(c.latitude, c.longitude)); if (h == null) h = c.altitude; if (h == null) { finding = false; render(true); return toast(T("Your height isn't known here without a connection.", "Bez połączenia nie znam wysokości w tym miejscu.")); }
      S.addCustom(K.herePlace(c.latitude, c.longitude, h)); finding = false; render(true); openPlace("here"); update();
    }
  } catch (e) { noGps(e); } finally { finding = false; render(true); }
}
function openPlace(id) {
  if (query || browse) { clearSearch(); setSnap("half"); } if (tab !== "more" && document.activeElement) document.activeElement.blur();
  if (detail) history.replaceState({ d: 1 }, ""); else { scroll = view.scrollTop; listSnap = snap; history.pushState({ d: 1 }, ""); }
  detail = id; tab = "list"; if (snap === "peek") setSnap("half"); render(); view.scrollTop = 0; X.focus(places.find((p) => p.id === id));
}
let drag = null;
sheet.addEventListener("pointerdown", (e) => { if (side.matches || !e.target.closest(".grab,.hd") || e.target.closest("button,input")) return; drag = { y: e.clientY, h: sheet.offsetHeight, m: false }; root.classList.add("dragging"); });
document.addEventListener("pointermove", (e) => { if (!drag) return; const d = drag.y - e.clientY; if (Math.abs(d) > 5) drag.m = true; put(Math.max(80, Math.min(height("full"), drag.h + d))); });
["pointerup", "pointercancel"].forEach((n) => document.addEventListener(n, (e) => {
  if (!drag) return; const h = sheet.offsetHeight, d = h - drag.h, all = ["peek", "half", "full"]; root.classList.remove("dragging");
  // A short flick moves one step; a longer drag lands on the nearest stop.
  let to = all.reduce((a, b) => (Math.abs(height(b) - h) < Math.abs(height(a) - h) ? b : a)); if (to === snap && Math.abs(d) > 40) to = all[Math.max(0, Math.min(2, all.indexOf(snap) + Math.sign(d)))];
  setSnap(drag.m ? to : e.target.closest(".grab") ? (snap === "half" ? "full" : "half") : snap); drag = null;
}));
addEventListener("resize", () => { put(height(snap)); X.resize(); });

// ---------- render ----------
/** Changes only what is different, so a refresh doesn't rebuild a screen that looks the same. */
function patch(to, from) {
  const a = [...to.childNodes], b = [...from.childNodes]; if (a.length !== b.length) return to.replaceChildren(...b);
  b.forEach((n, i) => { const o = a[i]; if (o.isEqualNode(n)) return; if (o.nodeType === 1 && n.nodeType === 1 && o.tagName === n.tagName && o.childNodes.length === n.childNodes.length && o.childNodes.length && o.cloneNode(false).isEqualNode(n.cloneNode(false))) patch(o, n); else o.replaceWith(n); });
}
function render(keep) {
  K.setLang(P.lang); root.lang = P.lang; root.classList.toggle("sun", P.sun); document.body.classList.toggle("outdoor", P.perf === "outdoor");
  root.classList.toggle("glass", !P.sun && P.perf !== "outdoor" && !matchMedia("(prefers-reduced-transparency:reduce)").matches);
  places = S.allPlaces(); cache = {}; places.forEach((p) => { if (p.id === "here") { p.name = T("My location", "Moja lokalizacja"); const by = K.PLACES.find((x) => x.id === p.near); p.region = by ? T(`Near ${by.name}`, `Okolice: ${by.name}`) : `${p.lat.toFixed(2)}, ${p.lon.toFixed(2)}`; } });
  if (S.temp && detail !== S.temp.id) { S.setTemp(null); places = places.filter((p) => !p.temp); }
  const y = view.scrollTop, dp = detail && places.find((p) => p.id === detail);
  const typing = document.activeElement && document.activeElement.id === "q";
  const hs = keep && view.querySelector(".hs"), hx = hs ? hs.scrollLeft : 0, t = document.createElement("template");
  try { t.innerHTML = dp ? detailHTML(dp) : tab === "more" ? moreHTML() : query.trim() || browse ? searchHTML() : tab === "outlook" ? outlookHTML() : listHTML(); }
  catch (e) { console.error(e); t.innerHTML = title("Nawis", "", "") + `<div class="card"><p>${T("The saved data can't be shown. Your places and offline maps stay.", "Nie da się pokazać zapisanych danych. Miejsca i mapy offline zostaną.")}</p><button class="btn main" data-a="reset">${T("Download the forecast again", "Pobierz prognozę ponownie")}</button></div>`; }
  const hd = t.content.querySelector(".hd"), old = $("#head .hd"); hd.remove(); patch(view, t.content); const h2 = view.querySelector(".hs"); if (hx && h2 && h2.scrollLeft !== hx) h2.scrollLeft = hx;
  if (typing && hd.matches(".find")) { const was = old && old.querySelector(":scope>button"), b = hd.querySelector(":scope>button"); if (was && was.dataset.a !== b.dataset.a) was.replaceWith(b); } else if (!old || !old.isEqualNode(hd)) $("#head").replaceChildren(hd); // stays put, so nothing scrolls behind it
  mapUI(); X.setTheme(dark()); X.setSpots(onMap()); if (S.resorts.rows.length) X.setResorts(S.resorts.rows, ownResorts());
  view.scrollTop = keep ? y : 0;
}
async function update(force) {
  if (busy) { again = true; return; } busy = true; render(true); let r;
  try { r = await S.refresh(S.allPlaces(), force); failed = !r.ok; } catch (e) { r = { error: e }; failed = true; } finally { busy = false; }
  if (force) toast(r.error ? (/limit/i.test(r.error.message) ? T("The weather service is busy. Showing the saved forecast.", "Serwis pogodowy jest zajęty. Pokazuję zapisaną prognozę.") : T("No connection. Showing the saved forecast.", "Brak połączenia. Pokazuję zapisaną prognozę.")) : T("Up to date", "Aktualne"));
  render(true); if (again) { again = false; update(); } // something was added meanwhile
}
let again = false;
const dlg = $("#dlg"), openDlg = (h, cls = "") => { dlg.className = cls; dlg.innerHTML = h; if (!dlg.open) dlg.showModal(); }, closeBtn = () => shut('data-a="close"');
// ---------- search ----------
document.addEventListener("input", (e) => { if (e.target.id !== "q") return; query = e.target.value; clearTimeout(typing); if (K.fold(query).length >= 3) typing = setTimeout(geoSearch, 450); render(); });
let typing = 0;
const needResorts = () => S.loadResorts().then((y) => { if (y && (query || browse)) render(true); });
document.addEventListener("focusin", (e) => { if (e.target.id === "q") needResorts(); if (e.target.id === "q" && !side.matches && snap !== "full") { listSnap = snap; setSnap("full"); } });
document.addEventListener("keydown", (e) => { if (e.target.id === "q" && e.key === "Enter") { e.preventDefault(); e.target.blur(); if (query.trim()) geoSearch(); } });
async function geoSearch() {
  clearTimeout(typing); const q = query.trim(); if (q.length < 2 || found && found.q === q && !found.error) return; found = { q }; render(true);
  try {
    const r = await S.getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=20&language=${P.lang}&format=json`, 12000), w = K.fold(q), rank = (x) => (K.fold(x.name) === w ? 0 : 5000) + K.km(mid(), { lat: x.latitude, lon: x.longitude }) - Math.min(3000, (x.population || 0) / 100);
    found = { q, a: (r.results || []).filter((x) => K.geoKind(x.feature_code)).sort((a, b) => rank(a) - rank(b)).slice(0, 10) };
  } catch { if (query.trim() === q) found = { q, error: true }; }
  if (query.trim() === q) render(true);
}
/** Opens a found place at once, with its own height and forecast. It joins your list only if you tap Add. */
async function preview(x) {
  const back = { query, found, browse }, p = K.foundPlace(x), have = S.allPlaces().find((y) => y.id === p.id); if (have && !have.temp) return openPlace(have.id);
  if (!Number.isFinite(p.elev)) { const h = await within(6000, X.heightAt(p.lat, p.lon)); if (h == null) return toast(T("The height of this place isn't known right now. Try again with a better connection.", "Nie znam teraz wysokości tego miejsca. Spróbuj przy lepszym zasięgu.")); p.elev = Math.round(h); }
  S.setTemp(p); openPlace(p.id); resume = back; update();
}
const area = (x) => [x.admin3 && K.fold(x.admin3) !== K.fold(x.name) ? x.admin3.replace(/^Gmina /, "") : x.admin1, x.country].filter(Boolean).join(", ");
const fromGeo = (x) => ({ name: x.name, region: area(x), lat: x.latitude, lon: x.longitude, elev: x.elevation > -500 ? Math.max(0, x.elevation) : NaN, kind: "touring", cc: x.country_code });
const fromResort = (r) => ({ name: r[0], region: [r[2], r[3] && K.country(r[3])].filter(Boolean).join(", "), lat: r[4], lon: r[5], elev: r[7], base: r[6], top: r[7], kind: "resort", cc: r[3] });
const clearSearch = () => { query = ""; found = null; browse = false; resume = null; clearTimeout(typing); const q = $("#q"); if (q) { q.value = ""; q.blur(); } };
function reportDialog(p) {
  let s = null, q = 1; const o = (n, l) => `<div class="opts">${l.map(([v, t]) => `<button type="button" data-${n}="${v}">${t}</button>`).join("")}</div>`;
  openDlg(`<h1>${esc(p.name)}</h1><p><b>${T("How is the snow?", "Jaki jest śnieg?")}</b></p>${o("s", Object.entries(SURF).map(([k, v]) => [k, K.pick(v)]))}${o("q", RATE.map((v, i) => [i, K.pick(v)]))}<label>${T("Note (optional)", "Notatka (opcjonalnie)")}<input id="rn" maxlength="140"></label><label>${T("Your first name", "Twoje imię")}<input id="rw" maxlength="24" value="${esc(P.name || "")}"></label><button class="btn main" id="rs" disabled>${T("Share", "Udostępnij")}</button><p class="small muted">${T("You choose who gets it. Nothing is posted publicly.", "Ty wybierasz odbiorców. Nic nie jest publikowane.")}</p>${closeBtn()}`);
  const mark = () => { dlg.querySelectorAll("[data-s]").forEach((b) => b.classList.toggle("on", b.dataset.s === s)); dlg.querySelectorAll("[data-q]").forEach((b) => b.classList.toggle("on", +b.dataset.q === q)); $("#rs").disabled = !s; }; mark();
  dlg.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => { s = b.dataset.s; mark(); })); dlg.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => { q = +b.dataset.q; mark(); }));
  $("#rs").onclick = async () => {
    const r = { p: p.id, s, q, t: Date.now(), n: $("#rn").value.trim(), w: $("#rw").value.trim() }; P.name = r.w; S.savePrefs();
    const text = `${p.name}: ${K.pick(SURF[s])}, ${K.pick(RATE[q]).toLowerCase()}${r.n ? `. ${r.n}` : ""}${r.w ? ` (${r.w})` : ""}`, url = location.href.split("#")[0] + "#r=" + enc(r);
    try { if (navigator.share) await navigator.share({ title: "Nawis", text, url }); else { await navigator.clipboard.writeText(text + " " + url); toast(T("Copied. Paste it into a chat.", "Skopiowano. Wklej do czatu.")); } S.addReport(r); dlg.close(); render(true); } catch (e) { if (e.name !== "AbortError") toast(T("Sharing didn't work.", "Udostępnianie nie powiodło się.")); }
  };
}
function takeReport(str) { const m = String(str).match(/#r=([\w-]+)/), r = m && dec(m[1]); if (!r) return false; S.addReport(r); tab = "list"; detail = r.p; history.pushState({ d: 1 }, ""); if (S.hiddenPlaces().some((p) => p.id === r.p)) S.unhide(r.p); return true; }

document.addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset, find = (id) => places.find((p) => p.id === id);
  if (d.t) { const was = tab; tab = d.t; detail = null; clearSearch(); if (tab === "more") { listSnap = snap; setSnap("full"); } else if (was === "more") setSnap(listSnap); else if (snap === "peek") setSnap("half"); X.focus(null); render(); }
  else if (d.d) openPlace(d.d);
  else if (d.set) { const [k, v] = d.set.split(":"); P[k] = v; if (k === "kind") { tab = "list"; if (query || browse) { clearSearch(); setSnap("half"); } } S.savePrefs(); if (k === "perf") { X.closeMap(); if (mapWanted) startMap(true); } if (k === "sort") { dlg.close(); if (v === "near" && !S.here) findMe(); } render(k !== "kind" && k !== "sort"); }
  else if (d.lv) { const [id, n] = d.lv.split(":"); S.setLevel(K.service(find(id)).key, +n, K.ymd(Date.now())); render(true); }
  else if (d.st) { const [id, v] = d.st.split(":"); S.setStatus(id, v); render(true); }
  else if (d.hide) { if (b.dataset.sure) { S.hidePlace(d.hide); history.back(); } else { b.dataset.sure = 1; b.textContent = T("Tap again to remove", "Stuknij ponownie, aby usunąć"); } }
  else if (d.un) { S.unhide(d.un); render(true); update(); }
  else if (d.rep) reportDialog(find(d.rep));
  else if (d.map) { setSnap("half"); await startMap(true); X.focus(find(d.map)); view.scrollTop = 0; }
  else if (d.pack) {
    if (packing) return; const p = find(d.pack); if (navigator.onLine === false) return toast(T("Connect to save this area.", "Połącz się, aby zapisać ten obszar."));
    packing = { id: p.id, v: 0 }; const draw = () => { const x = $("#pack"); if (x && detail === p.id) x.innerHTML = packRow(p); }; draw(); if (b.matches(".act")) $("#pack").scrollIntoView({ block: "center", behavior: "smooth" });
    let r; try { r = await S.savePack(p, (v) => { packing.v = v; const g = $("#pack progress"); if (g) g.value = v; }); } catch { r = { failed: 1 }; } packing = null; render(true);
    toast(r.ok ? T("Saved. This area now works without signal.", "Zapisane. Ten obszar działa bez zasięgu.") : r.full ? T("No space left on this phone. Delete something and try again.", "Brak miejsca w telefonie. Usuń coś i spróbuj ponownie.") : T("Some of the map didn't download. Try again.", "Część mapy się nie pobrała. Spróbuj ponownie."));
  }
  else if (d.unpack) { await S.removePack(d.unpack); render(true); }
  else if (d.l) { X.setLayer(d.l, !X.layers[d.l]); b.classList.toggle("on", X.layers[d.l]); b.setAttribute("aria-checked", X.layers[d.l]); mapUI(); }
  else if (d.p || d.b) { if (d.p) X.setPeriod(d.p); else X.setBase(d.b); b.parentNode.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); mapUI(); }
  else if (d.a === "layers") layersDialog();
  else if (d.a === "north") X.north();
  else if (d.a === "locate") { P.gps = true; S.savePrefs(); X.locate(); }
  else if (d.a === "sendme") sendMe();
  else if (d.a === "here") findMe(true);
  else if (d.a === "reset") { await S.resetData(); location.reload(); }
  else if (d.a === "forget") { const gone = S.forgetHere(); P.gps = false; S.savePrefs(); X.hideMe(); if (P.sort === "near") { P.sort = "5d"; S.savePrefs(); } await gone; render(true); toast(T("Your position is deleted from this phone.", "Pozycja usunięta z tego telefonu.")); }
  else if (d.a === "openmap") { setSnap("half"); startMap(true); }
  else if (d.a === "sort") openDlg(`<h1>${T("Sort places", "Sortuj miejsca")}</h1><div class="opts col">${SORT().map(([v, l]) => `<button data-set="sort:${v}" class="${P.sort === v ? "on" : ""}">${l}</button>`).join("")}</div>${closeBtn()}`, "low");
  else if (d.a === "sun") { P.sun = !P.sun; S.savePrefs(); render(true); }
  else if (d.a === "refresh") update(true);
  else if (d.a === "back") history.back();
  else if (d.a === "3d") X.toggle3d();
  else if (d.a === "add") { tab = "list"; browse = true; setSnap("full"); render(); needResorts(); $("#q").focus(); }
  else if (d.a === "geo") geoSearch();
  else if (d.a === "cancel") { clearSearch(); setSnap(side.matches ? snap : "half"); render(); }
  else if (d.i) preview(fromGeo(found.a[+d.i]));
  else if (d.r) preview(fromResort(shown[+d.r]));
  else if (d.keep) { const p = find(d.keep); S.addCustom(p); S.setTemp(null); resume = null; P.kind = p.kind; S.savePrefs(); render(true); toast(p.kind === "resort" ? T("Added to Resorts", "Dodano do ośrodków") : T("Added to Touring", "Dodano do skiturów")); }
  else if (d.kind) { const [id, k] = d.kind.split(":"); S.addCustom({ ...find(id), kind: k }); P.kind = k; S.savePrefs(); render(true); }
  else if (d.a === "close") dlg.close();
  else if (d.a === "paste") { openDlg(`<form id="fp"><label>${T("Paste the message or link", "Wklej wiadomość lub link")}<textarea id="pt" rows="4" required></textarea></label><button class="btn main">${T("Add", "Dodaj")}</button></form>${closeBtn()}`); $("#fp").onsubmit = (ev) => { ev.preventDefault(); if (takeReport($("#pt").value)) { dlg.close(); render(true); } else toast(T("No valid report found. They last 3 days.", "Nie znaleziono ważnej relacji. Są ważne 3 dni.")); }; }
});
addEventListener("popstate", () => { if (!detail) return; detail = null; X.focus(null); const r = resume; resume = null; setSnap(listSnap);
  if (r) { query = r.query; found = r.found; browse = r.browse; const q = $("#q"); if (q) q.value = query; } // back to what you were searching
  render(); view.scrollTop = scroll; });
document.addEventListener("change", (e) => { if (e.target.id !== "el") return; const p = places.find((x) => x.id === e.target.dataset.id), v = Math.round(+e.target.value); if (!p || !(v >= 0 && v <= 8800) || !e.target.value) return render(true); S.addCustom({ ...p, elev: v }); render(true); update(); });
matchMedia("(prefers-color-scheme:dark)").addEventListener("change", () => X.setTheme(dark()));
dlg.addEventListener("click", (e) => { if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) dlg.close(); } });
addEventListener("online", () => { failed = false; update(); }); addEventListener("offline", () => render(true));
let last = Date.now();
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - last > 10 * 60000) { last = Date.now(); if (dlg.open) return; render(true); update(); } });
// New version: the service worker fetches it in the background. Switch over at once if nobody is in the middle of something, otherwise offer it.
if ("serviceWorker" in navigator) {
  const had = !!navigator.serviceWorker.controller, born = Date.now(); let ready = false, used = false, checked = Date.now();
  const busyNow = () => packing || dlg.open || detail || query || browse || X.following(), swap = () => location.reload();
  ["pointerdown", "keydown"].forEach((n) => document.addEventListener(n, () => (used = true), { once: true }));
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!had || ready) return; ready = true; if (!busyNow() && (!used || document.hidden) && Date.now() - born < 60000) return swap();
    const b = $("#fresh"); b.innerHTML = `${ic("refresh")}${T("New version, tap to update", "Nowa wersja, stuknij, aby odświeżyć")}`; b.hidden = false;
  });
  $("#fresh").addEventListener("click", swap);
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((r) => document.addEventListener("visibilitychange", () => {
    if (document.hidden) { if (ready && !packing && !X.following()) swap(); } else if (Date.now() - checked > 30 * 60000) { checked = Date.now(); r.update().catch(() => {}); }
  })).catch(() => {});
}
// "Now" moves on, and a level you tapped in must be gone after midnight even if the app stays open.
setInterval(() => { if (!document.hidden && !dlg.open && !drag && !busy && !packing && document.activeElement?.id !== "q") render(true); }, 5 * 60000);
S.checkReports(cleanReport);
const fromLink = () => { const h = location.hash; if (!h.startsWith("#r=")) return false; history.replaceState(null, "", location.pathname + location.search); return takeReport(h); }; // the link is taken out first, so Back can't open it again
addEventListener("hashchange", () => { if (fromLink()) { if (dlg.open) dlg.close(); render(); } });
fromLink();
const known = await S.loadSaved(); snap = listSnap = thrifty() ? "full" : "half"; setSnap0();
// The list comes first, always. With a saved forecast the map starts right after it is on screen, otherwise after the first download.
const news = update(), shown1 = new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0)));
await Promise.race([known ? shown1 : news, new Promise((ok) => setTimeout(ok, 1500))]); if (snap !== "full" || side.matches) startMap();
await news;
const later = window.requestIdleCallback || ((f) => setTimeout(f, 2500)); later(() => { if (navigator.onLine !== false && !(navigator.connection && navigator.connection.saveData)) S.renewPacks(S.allPlaces()).then((n) => { if (n) render(true); if (!thrifty()) return S.warm(S.allPlaces()); }).catch(() => {}); });
