/** Backup forecast: MET Norway Locationforecast 2.0. Read through the relay, which identifies the app and caches as MET Norway asks. */
import { getTimes } from 'suncalc';
import type { Coordinates, Day, Forecast, ForecastProvider, Hour } from './types';
import { ProviderError, type ResilientClient } from './resilience';
import { offset, roundCoord, type AreaRain } from './openMeteo';
const H = 3_600_000, D = 24 * H, MNL = 8 * H;
type Raw = Record<string, unknown>;
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** MET Norway symbol name to the WMO code the rest of the app uses. */
export function symbolCode(s: unknown): number | null {
  if (typeof s !== 'string' || !s) return null;
  const n = s.replace(/_(day|night|polartwilight)$/, '');
  if (n.includes('thunder')) return 95;
  if (/snow|sleet/.test(n)) return 71;
  if (n.includes('showers')) return n.startsWith('light') ? 80 : n.startsWith('heavy') ? 82 : 81;
  if (n.includes('rain')) return n.startsWith('light') ? 61 : n.startsWith('heavy') ? 65 : 63;
  return ({ clearsky: 0, fair: 1, partlycloudy: 2, cloudy: 3, fog: 45 } as Record<string, number>)[n] ?? null;
}

export function parseMetNo(raw: Raw, at: Coordinates, retrievedAt: number): Forecast {
  const props = raw.properties as { meta?: { updated_at?: string }; timeseries?: { time: string; data: Record<string, { details?: Raw; summary?: Raw }> }[] } | undefined;
  const ts = (props?.timeseries ?? []).map((x) => ({ t: Date.parse(x.time), i: x.data?.instant?.details ?? {}, h1: x.data?.next_1_hours, h6: x.data?.next_6_hours }));
  if (ts.length < 24 || ts.some((x, i) => !Number.isFinite(x.t) || (i > 0 && x.t <= ts[i - 1]!.t))) throw new ProviderError('bad-data', 'The backup forecast was incomplete.');
  const sun = (day: number) => { const s = getTimes(new Date(day + D / 2), at.lat, at.lon); return { rise: s.sunrise?.getTime() ?? null, set: s.sunset?.getTime() ?? null }; };
  const dayOf = (t: number) => Math.floor((t + MNL) / D) * D - MNL;
  const kmh = (v: unknown) => { const n = num(v); return n === null ? null : n * 3.6; };
  const hours: Hour[] = ts.filter((x) => x.h1).map((x) => {
    const s = sun(dayOf(x.t));
    return {
      time: x.t, temperature: num(x.i.air_temperature), apparent: null, humidity: num(x.i.relative_humidity), dewPoint: num(x.i.dew_point_temperature),
      rain: num(x.h1!.details?.precipitation_amount), rainChance: num(x.h1!.details?.probability_of_precipitation), code: symbolCode(x.h1!.summary?.symbol_code),
      cloud: num(x.i.cloud_area_fraction), pressure: num(x.i.air_pressure_at_sea_level), visibility: null, uv: num(x.i.ultraviolet_index_clear_sky),
      windSpeed: kmh(x.i.wind_speed), windDirection: num(x.i.wind_from_direction), windGust: kmh(x.i.wind_speed_of_gust),
      isDay: s.rise !== null && s.set !== null ? x.t >= s.rise && x.t < s.set : true,
    };
  });
  if (hours.length < 12) throw new ProviderError('bad-data', 'The backup forecast had no hourly values.');
  const groups = new Map<number, typeof ts>();
  for (const x of ts) { const d = dayOf(x.t); groups.set(d, [...(groups.get(d) ?? []), x]); }
  const pick = (v: (number | null)[], f: (...n: number[]) => number) => { const n = v.filter((x) => x !== null); return n.length ? f(...n) : null; };
  const last = ts.at(-1)!.t;
  const days: Day[] = [...groups].filter(([d], i) => i === 0 || last >= d + 18 * H).map(([d, xs]) => {
    const s = sun(d), rains = xs.map((x) => num((x.h1 ?? x.h6)?.details?.precipitation_amount));
    return {
      time: d, code: pick(xs.map((x) => symbolCode((x.h1 ?? x.h6)?.summary?.symbol_code)), Math.max),
      max: pick(xs.flatMap((x) => [num(x.i.air_temperature), x.h1 ? null : num(x.h6?.details?.air_temperature_max)]), Math.max),
      min: pick(xs.flatMap((x) => [num(x.i.air_temperature), x.h1 ? null : num(x.h6?.details?.air_temperature_min)]), Math.min),
      rain: rains.some((r) => r !== null) ? rains.reduce<number>((a, r) => a + (r ?? 0), 0) : null, rainChance: null,
      windMax: pick(xs.map((x) => kmh(x.i.wind_speed)), Math.max), gustMax: pick(xs.map((x) => kmh(x.i.wind_speed_of_gust)), Math.max),
      uvMax: pick(xs.map((x) => num(x.i.ultraviolet_index_clear_sky)), Math.max), sunrise: s.rise, sunset: s.set,
    };
  });
  const now = [...hours].reverse().find((h) => h.time <= Date.now()) ?? hours[0]!;
  const issued = Date.parse(props?.meta?.updated_at ?? '');
  return {
    meta: { source: 'MET Norway', kind: 'forecast-model', retrievedAt, issuedAt: Number.isFinite(issued) ? issued : null, validFrom: hours[0]!.time, validTo: hours.at(-1)!.time + H, resolution: 'Global model, coarse outside the Nordic countries', attribution: 'Backup forecast by MET Norway', licence: 'CC BY 4.0' },
    at, hours, days,
    current: { time: now.time, temperature: now.temperature, apparent: null, humidity: now.humidity, rain: now.rain, code: now.code, cloud: now.cloud, pressure: now.pressure, windSpeed: now.windSpeed, windDirection: now.windDirection, windGust: now.windGust, isDay: now.isDay },
  };
}
export function metNorway(client: ResilientClient, base: () => Promise<string>, now = Date.now): ForecastProvider {
  return {
    id: 'met-norway', name: 'MET Norway',
    async fetchForecast(at, { signal }) {
      const p = { lat: roundCoord(at.lat), lon: roundCoord(at.lon) };
      return client.request(`${await base()}/api/forecast?lat=${p.lat}&lon=${p.lon}`, async (r) => {
        const j = (await r.json()) as { fetchedAt?: number; f?: Raw };
        if (typeof j?.fetchedAt !== 'number' || !j.f) throw new ProviderError('bad-data', 'The backup forecast relay gave an unexpected reply.');
        return parseMetNo(j.f, p, Math.min(j.fetchedAt, now()));
      }, signal);
    },
  };
}

/** Backup for the area check: 17 points, so MET Norway is asked for as little as possible. */
export const AREA_SPEC = [{ f: 0, bearing: 0 }, ...[0, 90, 180, 270].map((bearing) => ({ f: 1 / 3, bearing })), ...[45, 135, 225, 315].map((bearing) => ({ f: 2 / 3, bearing })), ...[0, 45, 90, 135, 180, 225, 270, 315].map((bearing) => ({ f: 1, bearing }))];
export interface AreaReply { fetchedAt: number; times: number[]; rain: (number | null)[][] }
/** Hourly rain as [start, mm] pairs, all the relay keeps of a full reply. */
export function rainHours(raw: Raw): [number, number][] {
  const ts = (raw.properties as { timeseries?: { time: string; data: { next_1_hours?: { details?: Raw } } }[] } | undefined)?.timeseries;
  if (!ts?.length) throw new ProviderError('bad-data', 'The backup forecast was incomplete.');
  return ts.slice(0, 16).flatMap((x) => { const mm = num(x.data.next_1_hours?.details?.precipitation_amount), t = Date.parse(x.time); return mm === null || !Number.isFinite(t) ? [] : [[t, mm] as [number, number]]; });
}
export async function fetchBackupArea(client: ResilientClient, base: () => Promise<string>, centre: Coordinates, radiusKm: number): Promise<AreaRain> {
  return client.request(`${await base()}/api/area?lat=${roundCoord(centre.lat)}&lon=${roundCoord(centre.lon)}&radius=${radiusKm}`, async (r) => {
    const j = (await r.json()) as AreaReply;
    if (typeof j?.fetchedAt !== 'number' || !Array.isArray(j.times) || j.rain?.length !== AREA_SPEC.length) throw new ProviderError('bad-data', 'The backup rain check gave an unexpected reply.');
    return { source: 'MET Norway', retrievedAt: j.fetchedAt, times: j.times, points: AREA_SPEC.map((s, i) => ({ distanceKm: radiusKm * s.f, bearing: s.bearing, at: offset(centre, radiusKm * s.f, s.bearing), rain: j.rain[i]!, chance: j.times.map(() => null) })) };
  });
}
