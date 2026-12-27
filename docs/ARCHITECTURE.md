# Architecture

## Now
```
apps/web               React, Vite, MapLibre. Static files, service worker, IndexedDB
packages/weather-core  No UI. Types, provider adapters, retry and circuit breaker, heat index, rain outlook, places
scripts                Place data, icons, preview screenshots
```
There is no backend. The device calls providers directly with coordinates rounded to 0.01 degrees. Folders for later services are added when they contain working code.

**Adding a forecast provider:** implement `ForecastProvider` in `weather-core` and return the `Forecast` shape with its `DatasetMeta`. Screens do not change.

**Navigation** uses the address hash, so Back works in browsers and should in instApped.

## Next: one small backend (Phases 2 and 3)
Cloudflare Worker + D1 + KV, on a schedule:
1. Read the PAGASA CAP feed, validate, store the original text, severity and expiry, serve it over HTTPS.
2. Proxy the paid Open-Meteo plan so the key stays private, with shared caching to cut calls.
3. Send push notifications.

## Later: processing server (Phase 4)
Python (Satpy, xarray, rasterio, pySTEPS) for Himawari, GK2A and radar. Too heavy for Workers. Nowcasting depends on a **radar data agreement**; without it there is no honest minute-by-minute rain prediction.

## Known limits
- Background monitoring, widgets and push need native Kotlin code beyond the instApped wrapper.
- `npm audit` reports 4 moderate issues in `workbox-build` dependencies. They run only while building and are not in the shipped app.
