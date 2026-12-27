# Test report, 27 December 2026

| What | Result |
|---|---|
| Type checks | Pass |
| Unit tests | 31 of 31 pass |
| Browser tests, desktop Chromium at phone size | 22 of 22 pass |
| Automated accessibility (axe), 7 screens in 4 themes (map not included) | No violations |
| Sideways scroll at 320 and 390 px, same screens | None |

Browser tests use **invented data** in place of every provider (`apps/web/e2e/mock.ts`).

## Not tested
- Live replies from Open-Meteo, NASA GIBS or OpenFreeMap
- Any physical phone, instApped APK, cold start, device restart, battery, low storage or slow network
- Forecast accuracy against past weather
