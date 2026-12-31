// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
import { handle } from "./terrain.js";
self.onmessage = async ({ data: q }) => {
  try { const r = await handle(q); self.postMessage({ id: q.id, r }, typeof ImageBitmap !== "undefined" && r instanceof ImageBitmap ? [r] : []); } catch (e) { self.postMessage({ id: q.id, err: String(e && e.message || e) }); }
};
let able = false; try { able = !!new OffscreenCanvas(1, 1).getContext("2d") && typeof createImageBitmap === "function"; } catch {}
self.postMessage({ able });
