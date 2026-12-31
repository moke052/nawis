// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// Keeps the app itself on the phone, so it opens with no signal. Data and terrain are handled by js/store.js.
const V = "sc-shell-3";
const FILES = ["./", "index.html", "style.css", "manifest.webmanifest", "js/app.js", "js/core.js", "js/store.js", "js/map.js", "js/base.js", "js/gps.js", "js/terrain.js", "js/worker.js", "js/icons.js", "vendor/maplibre-gl-4.7.1.js", "vendor/maplibre-gl-4.7.1.css", "icons/icon-192.png", "icons/apple-touch-icon.png"];
// Files the page has just loaded are only checked, not downloaded again; vendor files carry their version in the name, so an earlier copy is as good as new.
const fetchInto = async (c, f) => { if (f.startsWith("vendor/")) { const old = await caches.match(f); if (old) return c.put(f, old); } return c.add(new Request(f, { cache: "no-cache" })); };
self.addEventListener("install", (e) => e.waitUntil(caches.open(V).then((c) => Promise.all(FILES.map((f) => fetchInto(c, f)))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith("sc-shell") && x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.includes("/data/")) return;
  e.respondWith(caches.open(V).then(async (c) => {
    const hit = await c.match(e.request.mode === "navigate" ? "index.html" : e.request, { ignoreSearch: true });
    return hit || fetch(e.request);
  }));
});
