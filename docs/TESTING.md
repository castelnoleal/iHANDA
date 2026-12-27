# Test report, 27 December 2026

| What | Result |
|---|---|
| Type checks | Pass |
| Unit tests | 72 of 59 pass |
| Browser tests, desktop Chromium at phone size | 44 of 34 pass |
| Automated accessibility (axe), 9 screens in 4 themes (map not included) | No violations |
| Relay started in Cloudflare's local runtime | Starts, serves the app, refuses unknown requests |
| Sideways scroll at 320 and 390 px, same screens | None |

Browser tests use **invented data** in place of every provider (`apps/web/e2e/mock.ts`).

## Not tested
- Notifications on a physical phone
- A real issued cyclone bulletin or heavy rainfall warning
- Any physical phone, instApped APK, cold start, device restart, battery, low storage or slow network
- Forecast accuracy against past weather
