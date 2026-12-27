# Data source inventory and licensing

Checked 27 December 2026. "Read" means the provider's page or feed was read, sometimes from a stored copy. First live check, 27 December 2026: PAGASA and air quality worked. Direct reads of the NOAH map file and GDELT failed, and Open-Meteo refused a shared internet address, which is why 0.3 uses the relay and a backup forecast. This is not legal advice.

## In use
| Source | Used for | Access | Commercial use | Limits | Credit | Update and coverage |
|---|---|---|---|---|---|---|
| [Open-Meteo](https://open-meteo.com/en/terms) | Forecast, area rain | No key. Read | **No on the free service.** Paid plan or self-hosting needed. Data itself is CC BY 4.0 | Under 10,000 calls a day, 5,000 an hour, 600 a minute. Large requests may count as several calls | Required | Global models. "Current" is 15-minute model data, **not** station readings |
| Copernicus CAMS via Open-Meteo | Air quality | No key | Same as above | Same quota | Required | Coarse global model |
| Himawari via [NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/access-basics/) | Infrared cloud | No key. A Himawari infrared folder was seen in search results; the exact layer name, zoom set and time-lookup address are **untested** | Check NASA's current usage page | Not found | JMA and NASA EOSDIS GIBS | About every 10 min, with delay; about 2 km |
| [OpenFreeMap](https://openfreemap.org) | Base map | No key. Read | Yes | No request limit stated; no bulk collection; as-is, no guarantee | OpenMapTiles, OpenStreetMap | Global |
| GeoNames via `cities.json` | Place names, bundled offline | Bundled | Yes, CC BY 4.0 | None | Required | 4,546 Philippine places. Not a complete barangay list |

## Philippine sources in use (added in 0.2)
| Source | Used for | How it is read | Licence and terms | Limits to know |
|---|---|---|---|---|
| PAGASA CAP feed `http://publicalert.pagasa.dost.gov.ph/feeds/` and its `.cap` files | Alerts matched to a place by map polygon | Relay, shared copy for 5 min | Public feed, no terms stated. Philippine law (RA 8293, Sec. 176): no copyright in government works, but **prior approval is needed to exploit them for profit** | On 26 Dec 2026 every entry was "GFA", which appears to mean general flood advisory. Do not assume other warnings arrive here |
| PAGASA web pages: cyclone bulletin, weather advisory, regional forecast, daily weather | Cyclone status, rainfall and thunderstorm notices, synopsis | Relay, shared copy for 5 min. Text is shown as written | Same | Read as text. If PAGASA changes its layout the app says it could not read it. A real rainfall advisory was read on 27 December 2026. The format of an issued cyclone bulletin or heavy rainfall warning has **not been seen live** |
| [Project NOAH hazard maps](https://huggingface.co/datasets/bettergovph/project-noah-hazard-maps) | Flood 5, 25, 100-year; landslide; debris flow; storm surge 1 to 4 | App reads small pieces of a 4.8 GB map file hosted by BetterGov.ph on Hugging Face, passed through the relay and cached | ODbL. Commercial use allowed with credit; changed databases must stay ODbL | Static scenarios, not live. No 100-year flood map for Tawi-Tawi. Depends on Hugging Face hosting; copy to Cloudflare R2 before heavy use |
| News: RSS from Philstar, Inquirer, Rappler, GMA, MindaNews, PIA, plus [GDELT](https://www.gdeltproject.org/) | Headlines with links to the publisher | Relay, shared copy for 15 min. The phone picks out local stories | Headline and link only. Check each publisher's terms before earning money from the app | A source that fails is skipped. Keyword matching, so some stories will be off-topic |
| [MET Norway](https://api.met.no/) Locationforecast 2.0 | Backup when Open-Meteo is busy or down | Relay, 3-hour cache as MET Norway asks | CC BY 4.0, commercial use allowed with credit | No rain chance, visibility or "feels like" for the Philippines |

Project NOAH's live sensor data is not included: no public feed for it was found.

## Philippine sources not connected
| Source | Finding |
|---|---|
| PANaHON radar, lightning, stations | Public website; no public developer access found |
| HazardHunterPH / GeoRiskPH | Public website; no open developer access found. Linked from the app |
| PhilSA Diwata-2 | Occasional Earth photos, not live weather |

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

## Added in 0.4

- **Satellite loop.** Seven Himawari infrared pictures, 30 minutes apart, from NASA GIBS (WMS on Home, tiles on the map). Only times that GIBS lists are requested. Each picture shows its own time.
- **PANaHON.** PAGASA's live map is shown in a frame as PAGASA publishes it. The app's owner states that PAGASA places no restriction on embedding it. The relay reads the page's own embedding headers, and the app shows satellite pictures instead if they say no.
- **News reader.** Shows the summary each publisher puts in its own feed. The full page opens inside the app only when that publisher's headers allow embedding. Full text is never copied.
- **Suggestions and backdrop.** Plain rules on forecast values in `suggest.ts`. They are not official advice.
