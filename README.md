# Weather platform (working title: Weather PH)

A Philippine weather app. This is **Phase 1**: forecasts, saved places, map, offline use, installable web app.
See `docs/ROADMAP.md` for what is and is not built.

## Run
```
npm ci
npm run dev        # local development
npm run check      # types, unit tests, build, browser tests
```
Browser tests need Chromium: `npx playwright install chromium`, or set `CHROME=/path/to/chrome`.

## Rename the app
Edit `apps/web/app.config.json`. Replace `apps/web/public/icon.svg`, then run `npm run icons`.

## Deploy
`npm run build` writes a static site to `apps/web/dist`. All paths are relative, so it works at any URL.

- **Cloudflare Pages:** build command `npm run build`, output folder `apps/web/dist`, Node 22.
- **instApped:** zip the *contents* of `apps/web/dist` (index.html at the top level), upload it, and turn on **location**. The build was checked against instApped's source (secure asset origin, `.mjs`, Back through history). It has not been installed on a phone yet.

## Before charging money or showing ads
Open-Meteo's free service is for non-commercial use only. Get a paid plan or self-host first. Keep any key on a server and point `VITE_FORECAST_URL` at it. See `docs/DATA_SOURCES.md`.
