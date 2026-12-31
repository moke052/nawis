// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// Keeps the app itself on the phone, so it opens with no signal. Data and terrain are handled by js/store.js.
// scripts/stamp.mjs fills in the next line for every release.
const V = "sc-shell-dev", TAG = "", HASH = {};
const FILES = ["./", "index.html", "style.css", "manifest.webmanifest", "js/app.js", "js/core.js", "js/store.js", "js/map.js", "js/base.js", "js/gps.js", "js/terrain.js", "js/worker.js", "js/icons.js", "vendor/maplibre-gl-4.7.1.js", "icons/icon-192.png", "icons/apple-touch-icon.png"];
const at = (f) => (/^(js\/|style)/.test(f) ? f + TAG : f), shells = async () => (await caches.keys()).filter((k) => k.startsWith("sc-shell"));
// Every file must be exactly the one of this release (HASH), or the update waits for next time. Vendor files carry their version in the name, so an earlier copy will do.
const fetchInto = async (c, f) => {
  if (f.startsWith("vendor/")) { const old = await caches.match(f); if (old) return c.put(f, old); }
  const r = await fetch(new Request(at(f), { cache: "no-cache", ...(HASH[f] ? { integrity: HASH[f] } : {}) })); if (!r.ok) throw new Error(f); return c.put(at(f), r);
};
self.addEventListener("install", (e) => e.waitUntil(caches.open(V).then((c) => Promise.all(FILES.map((f) => fetchInto(c, f)))).then(() => self.skipWaiting(), async (x) => { await caches.delete(V); throw x; })));
// The release before this one stays, for a page that is still open on it.
self.addEventListener("activate", (e) => e.waitUntil(shells().then((k) => { const keep = [V, k.filter((x) => x !== V).pop()]; return Promise.all(k.filter((x) => !keep.includes(x)).map((x) => caches.delete(x))); }).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.includes("/data/")) return;
  e.respondWith(caches.open(V).then(async (c) => {
    if (e.request.mode === "navigate") return (await c.match("index.html")) || fetch(e.request);
    return (await c.match(e.request)) || (await caches.match(e.request)) || (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request); // the page's own release first
  }));
});
