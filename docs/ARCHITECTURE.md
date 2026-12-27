# Architecture

## Now
```
apps/web               React, Vite, MapLibre. Static files, service worker, IndexedDB
packages/weather-core  No UI. Providers, PAGASA readers, NOAH lookup, news, retry and circuit breaker
services/relay         Cloudflare Worker: /api/alerts, bulletins, news, noah, forecast, notify
wrangler.jsonc         Deploys the app and relay together
```
**Relay.** Fetches a fixed list of PAGASA addresses only; it cannot be used to fetch anything else. Drops test, cancelled and replaced alerts. If PAGASA is down it returns the last good copy with its real time, and the app marks it as old.

**Matching.** The alert list is the same for everyone. The device checks which polygons contain the place, so the relay never learns where a user is.

**Hazards.** The device reads zoom-14 map squares and checks the exact pin locally, plus the highest level within about 1 km.

**Honesty rules.** A relay failure, an unreadable alert or an unrecognised page is shown as "could not check", never as "no warnings".

**Adding a forecast provider:** implement `ForecastProvider` in `weather-core` and return the `Forecast` shape with its `DatasetMeta`. Screens do not change.

**Navigation** uses the address hash, so Back works in browsers and should in instApped.

## Notifications
- **While iHANDA is open:** each new alert for the place, each heavy rainfall warning naming its province, and each new cyclone bulletin is announced once.
- **When closed, on Android:** instApped's background checker reads `/api/notify` about every hour. Without a place it announces cyclone bulletins only. With `?lat=&lon=` it announces alerts covering that place and heavy rainfall warnings naming its province. Rainfall advisories do not notify. For that, the app must be built with an instApped version that has `CastelApp.setFeedQuery` and `feedChecksEnabled`.
- An hourly check is too slow for fast-moving warnings. True push needs Firebase.

## Next
2. Proxy the paid Open-Meteo plan through the relay so its key stays private.
3. Host the NOAH map file on Cloudflare R2.

## Later: processing server (Phase 4)
Python (Satpy, xarray, rasterio, pySTEPS) for Himawari, GK2A and radar. Too heavy for Workers. Nowcasting depends on a **radar data agreement**; without it there is no honest minute-by-minute rain prediction.

## Known limits
- Background monitoring, widgets and push need native Kotlin code beyond the instApped wrapper.
- `npm audit` reports 4 moderate issues in `workbox-build` dependencies. They run only while building and are not in the shipped app.
