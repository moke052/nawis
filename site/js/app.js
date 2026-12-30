// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
import * as K from "./core.js";
import * as S from "./store.js";
import * as X from "./map.js";
const { T, cm, deg } = K, $ = (q, r = document) => r.querySelector(q), P = S.prefs;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let tab = "list", detail = null, scroll = 0, places = [], cache = {}, busy = false, failed = false, packing = null, mapFocus = null;

// ---------- data for one place ----------
function info(p) {
  if (cache[p.id]) return cache[p.id];
  const s = S.spotOf(p.id), f = s && s.e === Math.round(p.elev) ? K.readForecast(s, s.at) : null, danger = K.dangerFor(p, S.shared.eaws);
  return (cache[p.id] = { p, f, danger, expired: !!s && !f, ready: f && K.readyToSki(p, f), tour: f && K.freetouring(p, f, danger) });
}
const oldest = () => { const a = places.map((p) => S.spotOf(p.id)).filter(Boolean).map((s) => s.at); return a.length ? Math.min(...a) : null; };
const offline = () => navigator.onLine === false || failed;
const ageHTML = (at) => { if (!at) return `<span class="age bad">${busy ? T("Loading…", "Wczytuję…") : T("No forecast yet", "Brak prognozy")}</span>`; const a = K.age(at); return `<span class="age ${a.level}">${offline() ? "📵 " : ""}${T("Forecast from", "Prognoza:")} ${a.text}${busy ? " · " + T("updating…", "aktualizuję…") : ""}</span>`; };
const toast = (t) => { const e = $("#toast"); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (e.hidden = true), 4000); };

// ---------- credits (required next to the data) ----------
const METEO = () => `<p class="small muted cr"><a href="https://open-meteo.com/" target="_blank" rel="noopener">Weather data by Open-Meteo.com</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>), ${T("modified: rain and snow recalculated for height", "zmodyfikowane: deszcz i śnieg przeliczone dla wysokości")}</p>`;
const IMGW = `<p class="small muted">Źródłem pochodzenia danych jest Instytut Meteorologii i Gospodarki Wodnej – Państwowy Instytut Badawczy. Dane Instytutu Meteorologii i Gospodarki Wodnej – Państwowego Instytutu Badawczego zostały przetworzone.</p>`;
// ---------- pieces ----------
const bars = (days) => { const max = Math.max(10, ...days.map((d) => d.snow)); return `<div class="bars">${days.map((d) => `<div class="${K.dayKind(d)}"><b>${d.snow >= 1 ? Math.round(d.snow) : ""}</b><i style="height:${d.snow >= 1 ? Math.max(6, d.snow / max * 38) : 3}px"></i>${K.dayName(d).slice(0, 2)}<br>${K.dayNum(d)}</div>`).join("")}</div>`; };
function glance({ p, f, danger }) {
  const g = Math.max(...f.hours.slice(0, 12).map((h) => h.gust));
  const dg = danger ? `<div class="dg${danger.today ? "" : " past"}" style="--dc:${danger.color};--df:${danger.fg}"><b>${danger.today ? "⚠ " + danger.n : "?"}</b><span>${danger.today ? T("avalanche", "lawiny") : T("old bulletin", "stary biuletyn")}</span></div>` : `<div class="chk"><b>⚠</b><span>${T("check the bulletin", "sprawdź komunikat")}</span></div>`;
  return `<div class="gl"><div><b>${cm(f.next24)}</b><span>${T("snow 24 h", "śnieg 24 h")}</span></div><div><b>${g}</b><span>${T("gusts km/h", "porywy km/h")}</span></div><div><b>${f.now.freeze == null ? "—" : f.now.freeze}</b><span>${T("0° level, m", "izoterma 0°, m")}</span></div>${dg}</div>`;
}
function agreeHTML(id) {
  const a = K.agreement(S.modelsOf(id)); if (!a) return "";
  const t = { good: T("Models agree", "Modele zgodne"), fair: T("Models differ a bit", "Modele trochę się różnią"), poor: T("Models disagree: low confidence", "Modele niezgodne: mała pewność") }[a.level];
  return `<p><span class="chip ${a.level}">${t}</span> <span class="small muted">${T(`${a.n} models: ${cm(a.lo)} to ${cm(a.hi)} in 5 days`, `${a.n} modele: od ${cm(a.lo)} do ${cm(a.hi)} w 5 dni`)}</span></p>`;
}
function dangerHTML(p, d) {
  const [name, url] = K.bulletinLink(p), link = `<a href="${url}" target="_blank" rel="noopener">${esc(name)}</a>`;
  if (!d) return `<p>${(p.eaws || []).some(K.licensed) ? T("Today's bulletin isn't loaded, so no level is shown.", "Dzisiejszy biuletyn nie jest wczytany, więc nie pokazuję stopnia.") : T("Nawis doesn't show a level here. Read the official bulletin before you go.", "Nawis nie pokazuje tu stopnia. Przeczytaj oficjalny komunikat przed wyjściem.")}</p><a class="btn main" href="${url}" target="_blank" rel="noopener">${esc(name)} ↗</a>`;
  const hl = d.hi && d.lo && d.hi !== d.lo ? `<br><span class="small">${T(`Higher up: ${d.hi} · lower down: ${d.lo}`, `Wyżej: ${d.hi} · niżej: ${d.lo}`)}</span>` : "";
  if (!d.today) return `<div class="note"><b>${T("Old bulletin", "Stary biuletyn")}</b><br>${T(`Level ${d.n} was for ${d.date}. Today's isn't loaded and may be higher.`, `Stopień ${d.n} dotyczył dnia ${d.date}. Dzisiejszy nie jest wczytany i może być wyższy.`)}</div><p>${link}</p>`;
  return `<div class="dgr" style="--dc:${d.color};--df:${d.fg}"><i>${d.n}</i><div><b>${d.name}</b><br><span class="small muted">${T("Valid today", "Ważny dziś")}, ${d.date}</span>${hl}</div></div><p class="small">${T("Slopes, heights and problems", "Wystawy, wysokości i problemy")}: ${link}</p><p class="small muted">${T("Source: Avalanche Warning Service of the Province of Tyrol, avalanche.report", "Źródło: Avalanche Warning Service of the Province of Tyrol, avalanche.report")} (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>)</p>`;
}
function imgwHTML(p) {
  const s = S.shared.synop, near = K.STATIONS.map((x) => ({ x, d: K.km(p, x) })).filter((a) => a.d <= 45).sort((a, b) => a.d - b.d)[0];
  if (!near) return "";
  const r = s && s.rows.find((x) => K.norm(x.n) === K.norm(near.x.name)), num = (v) => (v == null || v === "" ? null : parseFloat(String(v).replace(",", ".")));
  const seen = r && Date.parse(`${r.d}T${String(r.h).padStart(2, "0")}:00:00Z`), fresh = seen && Date.now() - seen < 12 * 3600000;
  const w = ((S.shared.warn && S.shared.warn.rows) || []).filter((x) => x.c.some((c) => (p.teryt || []).includes(c)) && !(Date.parse(String(x.b || "").replace(" ", "T")) < Date.now()));
  return `<h2>IMGW</h2>${w.map((x) => `<div class="note"><b>⚠ ${esc(x.n)}${x.l ? ` · ${T("level", "stopień")} ${esc(x.l)}` : ""}</b><br><span class="small">${esc(String(x.a || "").slice(0, 16))} → ${esc(String(x.b || "").slice(0, 16))}</span>${x.t ? `<p class="small">${esc(x.t)}</p>` : ""}</div>`).join("")}
  <div class="card">${fresh ? `<div class="stats"><div><span>${T("Temp.", "Temp.")}</span><b>${deg(num(r.T))}C</b></div><div><span>${T("Wind", "Wiatr")}</span><b>${num(r.w) == null ? "—" : Math.round(num(r.w) * 3.6)} km/h</b></div><div><span>${T("Precip.", "Opad")}</span><b>${num(r.p) ?? "—"} mm</b></div></div><p class="small muted">${T("Measured at", "Pomiar")}: ${esc(near.x.name)} (${near.x.elev} m, ${Math.round(near.d)} km), ${new Date(seen).toLocaleTimeString(K.lang(), { hour: "2-digit", minute: "2-digit" })}</p>` : `<p class="muted">${T("No recent station reading.", "Brak świeżego pomiaru ze stacji.")}</p>`}${IMGW}</div>`;
}
function hourlyHTML(f) {
  const lab = `<div class="hl"><span>&nbsp;</span><span>&nbsp;</span><span>${T("Snow cm", "Śnieg cm")}</span><span>Temp.</span><span>${T("Gusts", "Porywy")}</span><span>${T("Snow from", "Śnieg od")}</span></div>`;
  return `<div class="card"><div class="hourly">${lab}${f.hours.map((h, i) => `<div class="${h.hr === 0 ? "nd" : ""}"><span class="muted">${i === 0 ? T("now", "teraz") : h.hr === 0 ? K.dayName(h) + " 0" : h.hr}</span><span>${K.weather(h.code)[0]}</span><span class="sn">${h.snow >= 0.1 ? h.snow.toFixed(1) : "–"}</span><span>${deg(h.temp)}</span><span class="${h.gust >= 60 ? "w" : ""}">${h.gust}</span><span class="muted">${h.snowLevel == null ? "–" : h.snowLevel}</span></div>`).join("")}</div></div>`;
}
function packHTML(p, f) {
  const k = K.snowpack(S.histOf(p.id), f.depth); if (!k) return "";
  return `<h2>${T("Snow layers (estimate)", "Warstwy śniegu (szacunek)")}</h2><div class="card">${k.warnings.map((w) => `<div class="note small">${w}</div>`).join("")}${k.layers.length ? `<div class="pack">${k.layers.map((l) => `<div class="layer ${l.type}${l.crust ? " crust" : ""}${l.weak ? " weak" : ""}"><b>${l.label} · ${Math.max(1, Math.round(l.cm))} cm</b><br>${l.dates}${l.crust ? ` · ${l.crust}` : ""}</div>`).join("")}</div>` : `<p>${T("No snowpack at this height.", "Brak pokrywy na tej wysokości.")}</p>`}<p class="small muted">${T("Calculated from 60 days of model weather, not a measured profile.", "Wyliczone z 60 dni danych modelowych, to nie jest zmierzony profil.")}</p></div>`;
}
// ---------- friend reports ----------
const SURF = { powder: ["Powder", "Puch"], packed: ["Wind-packed", "Zbity przez wiatr"], crust: ["Crust", "Szreń"], wet: ["Wet", "Mokry"], ice: ["Icy", "Lód"], groomed: ["Groomed", "Wyratrakowane"], thin: ["Thin, rocks", "Cienko, kamienie"] };
const RATE = [["Not worth it", "Nie warto"], ["OK", "W porządku"], ["Great", "Super"]];
const cleanReport = (r) => { if (!r || !K.PLACES.some((p) => p.id === r.p) || !SURF[r.s] || !RATE[r.q] || !(r.t <= Date.now() + 600000 && r.t > Date.now() - 3 * 86400000)) return null; return { p: r.p, s: r.s, q: r.q, t: +r.t, n: String(r.n || "").slice(0, 140), w: String(r.w || "").slice(0, 24) }; };
const enc = (r) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(r)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const dec = (s) => { try { return cleanReport(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))))); } catch { return null; } };
const reportsFor = (id) => S.reports.filter((r) => r.p === id && Date.now() - r.t < 3 * 86400000).sort((a, b) => b.t - a.t);
const reportHTML = (r) => `<div class="row"><div><b>${K.pick(SURF[r.s])} · ${K.pick(RATE[r.q])}</b><br>${r.n ? esc(r.n) + "<br>" : ""}<span class="small muted">${esc(r.w || T("Friend", "Znajomy"))}, ${K.age(r.t).text}</span></div></div>`;

// ---------- screens ----------
const head = (title, extra = "") => `<div class="top"><div><h1>${title}</h1>${ageHTML(oldest())}</div><div class="btns">${extra}<button class="ib${P.sun ? " on" : ""}" data-a="sun" aria-label="${T("Sun mode", "Tryb słoneczny")}">☀︎</button><button class="ib" data-a="refresh" aria-label="${T("Refresh", "Odśwież")}">↻</button></div></div>`;
function listHTML() {
  const mineKind = places.filter((p) => p.kind === P.kind).map(info), ok = mineKind.filter((i) => i.f);
  const best = ok.slice().sort((a, b) => b.f.next72 - a.f.next72)[0], deep = ok.slice().sort((a, b) => (b.f.depth || 0) - (a.f.depth || 0))[0];
  const hero = !best ? "" : best.f.next72 >= 5 ? `<button class="hero" data-d="${best.p.id}"><small>${T("Most new snow, next 72 h", "Najwięcej śniegu, 72 h")}</small><b>${esc(best.p.name)}</b><div class="big">${cm(best.f.next72)}</div></button>`
    : `<button class="hero" data-d="${deep.p.id}"><small>${T("No big snowfall in the next 72 h", "Bez dużych opadów przez 72 h")}</small><b>${esc(deep.p.name)}</b><div class="big">${cm(deep.f.depth)}<span>${T("deepest base", "najgrubszy podkład")}</span></div></button>`;
  const order = P.sort === "mine" ? mineKind : mineKind.slice().sort((a, b) => (b.f ? (P.sort === "610" ? b.f.next6_10 : b.f.next5) : -1) - (a.f ? (P.sort === "610" ? a.f.next6_10 : a.f.next5) : -1));
  const seg = (k, o) => `<div class="seg">${o.map(([v, l]) => `<button data-set="${k}:${v}" class="${P[k] === v ? "on" : ""}">${l}</button>`).join("")}</div>`;
  return head("Nawis") + seg("kind", [["resort", T("⛷ Resorts", "⛷ Ośrodki")], ["touring", T("🥾 Touring", "🥾 Skitury")]]) + hero + seg("sort", [["5d", T("5 days", "5 dni")], ["610", T("Days 6–10", "Dni 6–10")], ["mine", T("My order", "Moja kolejność")]])
    + order.map((i) => (i.f ? `<button class="card" data-d="${i.p.id}"><div class="r"><div><div class="nm">${esc(i.p.name)}</div><div class="small muted">${esc(K.pick(i.p.region))} · ${Math.round(i.p.elev)} m</div></div><div class="tot"><b class="${i.f.next5 >= 1 ? "hot" : ""}">${cm(i.f.next5)}</b><span>${T("5 days", "5 dni")}</span></div></div>${glance(i)}${bars(i.f.days)}<div class="chips" style="margin-top:10px"><span class="chip ${i.ready.level}">${i.ready.short}</span><span class="chip ${i.tour.level}">${T("Off-piste snow", "Śnieg poza trasą")}: ${i.tour.label}</span>${reportsFor(i.p.id).length ? `<span class="chip snow">💬 ${reportsFor(i.p.id).length}</span>` : ""}</div></button>`
      : `<div class="card"><div class="nm">${esc(i.p.name)}</div><p class="muted">${busy ? T("Loading…", "Wczytuję…") : i.expired ? T("The saved forecast has run out. Connect to update.", "Zapisana prognoza wygasła. Połącz się, aby odświeżyć.") : T("No forecast saved. Connect and tap ↻.", "Brak zapisanej prognozy. Połącz się i stuknij ↻.")}</p></div>`)).join("")
    + METEO() + (order.length ? "" : `<div class="card">${T("Nothing here yet. Add places under More.", "Nic tu jeszcze nie ma. Dodaj miejsca w zakładce Więcej.")}</div>`);
}
const packRow = (p) => { const k = S.packs[p.id]; if (packing && packing.id === p.id) return `<p>${T("Saving terrain…", "Zapisuję teren…")}</p><progress max="1" value="${packing.v}"></progress>`; return k ? `<p>✓ ${T("Saved", "Zapisane")} ${K.age(k.at).text} (${T((k.bytes / 1e6).toFixed(1), (k.bytes / 1e6).toFixed(1).replace(".", ","))} MB)${k.lines ? "" : `. ${T("Trails weren't available.", "Szlaki były niedostępne.")}`}${k.snow ? "" : ` ${T("Snow layer wasn't available.", "Warstwa śniegu była niedostępna.")}`}</p><div class="two"><button class="btn" data-pack="${p.id}">${T("Update", "Aktualizuj")}</button><button class="btn red" data-unpack="${p.id}">${T("Delete", "Usuń")}</button></div>` : `<p class="small muted">${T("Saves the map, slopes and forecast within 12 km. Do it on Wi-Fi before you leave.", "Zapisuje mapę, nachylenia i prognozę w promieniu 12 km. Zrób to na Wi-Fi przed wyjazdem.")}</p><button class="btn main" data-pack="${p.id}">⬇ ${T("Save for offline", "Zapisz offline")}</button>`; };
function detailHTML(p) {
  const i = info(p), f = i.f; let h = `<button class="back" data-a="back">‹ ${T("Back", "Wstecz")}</button><div class="top"><div><h1>${esc(p.name)}</h1><div class="muted small" style="margin-top:4px">${esc(K.pick(p.region))} · ${T("forecast for", "prognoza dla")} ${Math.round(p.elev)}&nbsp;m</div>${ageHTML((S.spotOf(p.id) || {}).at)}</div><button class="ib${P.sun ? " on" : ""}" data-a="sun" aria-label="${T("Sun mode", "Tryb słoneczny")}">☀︎</button></div>`;
  if (!f) return h + `<div class="card">${T("No valid forecast. Connect to update.", "Brak ważnej prognozy. Połącz się, aby odświeżyć.")}</div><h2>${T("Avalanche danger", "Zagrożenie lawinowe")}</h2><div class="card">${dangerHTML(p, i.danger)}</div>`;
  const [ic, ds] = K.weather(f.now.code), al = f.days.slice(0, 5).flatMap((d, n) => K.dayAlerts(d).map(([k, t]) => `<span class="chip ${k}">${n ? K.dayName(d) : T("today", "dziś")}: ${t}</span>`)).slice(0, 6);
  const rep = K.PLACES.some((x) => x.id === p.id), rs = reportsFor(p.id);
  return h + glance(i) + `<div class="card"><b>${ic} ${deg(f.now.temp)}C</b>, ${ds.toLowerCase()}, ${T("wind", "wiatr")} ${f.now.wind} km/h <span class="muted small">(${T("forecast for this hour", "prognoza na tę godzinę")})</span></div>${al.length ? `<div class="chips">${al.join("")}</div>` : ""}
  <h2>${T("Avalanche danger", "Zagrożenie lawinowe")}</h2><div class="card">${dangerHTML(p, i.danger)}</div>
  <h2>${T("Snow", "Śnieg")}</h2><div class="card"><div class="stats">${[[T("Next 24 h", "24 h"), f.next24], [T("Next 72 h", "72 h"), f.next72], [T("Next 5 days", "5 dni"), f.next5], [T("Days 6–10", "Dni 6–10"), f.next6_10], [T("Last 72 h", "Ostatnie 72 h"), f.past72], [T("Depth", "Pokrywa"), f.depth]].map(([l, v]) => `<div><span>${l}</span><b>${cm(v)}</b></div>`).join("")}</div>${bars(f.days)}${agreeHTML(p.id)}</div>
  <h2>${T("Conditions", "Warunki")}</h2><div class="card ${i.ready.level}"><div class="st">${i.ready.short}</div><p>${i.ready.detail}</p></div><div class="card ${i.tour.level}"><div class="st">${T("Off-piste snow", "Śnieg poza trasą")}: ${i.tour.label}</div><p>${i.tour.detail}</p><p class="small muted">${T("Describes the snow, not how safe it is.", "Opisuje śnieg, a nie bezpieczeństwo.")}${p.note ? " " + esc(K.pick(p.note)) : ""}</p></div>
  ${rep ? `<h2>${T("Friends' reports", "Relacje znajomych")}</h2><div class="card">${rs.map(reportHTML).join("") || `<p class="muted">${T("None in the last 3 days.", "Brak z ostatnich 3 dni.")}</p>`}<div class="two" style="margin-top:8px"><button class="btn main" data-rep="${p.id}">${T("Send yours", "Wyślij swoją")}</button><button class="btn" data-a="paste">${T("Add from link", "Dodaj z linku")}</button></div></div>` : ""}
  <h2>${T("Offline map", "Mapa offline")}</h2><div class="card" id="pack">${packRow(p)}</div><button class="btn" data-map="${p.id}">🗺 ${T("Show on map", "Pokaż na mapie")}</button>
  <h2>${T("Next 48 hours", "Najbliższe 48 godzin")}</h2>${hourlyHTML(f)}
  <h2>${T("Day by day", "Dzień po dniu")}</h2><div class="card">${f.days.map((d) => `<div class="day"><div class="wn"><b>${K.dayName(d)}</b><br><span class="small muted">${K.shortDate(d)}</span></div><div class="ic">${K.weather(d.code)[0]}</div><div class="in"><b class="${d.snow >= 1 ? "hot" : ""}">${cm(d.snow)}</b>${d.rain >= 1 ? ` · ${T("rain", "deszcz")} ${Math.round(d.rain)} mm` : ""}<br><span class="small muted">${T("gusts", "porywy")} ${d.gust} km/h${d.freeze != null ? ` · 0° ${T("at", "na")} ${Math.round(d.freeze / 50) * 50} m` : ""}</span></div><div class="tp"><b>${deg(d.tMax)}</b><br><span class="small muted">${deg(d.tMin)}</span></div></div>`).join("")}</div>
  ${imgwHTML(p)}${packHTML(p, f)}
  ${K.isTouring(p) ? "" : `<h2>${T("Lifts", "Wyciągi")}</h2><div class="card"><p>${K.openText(p)}</p><div class="opts">${[["auto", T("Automatic", "Automatycznie")], ["open", T("Open", "Otwarte")], ["closed", T("Closed", "Zamknięte")]].map(([v, l]) => `<button data-st="${p.id}:${v}" class="${(p.status || "auto") === v ? "on" : ""}">${l}</button>`).join("")}</div></div>`}
  ${METEO()}<button class="btn red" data-hide="${p.id}">${T("Remove this place", "Usuń to miejsce")}</button>`;
}
function outlookHTML() {
  const groups = {}; places.map(info).filter((i) => i.f).forEach((i) => (groups[i.p.group || "custom"] ||= []).push(i));
  return head(T("Outlook", "Przegląd")) + Object.keys(K.GROUPS).filter((g) => groups[g]).map((g) => {
    const a = groups[g].sort((x, y) => y.f.next5 - x.f.next5), top = a[0], hi = top.f.next5, days = top.f.days, big = days.slice(0, 5).reduce((m, d) => (d.snow > m.snow ? d : m)), gust = days.slice(0, 5).reduce((m, d) => (d.gust > m.gust ? d : m)), dg = a.map((i) => i.danger).filter((d) => d && d.today).sort((x, y) => y.n - x.n)[0], ag = K.agreement(S.modelsOf(top.p.id));
    const t = [hi >= 1 ? T(`Up to ${cm(hi)} in 5 days at ${top.p.name}, most on ${K.dayName(big, true)} (${cm(big.snow)}).`, `Do ${cm(hi)} w 5 dni: ${top.p.name}, najwięcej: ${K.dayName(big, true)} (${cm(big.snow)}).`) : T("No meaningful snow in the next 5 days.", "Bez istotnych opadów śniegu przez 5 dni.")];
    if (gust.gust >= 60) t.push(T(`Gusts near ${gust.gust} km/h on ${K.dayName(gust, true)}.`, `Porywy ok. ${gust.gust} km/h: ${K.dayName(gust, true)}.`));
    if (hi >= 1 && ag && ag.level === "poor") t.push(T("Models disagree, so check again later.", "Modele są niezgodne, sprawdź ponownie później."));
    if (dg) t.push(T(`Avalanche danger up to ${dg.n} today.`, `Zagrożenie lawinowe dziś do ${dg.n}.`));
    return `<h2>${K.pick(K.GROUPS[g])}</h2><div class="card">${bars(days)}<p>${esc(t.join(" "))}</p>${a.map((i) => `<button class="row" style="width:100%" data-d="${i.p.id}"><span>${esc(i.p.name)}</span><b class="${i.f.next5 >= 1 ? "hot" : ""}">${cm(i.f.next5)}</b></button>`).join("")}</div>`;
  }).join("") + `<p class="small muted">${T("Written automatically from weather models.", "Tekst tworzony automatycznie z modeli pogodowych.")}</p>` + METEO();
}
function moreHTML() {
  const opt = (k, o) => `<div class="opts">${o.map(([v, l]) => `<button data-set="${k}:${v}" class="${P[k] === v ? "on" : ""}">${l}</button>`).join("")}</div>`, pk = Object.keys(S.packs), hid = S.hiddenPlaces();
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  return `<div class="top"><h1>${T("More", "Więcej")}</h1></div>${standalone ? "" : `<div class="note"><b>${T("Install Nawis", "Zainstaluj Nawis")}</b><br>${T("iPhone: Share → Add to Home Screen. Android: menu → Install app. Install first, then save maps, so your phone keeps them.", "iPhone: Udostępnij → Do ekranu początkowego. Android: menu → Zainstaluj aplikację. Najpierw zainstaluj, potem zapisuj mapy, żeby telefon ich nie usunął.")}</div>`}
  <div class="card"><div class="row"><div><b>${T("Sun mode", "Tryb słoneczny")}</b><br><span class="small muted">${T("Black on white, bigger text and buttons", "Czarne na białym, większy tekst i przyciski")}</span></div><button class="sw${P.sun ? " on" : ""}" data-a="sun" role="switch" aria-checked="${P.sun}" aria-label="${T("Sun mode", "Tryb słoneczny")}"></button></div></div>
  <h2>${T("Language", "Język")}</h2>${opt("lang", [["pl", "Polski"], ["en", "English"]])}
  <h2>${T("Map performance", "Wydajność mapy")}</h2>${opt("perf", [["outdoor", T("Outdoor (saves battery)", "W terenie (oszczędza baterię)")], ["balanced", T("Balanced", "Zrównoważona")], ["max", T("Maximum", "Maksymalna")]])}
  <h2>${T("Places", "Miejsca")}</h2><button class="btn main" data-a="add">＋ ${T("Add a place", "Dodaj miejsce")}</button>${hid.map((p) => `<button class="btn" data-un="${p.id}">↺ ${esc(p.name)}</button>`).join("")}
  <h2>${T("Offline maps", "Mapy offline")}</h2><div class="card">${pk.length ? pk.map((id) => `<div class="row"><span>${esc(S.packs[id].name)}<br><span class="small muted">${K.age(S.packs[id].at).text}, ${(S.packs[id].bytes / 1e6).toFixed(1)} MB</span></span><button class="btn red" data-unpack="${id}">${T("Delete", "Usuń")}</button></div>`).join("") : `<p>${T("None saved. Open a place and tap Save for offline.", "Brak. Otwórz miejsce i stuknij Zapisz offline.")}</p>`}</div>
  <h2>${T("Sources", "Źródła")}</h2><div class="card small">${METEO()}<p>${T("Weather models", "Modele pogodowe")}: DWD, ECMWF, NOAA. ${T("Place search", "Wyszukiwanie miejsc")}: GeoNames</p>${IMGW}<p>${T("Avalanche level for Tyrol only", "Stopień lawinowy tylko dla Tyrolu")}: Avalanche Warning Service of the Province of Tyrol, avalanche.report (CC BY 4.0)</p><p>${T("Trails, pistes, huts", "Szlaki, trasy, schroniska")}: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a> (ODbL)</p><p>${T("Topo map", "Mapa topo")}: © OpenStreetMap, SRTM, OpenTopoMap (CC-BY-SA)</p><p>${T("Terrain", "Teren")}: Mapzen; SRTM/GMTED2010 courtesy of the U.S. Geological Survey; EU-DEM produced using Copernicus data and information funded by the European Union; Digitales Geländemodell (DGM) Österreich</p></div><h2>${T("Privacy", "Prywatność")}</h2><div class="card small"><p>${T("No accounts, no ads, no tracking. Your settings, places and reports stay on this phone. Your location is used only on the map, if you allow it, and isn't sent to us.", "Bez kont, reklam i śledzenia. Ustawienia, miejsca i relacje zostają w tym telefonie. Lokalizacja jest używana tylko na mapie, za Twoją zgodą, i nie jest do nas wysyłana.")}</p><p>${T("Like any website, the services that deliver data can see your IP address: GitHub, Open-Meteo, OpenTopoMap and Amazon (terrain).", "Jak przy każdej stronie, usługi dostarczające dane widzą Twój adres IP: GitHub, Open-Meteo, OpenTopoMap i Amazon (teren).")}</p></div><h2>${T("Safety", "Bezpieczeństwo")}</h2><div class="card small"><p>${T("Unofficial app, not connected with TOPR, GOPR, IMGW or any avalanche service. Nawis is a planning aid. It doesn't replace the avalanche bulletin or your own judgement.", "Aplikacja nieoficjalna, niezwiązana z TOPR, GOPR, IMGW ani służbami lawinowymi. Nawis pomaga w planowaniu. Nie zastępuje biuletynu lawinowego ani własnej oceny.")}</p></div>`;
}

// ---------- map screen ----------
let sheetH = 150;
const LAY = () => [["snow", T("❄ Snow", "❄ Śnieg")], ["slope", T("◢ Slope angle", "◢ Nachylenie")], ["aval", T("⚠ Avalanche", "⚠ Lawiny")], ["lines", T("⛷ Trails", "⛷ Szlaki")]];
function mapUI() {
  const f = places.map(info).find((i) => i.f), per = X.getPeriod(), L = X.layers;
  const pr = [["24h", "24 h"], ["72h", "72 h"], ["7d", T("7 days", "7 dni")]].concat(((f && f.f.days) || []).slice(0, 7).map((d, i) => ["d" + i, i ? K.dayName(d) : T("today", "dziś")]));
  $("#mapui").innerHTML = `<div class="mt"><div class="ti"><b>${T("Snow map", "Mapa śniegu")}</b><span id="mst"></span></div><button class="mc" id="m3" data-a="3d">3D</button><button class="mc" data-a="base" id="mbase" aria-label="${T("Change map background", "Zmień podkład mapy")}">🗺</button><button class="mc${P.sun ? " on" : ""}" data-a="sun" aria-label="${T("Sun mode", "Tryb słoneczny")}">☀︎</button></div>
  <div class="ml scr">${LAY().map(([k, l]) => `<button class="mc${L[k] ? " on" : ""}" data-l="${k}">${l}</button>`).join("")}</div>
  <div class="mb"><div class="mc lg" id="lg"></div><div class="mcr"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>, SRTM · <a href="https://opentopomap.org" target="_blank" rel="noopener">© OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC-BY-SA</a>) · <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></div><div class="scr">${pr.map(([k, l]) => `<button class="mc${per === k ? " on" : ""}" data-p="${k}">${l}</button>`).join("")}</div><div id="sheet"><div class="grab"></div><div id="sb"></div></div></div>`;
  $("#sheet").style.height = sheetH + "px"; setSheet(sheetH); mapLegend(); mapSheet(mapFocus); mapStatus();
}
const mapStatus = () => { const e = $("#mst"); if (e) e.innerHTML = S.grid.at ? `${offline() ? "📵 " : ""}${T("Snow data", "Dane o śniegu")}: ${K.age(S.grid.at).text}` : T("No snow data yet", "Brak danych o śniegu"); };
const mapLegend = () => { const e = $("#lg"), L = X.layers; if (!e) return; e.innerHTML = (L.snow ? `${T("New snow, by height", "Nowy śnieg wg wysokości")}<i></i><p><span>1</span><span>10</span><span>20</span><span>35</span><span>60 cm</span></p>` : "") + (L.slope ? `<div>${[["27°", "#F2E24A"], ["30°", "#F5A623"], ["35°", "#E8452C"], ["40°", "#B5179E"], ["45°", "#3D0E6B"]].map(([a, c]) => `<em style="background:${c}"></em>${a}`).join("")}</div>` : ""); e.hidden = !e.innerHTML; };
function mapSheet(p) {
  const e = $("#sb"); if (!e) return;
  if (!p) { e.innerHTML = `<p>${T("Tap a pin for conditions. Slope angle shows terrain over 27°.", "Stuknij znacznik, aby zobaczyć warunki. Nachylenie pokazuje teren powyżej 27°.")}</p>`; return; }
  const i = info(p); e.innerHTML = `<div class="r"><div class="nm">${esc(p.name)}</div><button class="chip snow" style="padding:9px 14px" data-d="${p.id}">${T("Forecast", "Prognoza")} ›</button></div>${i.f ? glance(i) + `<div class="chips"><span class="chip ${i.ready.level}">${i.ready.short}</span><span class="chip ${i.tour.level}">${i.tour.label}</span></div>` : `<p>${T("No valid forecast.", "Brak ważnej prognozy.")}</p>`}<h2>${T("Avalanche danger", "Zagrożenie lawinowe")}</h2>${dangerHTML(p, i.danger)}${i.f ? packHTML(p, i.f) : ""}`;
}
async function showMap() {
  mapUI();
  try {
    await X.openMap({ spots: places.map(info), focus: mapFocus, savePrefs: S.savePrefs,
      onGrid: mapStatus,
      onSelect: (p) => { mapFocus = p; mapSheet(p); setSheet(p ? 265 : 150); mapStatus(); },
      onBase: (b) => { const e = $("#mbase"); if (e) e.textContent = { topo: "🗺", relief: "⛰" }[b]; }, on3d: (v) => { const e = $("#m3"); if (e) e.classList.toggle("on", v); } });
  } catch (e) { $("#mst").textContent = T("The map couldn't open.", "Nie udało się otworzyć mapy."); console.warn(e); }
}
const setSheet = (h) => { sheetH = h; const s = $("#sheet"); if (s) { s.parentNode.classList.toggle("up", h > innerHeight * 0.5); s.style.height = h + "px"; s.classList.toggle("big", h > 200); if (h <= 200) s.scrollTop = 0; } };
let drag = null;
document.addEventListener("pointerdown", (e) => { if (e.target.closest(".grab")) { drag = { y: e.clientY, h: $("#sheet").offsetHeight, m: false }; $("#sheet").style.transition = "none"; } });
document.addEventListener("pointermove", (e) => { if (drag) { const d = drag.y - e.clientY; if (Math.abs(d) > 5) drag.m = true; $("#sheet").style.height = Math.max(60, Math.min(innerHeight * 0.85, drag.h + d)) + "px"; } });
["pointerup", "pointercancel"].forEach((n) => document.addEventListener(n, () => { if (!drag) return; const s = $("#sheet"), snaps = [70, 265, innerHeight * 0.8], h = s.offsetHeight; s.style.transition = ""; setSheet(drag.m ? snaps.reduce((a, b) => (Math.abs(b - h) < Math.abs(a - h) ? b : a)) : h < 200 ? 265 : h < 400 ? snaps[2] : 70); drag = null; }));

// ---------- render ----------
function render(keep) {
  K.setLang(P.lang); document.documentElement.lang = P.lang; document.documentElement.classList.toggle("sun", P.sun); document.body.classList.toggle("outdoor", P.perf === "outdoor");
  places = S.allPlaces(); cache = {}; const y = scrollY, dp = detail && places.find((p) => p.id === detail), isMap = tab === "map" && !dp;
  $("#map").hidden = !isMap; $("#view").hidden = isMap;
  if (isMap) showMap(); else $("#view").innerHTML = dp ? detailHTML(dp) : tab === "outlook" ? outlookHTML() : tab === "more" ? moreHTML() : listHTML();
  $("#tabs").innerHTML = [["list", "⭐", T("Places", "Miejsca")], ["map", "🗺", T("Map", "Mapa")], ["outlook", "📈", T("Outlook", "Przegląd")], ["more", "⚙︎", T("More", "Więcej")]].map(([k, i, l]) => `<button data-t="${k}" class="${tab === k ? "on" : ""}"><span>${i}</span>${l}</button>`).join("");
  if (keep) scrollTo(0, y);
}
async function update(force) {
  if (busy) return; busy = true; render(true); let r;
  try { r = await S.refresh(S.allPlaces(), force); failed = !r.ok; } catch (e) { r = { error: e }; failed = true; } finally { busy = false; }
  if (force) toast(r.error ? (/limit/i.test(r.error.message) ? T("The weather service is busy. Showing the saved forecast.", "Serwis pogodowy jest zajęty. Pokazuję zapisaną prognozę.") : T("No connection. Showing the saved forecast.", "Brak połączenia. Pokazuję zapisaną prognozę.")) : T("Up to date", "Aktualne"));
  render(true);
}
const dlg = $("#dlg"), openDlg = (h) => { dlg.innerHTML = h; dlg.showModal(); }, closeBtn = () => `<button class="btn" data-a="close">${T("Close", "Zamknij")}</button>`;
function addDialog() {
  openDlg(`<h1 style="font-size:24px">${T("Add a place", "Dodaj miejsce")}</h1><p class="small muted">${T("Needs a connection.", "Wymaga połączenia.")}</p><form id="fs"><label>${T("Town, resort or peak", "Miejscowość, ośrodek lub szczyt")}<input id="q" autocomplete="off" required minlength="2"></label><button class="btn main">${T("Search", "Szukaj")}</button></form><div id="res"></div>${closeBtn()}`);
  $("#fs").onsubmit = async (e) => {
    e.preventDefault(); const box = $("#res"); box.textContent = "…";
    try {
      const r = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent($("#q").value.trim())}&count=8&language=${P.lang}&format=json`)).json(), a = r.results || [];
      box.innerHTML = a.length ? a.map((x, i) => `<button class="btn" data-i="${i}">${esc(x.name)}, ${esc([x.admin1, x.country].filter(Boolean).join(", "))} (${Math.round(x.elevation || 0)} m)</button>`).join("") : `<p>${T("Nothing found. Try the nearest town.", "Nic nie znaleziono. Spróbuj najbliższej miejscowości.")}</p>`;
      box.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => {
        const x = a[+b.dataset.i], base = x.elevation || 1000, sug = Math.round(Math.min(base + 500, 3500) / 50) * 50; let kind = P.kind;
        box.innerHTML = `<form id="fe"><p><b>${esc(x.name)}</b></p><label>${T("Height for the forecast (m)", "Wysokość dla prognozy (m)")}<input id="el" type="number" inputmode="numeric" min="0" max="8000" value="${sug}" required></label><div class="opts"><button type="button" data-k="resort">⛷ ${T("Resort", "Ośrodek")}</button><button type="button" data-k="touring">🥾 ${T("Touring", "Skitury")}</button></div><button class="btn main">${T("Add", "Dodaj")}</button></form>`;
        const mark = () => box.querySelectorAll("[data-k]").forEach((k) => k.classList.toggle("on", k.dataset.k === kind)); mark(); box.querySelectorAll("[data-k]").forEach((k) => (k.onclick = () => { kind = k.dataset.k; mark(); }));
        $("#fe").onsubmit = (ev) => { ev.preventDefault(); S.addCustom({ id: "c" + Date.now(), name: x.name, region: [x.admin1, x.country].filter(Boolean).join(", "), lat: x.latitude, lon: x.longitude, elev: +$("#el").value, season: K.DEFAULT_SEASON, eaws: [], teryt: [], kind, group: "custom" }); P.kind = kind; S.savePrefs(); dlg.close(); X.closeMap(); tab = "list"; detail = null; render(); update(); };
      }));
    } catch { box.innerHTML = `<p>${T("Search failed. Check your connection.", "Wyszukiwanie nie powiodło się. Sprawdź połączenie.")}</p>`; }
  };
}
function reportDialog(p) {
  let s = null, q = 1; const o = (n, l) => `<div class="opts">${l.map(([v, t]) => `<button type="button" data-${n}="${v}">${t}</button>`).join("")}</div>`;
  openDlg(`<h1 style="font-size:24px">${esc(p.name)}</h1><p><b>${T("How is the snow?", "Jaki jest śnieg?")}</b></p>${o("s", Object.entries(SURF).map(([k, v]) => [k, K.pick(v)]))}${o("q", RATE.map((v, i) => [i, K.pick(v)]))}<label>${T("Note (optional)", "Notatka (opcjonalnie)")}<input id="rn" maxlength="140"></label><label>${T("Your first name", "Twoje imię")}<input id="rw" maxlength="24" value="${esc(P.name || "")}"></label><button class="btn main" id="rs" disabled>${T("Share", "Udostępnij")}</button><p class="small muted">${T("You choose who gets it. Nothing is posted publicly.", "Ty wybierasz odbiorców. Nic nie jest publikowane.")}</p>${closeBtn()}`);
  const mark = () => { dlg.querySelectorAll("[data-s]").forEach((b) => b.classList.toggle("on", b.dataset.s === s)); dlg.querySelectorAll("[data-q]").forEach((b) => b.classList.toggle("on", +b.dataset.q === q)); $("#rs").disabled = !s; }; mark();
  dlg.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => { s = b.dataset.s; mark(); })); dlg.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => { q = +b.dataset.q; mark(); }));
  $("#rs").onclick = async () => {
    const r = { p: p.id, s, q, t: Date.now(), n: $("#rn").value.trim(), w: $("#rw").value.trim() }; P.name = r.w; S.savePrefs();
    const text = `${p.name}: ${K.pick(SURF[s])}, ${K.pick(RATE[q]).toLowerCase()}${r.n ? `. ${r.n}` : ""}${r.w ? ` (${r.w})` : ""}`, url = location.href.split("#")[0] + "#r=" + enc(r);
    try { if (navigator.share) await navigator.share({ title: "Nawis", text, url }); else { await navigator.clipboard.writeText(text + " " + url); toast(T("Copied. Paste it into a chat.", "Skopiowano. Wklej do czatu.")); } S.addReport(r); dlg.close(); render(true); } catch (e) { if (e.name !== "AbortError") toast(T("Sharing didn't work.", "Udostępnianie nie powiodło się.")); }
  };
}
function takeReport(str) { const m = String(str).match(/#r=([\w-]+)/), r = m && dec(m[1]); if (!r) return false; S.addReport(r); tab = "list"; detail = r.p; if (S.hiddenPlaces().some((p) => p.id === r.p)) S.unhide(r.p); return true; }

document.addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset, find = (id) => places.find((p) => p.id === id);
  if (d.t) { tab = d.t; detail = null; if (d.t !== "map") scroll = 0; render(); scrollTo(0, 0); }
  else if (d.d) { scroll = scrollY; detail = d.d; history.pushState({ d: 1 }, ""); render(); scrollTo(0, 0); }
  else if (d.set) { const [k, v] = d.set.split(":"); P[k] = v; S.savePrefs(); if (k === "perf") X.closeMap(); render(true); }
  else if (d.st) { const [id, v] = d.st.split(":"); S.setStatus(id, v); render(true); }
  else if (d.hide) { if (b.dataset.sure) { S.hidePlace(d.hide); X.closeMap(); detail = null; mapFocus = null; render(); } else { b.dataset.sure = 1; b.textContent = T("Tap again to remove", "Stuknij ponownie, aby usunąć"); } }
  else if (d.un) { S.unhide(d.un); X.closeMap(); render(true); update(); }
  else if (d.rep) reportDialog(find(d.rep));
  else if (d.map) { mapFocus = find(d.map); tab = "map"; detail = null; render(); }
  else if (d.pack) {
    if (packing) return; const p = find(d.pack); if (navigator.onLine === false) return toast(T("Connect to save this area.", "Połącz się, aby zapisać ten obszar."));
    packing = { id: p.id, v: 0 }; const draw = () => { const x = $("#pack"); if (x && detail === p.id) x.innerHTML = packRow(p); }; draw();
    let r; try { r = await S.savePack(p, (v) => { packing.v = v; const g = $("#pack progress"); if (g) g.value = v; }); } catch { r = { failed: 1 }; } packing = null; draw();
    toast(r.ok ? T("Saved. This area now works without signal.", "Zapisane. Ten obszar działa bez zasięgu.") : T("Some of the map didn't download. Try again.", "Część mapy się nie pobrała. Spróbuj ponownie."));
  }
  else if (d.unpack) { await S.removePack(d.unpack, places); render(true); }
  else if (d.l) { X.setLayer(d.l, !X.layers[d.l]); b.classList.toggle("on", X.layers[d.l]); mapLegend(); }
  else if (d.p) { X.setPeriod(d.p); b.parentNode.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); }
  else if (d.a === "sun") { P.sun = !P.sun; S.savePrefs(); render(true); }
  else if (d.a === "refresh") update(true);
  else if (d.a === "back") history.back();
  else if (d.a === "3d") X.toggle3d();
  else if (d.a === "base") X.setBase(P.base === "topo" ? "relief" : "topo");
  else if (d.a === "add") addDialog();
  else if (d.a === "close") dlg.close();
  else if (d.a === "paste") { openDlg(`<form id="fp"><label>${T("Paste the message or link", "Wklej wiadomość lub link")}<textarea id="pt" rows="4" required></textarea></label><button class="btn main">${T("Add", "Dodaj")}</button></form>${closeBtn()}`); $("#fp").onsubmit = (ev) => { ev.preventDefault(); if (takeReport($("#pt").value)) { dlg.close(); render(true); } else toast(T("No valid report found. They last 3 days.", "Nie znaleziono ważnej relacji. Są ważne 3 dni.")); }; }
});
addEventListener("popstate", () => { if (detail) { detail = null; render(); scrollTo(0, scroll); } });
addEventListener("online", () => { failed = false; update(); }); addEventListener("offline", () => render(true));
let last = Date.now();
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - last > 10 * 60000) { last = Date.now(); if (dlg.open) return; render(true); update(); } });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
if (takeReport(location.hash)) history.replaceState(null, "", location.pathname + location.search);
await S.loadSaved(); render(); update();
