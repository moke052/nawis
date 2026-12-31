// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// Heights, snow and slope angles, pixel by pixel. Runs in worker.js so the app never waits for it; map.js uses it directly where workers can't draw.
const SLOPE = [[27, 30, [242, 226, 74]], [30, 35, [245, 166, 35]], [35, 40, [232, 69, 44]], [40, 45, [181, 23, 158]], [45, 91, [61, 14, 107]]];
const dem = new Map(); // decoded tiles: { n, e }; map.js decides what to drop
const canvas = (n) => { if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(n, n); const c = document.createElement("canvas"); c.width = c.height = n; return c; };
async function decode(buf) {
  const img = await createImageBitmap(new Blob([buf], { type: "image/webp" }), { colorSpaceConversion: "none", premultiplyAlpha: "none" }), n = img.width, x = canvas(n).getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0); if (img.close) img.close();
  const d = x.getImageData(0, 0, n, n).data, e = new Float32Array(n * n); for (let i = 0; i < e.length; i++) e[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
  return { n, e };
}
/** Heights (N×N) of tile z/x/y, cut from the same or a coarser height tile. */
function heights({ z, x, y, from: [sz, sx, sy], N }) {
  const { n, e } = dem.get(`${sz}/${sx}/${sy}`), f = 2 ** (z - sz), s = n / f / N, ox = (x - sx * f) * n / f, oy = (y - sy * f) * n / f; if (f === 1 && N === n) return e;
  const out = new Float32Array(N * N), m = n - 1;
  for (let r = 0; r < N; r++) {
    const v = Math.max(0, Math.min(m, oy + (r + 0.5) * s - 0.5)), y0 = Math.floor(v), y1 = Math.min(m, y0 + 1), fy = v - y0;
    for (let c = 0; c < N; c++) {
      const u = Math.max(0, Math.min(m, ox + (c + 0.5) * s - 0.5)), x0 = Math.floor(u), x1 = Math.min(m, x0 + 1), fx = u - x0;
      out[r * N + c] = (e[y0 * n + x0] * (1 - fx) + e[y0 * n + x1] * fx) * (1 - fy) + (e[y1 * n + x0] * (1 - fx) + e[y1 * n + x1] * fx) * fy;
    }
  }
  return out;
}
const bitmap = (o, N) => ({ px: o.buffer, N }); // map.js turns it into a picture; a picture made here can reach Safari's page with rubbish in it
function slope(q) {
  const { z, y, N } = q, E = heights(q), o = new Uint8ClampedArray(N * N * 4), lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 0.5) / 2 ** z))), px = 40075016.686 * Math.cos(lat) / (N * 2 ** z);
  const T = SLOPE.map(([a, b, c]) => [Math.tan(a / 57.2958) ** 2, b > 90 ? Infinity : Math.tan(b / 57.2958) ** 2, c]), low = T[0][0]; // compare squares, so no root or arctangent per pixel
  for (let r = 0; r < N; r++) {
    const u = Math.max(0, r - 1) * N, d = Math.min(N - 1, r + 1) * N, dy = (d - u) / N * px;
    for (let c = 0; c < N; c++) {
      const l = Math.max(0, c - 1), R = Math.min(N - 1, c + 1), gx = (E[r * N + R] - E[r * N + l]) / ((R - l) * px), gy = (E[d + c] - E[u + c]) / dy, g = gx * gx + gy * gy; if (g < low) continue;
      const s = T.find((t) => g < t[1])[2], k = (r * N + c) * 4; o[k] = s[0]; o[k + 1] = s[1]; o[k + 2] = s[2]; o[k + 3] = 175;
    }
  }
  return bitmap(o, N);
}
/** New snow: `cells` holds snow by height for the forecast points around the tile, `lut` the colours. */
function snow(q) {
  const { z, x, y, N, step, cells, lut, BIN, NBIN } = q, E = heights(q), o = new Uint8ClampedArray(N * N * 4), n = 2 ** z, w = x / n * 360 - 180, dl = 360 / n, latOf = (yy) => Math.atan(Math.sinh(Math.PI * (1 - 2 * yy / n))) * 57.29578;
  for (let r = 0; r < N; r++) {
    const fi = latOf(y + (r + 0.5) / N) / step, i = Math.floor(fi), fy = fi - i; let lj = null, a, b, c0, d;
    for (let c = 0; c < N; c++) {
      const fj = (w + dl * (c + 0.5) / N) / step, j = Math.floor(fj), fx = fj - j;
      if (j !== lj) { lj = j; a = cells[`${i}:${j}`]; b = cells[`${i}:${j + 1}`]; c0 = cells[`${i + 1}:${j}`]; d = cells[`${i + 1}:${j + 1}`]; }
      if (!a && !b && !c0 && !d) continue;
      const h = Math.max(0, Math.min(NBIN - 1.001, E[r * N + c] / BIN)), m = Math.floor(h), f = h - m; let v = 0, ws = 0, t;
      if (a) { ws += t = (1 - fx) * (1 - fy); v += t * (a[m] * (1 - f) + a[m + 1] * f); } if (b) { ws += t = fx * (1 - fy); v += t * (b[m] * (1 - f) + b[m + 1] * f); }
      if (c0) { ws += t = (1 - fx) * fy; v += t * (c0[m] * (1 - f) + c0[m + 1] * f); } if (d) { ws += t = fx * fy; v += t * (d[m] * (1 - f) + d[m + 1] * f); }
      if (ws < 0.02) continue;
      const li = Math.min(320, Math.round(v / ws * 4)) * 4, k = (r * N + c) * 4; o[k] = lut[li]; o[k + 1] = lut[li + 1]; o[k + 2] = lut[li + 2]; o[k + 3] = lut[li + 3] * ws; // fades out where the forecast points end
    }
  }
  return bitmap(o, N);
}
/** A height tile rebuilt from a coarser saved one, for shading and 3D without signal. */
function rebuilt(q) {
  const N = q.N, E = heights(q), o = new Uint8ClampedArray(N * N * 4);
  for (let i = 0; i < N * N; i++) { const v = Math.max(0, E[i] + 32768); o[i * 4] = v >> 8; o[i * 4 + 1] = v & 255; o[i * 4 + 2] = (v % 1) * 256; o[i * 4 + 3] = 255; }
  return bitmap(o, N);
}
export async function handle(q) {
  if (q.op === "dem") { dem.set(q.k, await decode(q.buf)); return true; }
  if (q.op === "drop") return dem.delete(q.k);
  if (q.op === "at") { const { n, e } = dem.get(q.k); return e[Math.min(n - 1, Math.floor(q.fy * n)) * n + Math.min(n - 1, Math.floor(q.fx * n))]; }
  return { snow, slope, rebuilt }[q.op](q);
}
