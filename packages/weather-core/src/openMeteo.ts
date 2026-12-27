import type { AirQuality, Coordinates, Day, Forecast, ForecastProvider, Hour } from './types';
import { ProviderError, type ResilientClient } from './resilience';

const H = 3_600_000;
const HOURLY = ['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'dew_point_2m', 'precipitation', 'precipitation_probability', 'weather_code', 'cloud_cover', 'pressure_msl', 'visibility', 'uv_index', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'is_day'];
const CURRENT = ['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'precipitation', 'weather_code', 'cloud_cover', 'pressure_msl', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'is_day'];
const DAILY = ['weather_code', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_sum', 'precipitation_probability_max', 'wind_speed_10m_max', 'wind_gusts_10m_max', 'uv_index_max', 'sunrise', 'sunset'];

type Raw = Record<string, unknown>;
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const ms = (v: unknown): number | null => { const n = num(v); return n === null ? null : n * 1000; };

/** About 1.1 km. Finer than the forecast grid needs, coarser than a home address. */
export const roundCoord = (n: number) => Math.round(n * 100) / 100;

function table(raw: Raw, key: string) {
  const t = raw[key] as Raw | undefined;
  const time = t?.time;
  if (!t || !Array.isArray(time) || time.length === 0) throw new ProviderError('bad-data', `The reply had no ${key} data.`);
  for (let i = 1; i < time.length; i++) if (!(time[i] > time[i - 1])) throw new ProviderError('bad-data', `The ${key} timestamps are out of order.`);
  return { time: time as number[], at: (name: string, i: number) => num((t[name] as unknown[] | undefined)?.[i]) };
}

export function parseForecast(raw: Raw, at: Coordinates, retrievedAt: number): Forecast {
  const c = raw.current as Raw | undefined;
  const cTime = ms(c?.time);
  if (!c || cTime === null) throw new ProviderError('bad-data', 'The reply had no current conditions.');
  const h = table(raw, 'hourly');
  const d = table(raw, 'daily');
  const hours: Hour[] = h.time.map((t, i) => ({
    time: t * 1000,
    temperature: h.at('temperature_2m', i), apparent: h.at('apparent_temperature', i), humidity: h.at('relative_humidity_2m', i),
    dewPoint: h.at('dew_point_2m', i),
    // Open-Meteo reports rain for the hour BEFORE each timestamp. Shift so it covers the hour that follows.
    rain: h.at('precipitation', i + 1), rainChance: h.at('precipitation_probability', i + 1),
    code: h.at('weather_code', i), cloud: h.at('cloud_cover', i), pressure: h.at('pressure_msl', i),
    visibility: h.at('visibility', i), uv: h.at('uv_index', i), windSpeed: h.at('wind_speed_10m', i),
    windDirection: h.at('wind_direction_10m', i), windGust: h.at('wind_gusts_10m', i), isDay: h.at('is_day', i) !== 0,
  }));
  const days: Day[] = d.time.map((t, i) => ({
    time: t * 1000, code: d.at('weather_code', i), max: d.at('temperature_2m_max', i), min: d.at('temperature_2m_min', i),
    rain: d.at('precipitation_sum', i), rainChance: d.at('precipitation_probability_max', i),
    windMax: d.at('wind_speed_10m_max', i), gustMax: d.at('wind_gusts_10m_max', i), uvMax: d.at('uv_index_max', i),
    sunrise: ms(d.at('sunrise', i)), sunset: ms(d.at('sunset', i)),
  }));
  return {
    meta: {
      source: 'Open-Meteo', kind: 'forecast-model', retrievedAt, issuedAt: null,
      validFrom: hours[0]!.time, validTo: hours.at(-1)!.time + H,
      resolution: 'Model grid, several kilometres or coarser depending on the model',
      attribution: 'Weather data by Open-Meteo.com', licence: 'CC BY 4.0 (data); free API is non-commercial only',
    },
    at,
    current: {
      time: cTime, temperature: num(c.temperature_2m), apparent: num(c.apparent_temperature), humidity: num(c.relative_humidity_2m),
      rain: num(c.precipitation), code: num(c.weather_code), cloud: num(c.cloud_cover), pressure: num(c.pressure_msl),
      windSpeed: num(c.wind_speed_10m), windDirection: num(c.wind_direction_10m), windGust: num(c.wind_gusts_10m), isDay: c.is_day !== 0,
    },
    hours, days,
  };
}

const query = (o: Record<string, string | number>) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
const COMMON = { timezone: 'Asia/Manila', timeformat: 'unixtime' };

export function openMeteo(client: ResilientClient, baseUrl: string, now = Date.now): ForecastProvider {
  return {
    id: 'open-meteo', name: 'Open-Meteo',
    fetchForecast(at, { days, signal }) {
      const p = { lat: roundCoord(at.lat), lon: roundCoord(at.lon) };
      const url = `${baseUrl}?${query({ latitude: p.lat, longitude: p.lon, current: CURRENT.join(), hourly: HOURLY.join(), daily: DAILY.join(), forecast_days: days, ...COMMON })}`;
      return client.request(url, async (r) => parseForecast(await r.json(), p, now()), signal);
    },
  };
}

export function fetchAirQuality(client: ResilientClient, baseUrl: string, at: Coordinates, now = Date.now): Promise<AirQuality> {
  const url = `${baseUrl}?${query({ latitude: roundCoord(at.lat), longitude: roundCoord(at.lon), current: 'us_aqi,pm2_5,pm10', ...COMMON })}`;
  return client.request(url, async (r) => {
    const c = ((await r.json()) as Raw).current as Raw | undefined;
    const time = ms(c?.time);
    if (!c || time === null) throw new ProviderError('bad-data', 'The reply had no air quality data.');
    return {
      meta: { source: 'CAMS via Open-Meteo', kind: 'forecast-model' as const, retrievedAt: now(), issuedAt: null, validFrom: time, validTo: time + H, resolution: 'Coarse global grid (tens of kilometres)', attribution: 'Open-Meteo.com, Copernicus Atmosphere Monitoring Service', licence: 'CC BY 4.0' },
      time, usAqi: num(c.us_aqi), pm25: num(c.pm2_5), pm10: num(c.pm10),
    };
  });
}

export interface AreaPoint { distanceKm: number; bearing: number; at: Coordinates; rain: (number | null)[]; chance: (number | null)[] }
export interface AreaRain { source: 'Open-Meteo' | 'MET Norway'; retrievedAt: number; times: number[]; points: AreaPoint[] }

export function offset(from: Coordinates, km: number, bearing: number): Coordinates {
  const R = 6371, d = km / R, b = (bearing * Math.PI) / 180, la = (from.lat * Math.PI) / 180, lo = (from.lon * Math.PI) / 180;
  const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
  const lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
  return { lat: (la2 * 180) / Math.PI, lon: (lo2 * 180) / Math.PI };
}

/** Samples the forecast model at the centre and in eight directions at three distances. */
export function fetchAreaRain(client: ResilientClient, baseUrl: string, centre: Coordinates, radiusKm: number, now = Date.now): Promise<AreaRain> {
  const spec = [{ distanceKm: 0, bearing: 0 }];
  for (const f of [1 / 3, 2 / 3, 1]) for (let b = 0; b < 360; b += 45) spec.push({ distanceKm: radiusKm * f, bearing: b });
  const pts = spec.map((s) => ({ ...s, at: offset(centre, s.distanceKm, s.bearing) }));
  const url = `${baseUrl}?${query({ latitude: pts.map((p) => roundCoord(p.at.lat)).join(), longitude: pts.map((p) => roundCoord(p.at.lon)).join(), hourly: 'precipitation,precipitation_probability', forecast_hours: 8, ...COMMON })}`;
  return client.request(url, async (r) => {
    const list = (await r.json()) as Raw[];
    if (!Array.isArray(list) || list.length !== pts.length) throw new ProviderError('bad-data', 'The reply did not cover every point.');
    const tables = list.map((x) => table(x, 'hourly'));
    const n = tables[0]!.time.length - 1;
    const idx = Array.from({ length: n }, (_, i) => i);
    return {
      source: 'Open-Meteo', retrievedAt: now(), times: idx.map((i) => tables[0]!.time[i]! * 1000),
      points: pts.map((p, k) => ({ ...p, rain: idx.map((i) => tables[k]!.at('precipitation', i + 1)), chance: idx.map((i) => tables[k]!.at('precipitation_probability', i + 1)) })),
    };
  });
}
