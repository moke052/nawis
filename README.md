# Nawis

*Nawis* is Polish for a snow cornice.

Snow, avalanche and touring conditions for skiers. A web app for iPhone and Android that keeps working without signal.

## Put it online (free, once)

1. On github.com create a **public** repository called `nawis`.
2. Upload everything in this folder, including the hidden `.github` folder. If the browser skips it, choose **Add file → Create new file**, name it `.github/workflows/update.yml` and paste the contents.
3. **Settings → Pages → Source: GitHub Actions**.
4. **Actions → Update Nawis → Run workflow**. The first run takes about 5 minutes.
5. The app is at `https://YOUR-NAME.github.io/nawis/`. Send that link to friends.

iPhone: open it in Safari, then Share → Add to Home Screen. Android: menu → Install app.

## Powder and wind alerts (optional)

1. Invent a hard-to-guess topic name, for example `nawis-` plus random letters. Anyone who knows the name can read it and post to it.
2. **Settings → Secrets and variables → Actions → New secret**: name `NTFY_TOPIC`, value your topic.
3. Friends install the free **ntfy** app and subscribe to the same topic.

Alerts go out for 15 cm or more of new snow, or gusts of 90 km/h or more, within 3 days.

## How it works

- The app runs on each person's own phone. There are no accounts, no tracking and no server of ours. GitHub only hands out the files.

- Four times a day GitHub runs `scripts/fetch-data.mjs`, which saves one small forecast file for everyone.
- If a source fails, the old copy stays with its original time. When the shared forecast is over 12 hours old, each phone fetches its own.
- `site/js/core.js` holds the places and all the snow rules. Edit `PLACES` there to add spots for everyone.

## Before charging money

Open-Meteo's free service is for non-commercial use only; a paid plan is needed once the app earns anything. Contact OpenTopoMap before using its tiles in a bigger project.

## Contributing

Open an issue or a pull request. Good first ones: a new place in `PLACES`, a better translation, or a snow rule that didn't match what you saw outside.
For a new place, look up its exact avalanche region at regions.avalanches.org; a wrong region shows the wrong danger level.

## Safety

Nawis is a planning aid with no warranty. It doesn't replace the official avalanche bulletin, training or your own judgement.

## Licence

Copyright (C) 2026 Nawis contributors. The code is free software under the GNU General Public License, version 3 or later (see `LICENSE`): you may use, change and share it, and if you distribute a changed version you must share its source under the same licence. It comes with no warranty. The data is not ours and keeps its own terms; see `DATA-SOURCES.md`.

## Tests

`python3 test/browser.py` uses simulated weather. Create it first with `FAST=1 MOCK=1 SITE_URL=https://site.test/x node --import ./test/mock.mjs scripts/fetch-data.mjs`, and delete `site/data` afterwards.
