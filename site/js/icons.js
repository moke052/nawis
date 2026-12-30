// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// Our own line icons, drawn on a 24 px grid.
const I = {
  peak: '<path d="M2.5 19.5 9 7l3.6 6.6L15 9.8l6.5 9.7z"/><path d="m6.8 11.3 2.3 1.6 2-1.4"/>',
  lift: '<path d="M3 7.5 21 4.500M12 6v4"/><rect x="6" y="10" width="12" height="9.500" rx="3"/><path d="M6 14.500h12M12 10v4.500"/>',
  search: '<circle cx="10.800" cy="10.800" r="6.300"/><path d="m15.600 15.600 4.900 4.900"/>', down: '<path d="m6 9.500 6 6 6-6"/>',
  trend: '<path d="M4 4v16h16"/><path d="M8.5 16v-3M12.5 16V9M16.5 16v-5"/>',
  sliders: '<path d="M4 8h9M18 8h2M4 16h3M12 16h8"/><circle cx="15.5" cy="8" r="2.3"/><circle cx="9.5" cy="16" r="2.3"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4"/><path d="M19.8 3.6v4.2h-4.2"/>',
  sort: '<path d="M8 5v14M4.5 8.5 8 5l3.5 3.5M16 19V5M12.5 15.5 16 19l3.5-3.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  back: '<path d="m14.5 5-7 7 7 7"/>', next: '<path d="m9.5 5 7 7-7 7"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', check: '<path d="m5 12.5 4.5 4.5L19 7"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  layers: '<path d="m12 4 8.5 4.6L12 13.2 3.5 8.6z"/><path d="m3.5 12.6 8.5 4.6 8.5-4.6M3.5 16.4 12 21l8.5-4.6"/>',
  locate: '<path d="M20 4 4 10.8l6.8 2.4L13.2 20z"/>',
  warn: '<path d="M12 4.2 21 19.5H3z"/><path d="M12 10v4.2M12 16.8v.1"/>',
  save: '<path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 19.5h14"/>',
  offline: '<path d="M4 18v-3M9 18v-6M14 18v-3.5M19 18V6M4 4l16 16"/>',
  note: '<path d="M4.5 5.5h15v10h-8l-4 3.5v-3.5h-3z"/>',
  map: '<path d="m4 6.5 5-2 6 2 5-2v13l-5 2-6-2-5 2zM9 4.5v13M15 6.5v13"/>',
  wind: '<path d="M3.5 9.5H14a2.6 2.6 0 1 0-2.5-3.3M3.5 13H18a2.7 2.7 0 1 1-2.6 3.5M3.5 16.5h7"/>',
  drop: '<path d="M12 4c3.4 4.2 5.2 7 5.2 9.7a5.2 5.2 0 0 1-10.4 0C6.8 11 8.600 8.200 12 4z"/>',
  part: '<circle cx="9" cy="8.500" r="3"/><path d="M9 2.800v1M3.300 8.500h1M5 4.500l.7.7M13 4.500l-.7.7"/><path d="M9.500 19.500h7.700a3.300 3.300 0 0 0 .3-6.600 4.700 4.700 0 0 0-9-.7 3.700 3.700 0 0 0 1 7.300z"/>',
  cloud: '<path d="M7.500 18.500h9.700a3.800 3.800 0 0 0 .4-7.600 5.600 5.600 0 0 0-10.800-.9 4.300 4.300 0 0 0 .7 8.500z"/>',
  fog: '<path d="M4 8h13M7 12h13M4 16h12"/>',
  rain: '<path d="M7.500 14h9.200a3.400 3.400 0 0 0 .3-6.800 5.200 5.200 0 0 0-10-.8A3.800 3.800 0 0 0 7.500 14z"/><path d="m8.500 17-1 3M12.500 17l-1 3M16.500 17l-1 3"/>',
  snow: '<path d="M7.500 14h9.200a3.400 3.400 0 0 0 .3-6.800 5.200 5.200 0 0 0-10-.8A3.800 3.800 0 0 0 7.500 14z"/><path d="M8 17.500v.1M12 17.500v.1M16 17.500v.1M10 20.500v.1M14 20.500v.1" stroke-width="2.400"/>',
  storm: '<path d="M7.500 13.500h9.200a3.400 3.400 0 0 0 .3-6.800 5.200 5.200 0 0 0-10-.8 3.800 3.800 0 0 0 .5 7.600z"/><path d="m12.500 13.500-2.500 3.500h3.500L11 21"/>',
};
export const ic = (n, c = "") => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
export const wx = (code) => ic(code === 0 ? "sun" : code <= 2 ? "part" : code === 3 ? "cloud" : code <= 48 ? "fog" : code <= 67 ? "rain" : code <= 77 || code === 85 || code === 86 ? "snow" : code <= 82 ? "rain" : "storm");
