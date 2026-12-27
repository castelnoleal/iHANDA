# Data source inventory and licensing

Checked 27 December 2026. "Read" means the provider's page or feed was read. Nothing here has been called live from the finished app yet; the build environment could not reach these hosts. Open **More > Data sources and status** on a device for the first live check. This is not legal advice.

## In use
| Source | Used for | Access | Commercial use | Limits | Credit | Update and coverage |
|---|---|---|---|---|---|---|
| [Open-Meteo](https://open-meteo.com/en/terms) | Forecast, area rain | No key. Read | **No on the free service.** Paid plan or self-hosting needed. Data itself is CC BY 4.0 | Under 10,000 calls a day, 5,000 an hour, 600 a minute. Large requests may count as several calls | Required | Global models. "Current" is 15-minute model data, **not** station readings |
| Copernicus CAMS via Open-Meteo | Air quality | No key | Same as above | Same quota | Required | Coarse global model |
| Himawari via [NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/access-basics/) | Infrared cloud | No key. A Himawari infrared folder was seen in search results; the exact layer name, zoom set and time-lookup address are **untested** | Check NASA's current usage page | Not found | JMA and NASA EOSDIS GIBS | About every 10 min, with delay; about 2 km |
| [OpenFreeMap](https://openfreemap.org) | Base map | No key. Read | Yes | No request limit stated; no bulk collection; as-is, no guarantee | OpenMapTiles, OpenStreetMap | Global |
| GeoNames via `cities.json` | Place names, bundled offline | Bundled | Yes, CC BY 4.0 | None | Required | 4,546 Philippine places. Not a complete barangay list |

## Philippine official sources (not connected)
| Source | Finding | Needed next |
|---|---|---|
| PAGASA CAP alert feed `http://publicalert.pagasa.dost.gov.ph/feeds/` | **Public and active.** Atom feed; newest entry seen was 13 Dec 2026 (GFA for Caraga), linking to CAP files on `src.panahon.gov.ph`. No licence or terms in the feed. Listed as a plain HTTP address, which a secure web app cannot read directly | Written confirmation of reuse from PAGASA, then a server-side reader. Confirm which warning types it carries |
| PAGASA PANaHON (stations, radar, lightning) | Public website. No public developer API or terms found | Data agreement with PAGASA. Do not scrape |
| PAGASA climate data | Request form with signed terms; data limited to the stated purpose; fees may apply | Request, with commercial purpose stated |
| HazardHunterPH / GeoRiskPH | Public website with a disclaimer and terms. No open developer API found | Partnership request; PHIVOLCS leads the project, MGB handles flood and landslide data |
| PhilSA Diwata-2 | Open imagery announced as CC BY-SA 4.0. Occasional Earth photos, **not** live weather | Later, for post-disaster views |

## Candidates
| Source | Finding |
|---|---|
| RainViewer | **Unsuitable.** Personal and educational use only; satellite and forecast frames ended January 2026; max zoom 7 |
| Himawari-9 on AWS (NOAA) | Free and open, credit requested, 10 min full disk. Best base for our own imagery. Files can exceed 100 MB, so it needs a processing server |
| GK2A on AWS (NOAA) | Open, 10 min full disk. Good backup to Himawari |
| NASA GPM IMERG, NOAA GFS, ECMWF open data, Copernicus | Not yet audited in detail |

## Rules in the code
- A model value is never labelled as an observation. No issue time is shown because the provider does not send one.
- Missing values stay missing and show as a dash.
- A satellite picture is drawn only after its time is confirmed.
- Forecasts older than 3 hours are marked. Forecasts that no longer cover the present are withheld.
