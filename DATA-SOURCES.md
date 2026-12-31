# Data sources

Checked 30 December 2026. The GPL-3.0 licence covers this code only. If you reuse the app, keep every credit it shows.

| Data | Source | Terms |
|---|---|---|
| Forecast, snow history | [Open-Meteo](https://open-meteo.com/en/licence) | Data CC BY 4.0 with a link next to the data. [Free service](https://open-meteo.com/en/terms): non-commercial only (no ads, no subscriptions), under 10,000 calls a day |
| Stations, warnings | [IMGW-PIB](https://danepubliczne.imgw.pl/regulations) | Free with the two exact Polish sentences the app shows. Business use of some data needs a contract |
| Avalanche level, Tyrol | [avalanche.report](https://avalanche.report/more/open-data) | CC BY 4.0, unchanged, with source and link |
| Avalanche level, Poland, Slovakia, France | not copied; the user reads the official bulletin and taps the level in | We found no permission to republish TOPR, GOPR or HZS levels, avalanche.report's licence excludes other services, and TOPR warned about apps that rework its bulletins ([ExplorersWeb, 17 Dec 2026](https://explorersweb.com/the-debate-over-third-party-avalanche-apps/)). Don't add a region to `LICENSED` without that service's written permission. Météo-France's data is open (Etalab 2.0) but its API needs an account key, so it isn't connected yet |
| Warning signs, snow types | worked out in `core.js` from Open-Meteo data | Ours, and labelled as not a danger level |
| Rescue numbers | [TOPR](https://topr.pl/?p=839), [GOPR](https://www.kuratorium.waw.pl/download/1/22848/GOPR-pierwszapomocwgorach.pdf), [HZS](https://old.hzs.sk/app-mountain-rescue-service), [Austria](https://www.oesterreich.gv.at/de/themen/notfaelle_unfaelle_und_kriminalitaet/katastrophenfaelle/1/Seite.29500327) | Checked 30 December 2026. Check again before each season |
| Background map | [OpenFreeMap](https://openfreemap.org/tos/), © [OpenMapTiles](https://www.openmaptiles.org/), data from OpenStreetMap | Free, no key. Offline saving allowed up to 3,000 tiles and 50 MB per download, at most 4 requests at a time (`store.js` keeps to this). Whoever publishes the app must be 18 or older. Colours are our own (`base.js`) |
| Topo map (optional) | [OpenTopoMap](https://opentopomap.org/about) | CC BY-SA 3.0; apps welcome, no bulk downloads (the app never saves these tiles for offline) |
| Ski runs and lifts | [OpenSkiData](https://openskidata.org/) by OpenSkiMap.org | ODbL 1.0. `scripts/ski-tiles.mjs` turns their weekly download into our own tiles, `data/ski/`, also under ODbL. Their own map tiles may not be used directly, and automatic downloads are limited to one a day |
| Trails, huts, peaks | [OpenStreetMap](https://www.openstreetmap.org/copyright) | ODbL 1.0; the generated `data/osm/*.json` files are under ODbL too |
| Trail downloads | [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) | Fair use; we send about 17 queries a week |
| Terrain | [Mapterhorn](https://mapterhorn.com/faq), tiles.mapterhorn.com | Free, also offline; no rate limit today. [Full list of sources](https://mapterhorn.com/attribution), linked on the map |
| Ski resorts (names, heights) | [OpenSkiData](https://openskidata.org/) by OpenSkiMap.org | ODbL 1.0; our short copy `data/resorts.json` is under ODbL too. Credit OpenStreetMap, Skimap.org, Who's On First and Mapterhorn. At most one automatic download a day; we do one a week |
| Place search | GeoNames through Open-Meteo | CC BY 4.0 |
| Not used: Apple Maps | [MapKit JS](https://developer.apple.com/maps/web/) | Needs a paid Apple Developer membership, and its terms don't allow map data to be stored for offline use |
| Map engine | MapLibre GL JS 4.7.1 | BSD 3-Clause, `site/vendor/maplibre-LICENSE.txt` |
