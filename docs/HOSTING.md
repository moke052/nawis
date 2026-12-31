# Running your own copy

## Put it online (free)

1. Fork this repository and keep the fork public.
2. **Settings → Pages → Source: GitHub Actions**.
3. Open **Actions**, allow workflows if GitHub asks, then **Update Nawis → Run workflow**. It takes about 8 minutes.
4. Your copy is at `https://YOUR-NAME.github.io/nawis/`.

After that it updates at 04:17, 10:17, 16:17 and 20:17 UTC, and whenever you change the code. GitHub can start scheduled runs late.

## Powder and wind alerts (optional)

1. Invent a hard-to-guess topic name, for example `nawis-` plus random letters. Anyone who knows the name can read it and post to it.
2. **Settings → Secrets and variables → Actions → New repository secret**: name `NTFY_TOPIC`, value your topic.
3. Install the free **ntfy** app and subscribe to the same topic.

Alerts go out for 15 cm or more of new snow, or gusts of 90 km/h or more, within 3 days.

## Tests

The tests need Python with Playwright, NumPy and Pillow, plus Node 22. They use simulated weather, which you create first:

```
MOCK=1 FAST=1 SITE_URL=https://site.test/nawis node --import ./test/mock.mjs scripts/fetch-data.mjs
node test/rules.mjs
node test/fuzz.mjs
pip install mapbox-vector-tile   # once, for the stand-in map
python3 test/browser.py
python3 test/stress.py
xvfb-run -a dbus-run-session -- python3 test/webkit.py   # Safari's engine; first: apt-get install webkit2gtk-driver xvfb dbus-x11
```

Afterwards delete `latest.json`, `grid.json` and `osm/` from `site/data`, so simulated weather can't be mistaken for real.

## Before charging money

Open-Meteo's free service is for non-commercial use only, so an app that earns anything needs a paid plan. Contact OpenTopoMap before using its tiles in a bigger project. See [DATA-SOURCES.md](../DATA-SOURCES.md).
