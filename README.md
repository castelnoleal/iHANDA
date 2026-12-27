# iHANDA
**Intelligent Hazard Assessment, Nowcasting, Detection and Alerts**

A Philippine weather and hazard app. Type any place, or use GPS, to see its PAGASA alerts, Project NOAH hazard levels, forecast and local news.

## Put it online (needed for PAGASA alerts)
PAGASA's feed cannot be read by an app directly, so a small relay reads it. One Cloudflare Worker serves both the app and the relay.

1. Put this repository on GitHub.
2. In Cloudflare: Workers & Pages > Create > import the repository.
3. Leave the build command empty. Set the deploy command to `npx wrangler deploy`.
4. Open the address Cloudflare gives you, then **More > Data sources and status** and check each source.

No keys, database or paid storage are used. The relay reads PAGASA at most about once every 5 minutes per Cloudflare location.

## Android with instApped
- **From the web address (simplest):** give instApped the Cloudflare address. Alerts work with no setup.
- **From a ZIP:** open `config.json` in the build, set `"relay": "https://your-address"`, then zip the contents of `apps/web/dist`. Without this, everything works except PAGASA alerts.

**Notifications in instApped:** turn on page notifications and update alerts, set the update feed address to `https://ihanda.nolealtohka.workers.dev/api/notify`, and check every 1 hour.

Turn on location in instApped if you want the GPS button. The app works without it.

## Develop
```
npm ci
npm run dev
npm run check      # types, unit tests, build, browser tests
```
Browser tests need Chromium: `npx playwright install chromium`, or set `CHROME=/path/to/chrome`.
Name and description live in `apps/web/app.config.json`.

See `docs/` for data sources and licences, architecture, status and test results.
