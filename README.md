# Nawis

**Snow, wind and ski-touring conditions on your phone, even without signal.**

**[Open the app](https://moke052.github.io/nawis/)** · free · no ads · no accounts · English and Polish

*Nawis* is Polish for a snow cornice: the overhanging lip of snow that wind builds on a ridge.

<img src="docs/screenshot.jpg" width="100%" alt="Forecast panel for Hala Gąsienicowa beside a map of the Tatras shaded by new snow, with pistes, trails and peaks">

<sub>Real data from 30 December 2026, on a computer. On a phone the panel becomes a sheet you drag over the map. Weather: Open-Meteo. Map: © OpenStreetMap contributors, OpenFreeMap © OpenMapTiles. Terrain: © Mapterhorn.</sub>

## Why

Phone signal is often weakest where you need the forecast most. Nawis loads one small forecast file, keeps it on your phone, and always shows how old it is. If a forecast has run out, the app says so instead of showing old numbers as new.

It started as an iPhone script for one skier in Poland, so it covers Polish touring spots as well as resorts.

## What it does

- **Forecast for 10 days:** new snow, gusts and freezing level at the height you ski. Hatching in the chart shows how far three weather models disagree.
- **Resorts and touring kept apart:** each place gets a snow-base status and a separate off-piste rating, such as deep fresh snow, wind-affected or poor.
- **Snow map, flat or 3D:** new snow by height, slope angle, pistes, lifts, trails and huts.
- **Avalanche info for every area:** the official bulletin, mountain rescue numbers and warning signs in the weather, such as which slopes the wind is loading. Where a service hasn't allowed copying, you read its bulletin and tap the level in; it stays on your map until midnight.
- **Snow gain and snow type:** how much fell and is coming, at three heights, and an estimated picture of the layers with what is on top.
- **Search that fills itself in:** type a ski resort, peak or town. Resorts and touring peaks are listed apart, and tapping one opens its forecast at the right height: the summit, or the top of the slopes, with the bottom and middle next to it.
- **Every ski resort on the map:** tap a name for its forecast, hold it to add the resort to your list. Zoom in for runs, lifts and touring routes, everywhere.
- **Works offline:** save the map with roads, water, forest and names, plus slopes and forecast, within 12 km of a place before you leave.
- **Sun mode:** solid black on white, with bigger text and buttons. The usual look is frosted glass over the map; Outdoor mode turns the glass off to save battery.
- **Your own places:** search for any town, resort or peak.
- **Your location:** a live blue dot with the way you face, exact coordinates to read out or send (no signal needed), snow and avalanche info where you are, distances and a nearest-first list. The exact position is never saved. A rounded one (about 1 km) stays on your phone and only goes to Open-Meteo if you ask for a forecast there.
- **Reports between friends:** send what you found outside as a link in any chat. Nothing is posted publicly.
- **Polish stations and warnings:** current IMGW readings and official weather warnings.

### Places included

| Area | Places |
|---|---|
| Tatras | Kasprowy Wierch, Białka Tatrzańska, Hala Gąsienicowa, Dolina Pięciu Stawów, Kopa Kondracka, Rakoń & Wołowiec |
| Beskidy and Gorce | Szczyrk, Babia Góra, Pilsko, Turbacz |
| Bieszczady | Połonina Wetlińska, Tarnica & Halicz |
| Karkonosze | Śnieżka & Kocioł Łomniczki, Śnieżne Kotły |
| Abroad | Jasná, St. Anton, Val Thorens |

## Install it

- **iPhone:** open the [app](https://moke052.github.io/nawis/) in Safari, then Share → Add to Home Screen.
- **Android:** open it in Chrome, then menu → Install app.
- **Computer:** open it in any modern browser.

Install first, then open a place and tap **Save for offline** on Wi-Fi.

## Safety

**Nawis helps you plan. It does not tell you a slope is safe.** The off-piste rating describes the snow, not the avalanche danger.

Avalanche levels are copied only for Tyrol, where the licence allows it. Everywhere else the app sends you to the official bulletin from TOPR, GOPR, HZS or Météo-France. The warning signs and snow layers are worked out from weather models. They are not a danger level. Nawis is unofficial, comes with no warranty, and is not connected with TOPR, GOPR, IMGW or any avalanche service.

## How it works

```
Open-Meteo, IMGW, avalanche.report, OpenStreetMap
        │  GitHub Actions, four times a day
        ▼
one small data file on GitHub Pages
        │
        ▼
the app on your phone, which keeps its own copy
```

- There is no server of ours. The app is plain JavaScript with no build step, and the only library is MapLibre for the map.
- If a source fails, the last good copy stays, with its original time.
- If the shared forecast is over 12 hours old, each phone fetches its own.
- Rain and snow are recalculated for each height, so a valley and a ridge get different numbers.

| Path | What is in it |
|---|---|
| `site/js/core.js` | Places, snow rules and ratings |
| `site/js/map.js` | The 3D map and its layers |
| `site/js/store.js` | Saved data and offline maps |
| `site/js/base.js` | Background map, runs and lifts: layers and colours |
| `site/js/terrain.js`, `worker.js` | Snow and slope drawing, off the main thread |
| `scripts/ski-tiles.mjs` | Makes the ski run tiles from OpenSkiData |
| `site/js/app.js` | Screens and the sheet |
| `site/js/icons.js` | Line icons |
| `scripts/fetch-data.mjs` | The job that collects the data |
| `test/` | Tests in Chrome and in WebKit, Safari's engine, with simulated weather |

To run your own copy, set up powder alerts or run the tests, see [docs/HOSTING.md](docs/HOSTING.md).

## Privacy

There are no accounts, ads or tracking. Your settings, places, position and reports stay on your phone. The services that deliver data can see your IP address, as with any website.

## Contributing

Issues and pull requests are welcome, in English or Polish. Good first ones:

- a rating that didn't match what you saw outside
- a new touring spot in `PLACES` (`site/js/core.js`)
- a better translation

For a new place, look up its exact region at [regions.avalanches.org](https://regions.avalanches.org). A wrong region would show the wrong danger level.

## Licence

The code is [GPL-3.0-or-later](LICENSE): use, change and share it, but keep changed versions you distribute open under the same licence. The data belongs to its sources and keeps its own terms, listed in [DATA-SOURCES.md](DATA-SOURCES.md).

---

**Po polsku:** Nawis pokazuje świeży śnieg, wiatr i warunki skiturowe w Tatrach, Beskidach, Bieszczadach, Karkonoszach i kilku ośrodkach za granicą. Działa bez zasięgu, bez reklam i bez konta. [Otwórz aplikację](https://moke052.github.io/nawis/). Aplikacja nie zastępuje komunikatu lawinowego ani własnej oceny sytuacji.
