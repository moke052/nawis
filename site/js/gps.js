// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// Your live position and the way you face. It works with no signal and stays in memory: nothing here is saved or sent.
let id = null, wanted = false, asked = false, seen = () => {}, fail = () => {}, turned = () => {}, compass = false;
export let me = null, heading = null;
export const on = () => wanted;
export function listen(o) { ({ seen, fail, turned } = o); }
const run = () => {
  if (id != null || !wanted || document.hidden) return;
  id = navigator.geolocation.watchPosition((p) => {
    const c = p.coords; me = { lat: c.latitude, lon: c.longitude, acc: c.accuracy, alt: c.altitude, at: p.timestamp || Date.now() };
    if (!compass && c.heading != null && !Number.isNaN(c.heading) && c.speed > 1) { heading = c.heading; turned(); } // no compass: use the direction of travel
    asked = false; seen(me);
  }, (e) => { if (e.code === 1) stop(); // a short loss of signal is normal: keep the last position and keep trying
    if (asked || e.code === 1) { asked = false; fail(e); } }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
};
const rest = () => { if (id != null) navigator.geolocation.clearWatch(id); id = null; };
/** Starts following the phone. `tapped`: someone asked for it, so say it when it fails. */
export function start(tapped) {
  if (!navigator.geolocation) { if (tapped) fail({ code: 2 }); return; }
  wanted = true; asked = asked || !!tapped && !me; run(); if (tapped) face();
}
export function stop() { wanted = false; me = null; heading = null; rest(); }
/** True only if location was already allowed, so opening the app never brings up a question by itself. */
export const allowed = async () => { try { return (await navigator.permissions.query({ name: "geolocation" })).state === "granted"; } catch { return false; } };
document.addEventListener("visibilitychange", () => (document.hidden ? rest() : run())); // no GPS in the background: it drains the battery

// ---- compass ----
let bound = false, frame = 0;
function face() {
  const D = window.DeviceOrientationEvent; if (bound || !D) return;
  const go = () => { bound = true; addEventListener("ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation", spin); };
  if (D.requestPermission) D.requestPermission().then((r) => { if (r === "granted") go(); }).catch(() => {}); else go(); // iPhone asks once, only after a tap
}
function spin(e) {
  const raw = e.webkitCompassHeading != null ? e.webkitCompassHeading : e.absolute && e.alpha != null ? 360 - e.alpha : null; if (raw == null || !wanted) return;
  compass = true; heading = (raw + ((screen.orientation && screen.orientation.angle) || window.orientation || 0) + 360) % 360;
  if (!frame) frame = requestAnimationFrame(() => { frame = 0; turned(); });
}
