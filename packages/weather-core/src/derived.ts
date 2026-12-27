import type { Forecast, Hour } from './types';
const H = 3_600_000;

/** NWS Rothfusz regression with its adjustments. Input and output in °C. */
export function heatIndex(tC: number | null, rh: number | null): number | null {
  if (tC === null || rh === null) return null;
  const T = tC * 1.8 + 32;
  const simple = 0.5 * (T + 61 + (T - 68) * 1.2 + rh * 0.094);
  let hi = (simple + T) / 2;
  if (hi >= 80) {
    hi = -42.379 + 2.04901523 * T + 10.14333127 * rh - 0.22475541 * T * rh - 0.00683783 * T * T - 0.05481717 * rh * rh + 0.00122874 * T * T * rh + 0.00085282 * T * rh * rh - 0.00000199 * T * T * rh * rh;
    if (rh < 13 && T >= 80 && T <= 112) hi -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(T - 95)) / 17);
    else if (rh > 85 && T >= 80 && T <= 87) hi += ((rh - 85) / 10) * ((87 - T) / 5);
  }
  return (hi - 32) / 1.8;
}

export type HeatLevel = 'none' | 'caution' | 'extreme-caution' | 'danger' | 'extreme-danger';
/** Bands PAGASA uses for heat index: 27–32, 33–41, 42–51, 52 and up. */
export function heatLevel(hi: number | null): HeatLevel {
  if (hi === null) return 'none';
  const v = Math.round(hi);
  return v >= 52 ? 'extreme-danger' : v >= 42 ? 'danger' : v >= 33 ? 'extreme-caution' : v >= 27 ? 'caution' : 'none';
}
export const HEAT_TEXT: Record<HeatLevel, string> = { none: 'Comfortable', caution: 'Caution', 'extreme-caution': 'Extreme caution', danger: 'Danger', 'extreme-danger': 'Extreme danger' };

/** mm in one hour. */
export function rainIntensity(mm: number | null): string {
  if (mm === null) return 'No data';
  if (mm < 0.1) return 'No rain';
  return mm < 2.5 ? 'Light rain' : mm < 7.5 ? 'Moderate rain' : mm < 15 ? 'Heavy rain' : mm <= 30 ? 'Intense rain' : 'Torrential rain';
}

export function uvText(uv: number | null): string {
  if (uv === null) return 'No data';
  const v = Math.round(uv);
  return v >= 11 ? 'Extreme' : v >= 8 ? 'Very high' : v >= 6 ? 'High' : v >= 3 ? 'Moderate' : 'Low';
}
export function aqiText(a: number | null): string {
  if (a === null) return 'No data';
  return a <= 50 ? 'Good' : a <= 100 ? 'Moderate' : a <= 150 ? 'Unhealthy for sensitive groups' : a <= 200 ? 'Unhealthy' : a <= 300 ? 'Very unhealthy' : 'Hazardous';
}
const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compass = (deg: number | null) => (deg === null ? '' : DIRS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16]!);

export type Sky = 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'storm' | 'unknown';
export function describeCode(code: number | null): { sky: Sky; text: string } {
  if (code === null) return { sky: 'unknown', text: 'No data' };
  if (code === 0) return { sky: 'clear', text: 'Clear' };
  if (code === 1) return { sky: 'partly', text: 'Mostly clear' };
  if (code === 2) return { sky: 'partly', text: 'Partly cloudy' };
  if (code === 3) return { sky: 'cloudy', text: 'Overcast' };
  if (code === 45 || code === 48) return { sky: 'fog', text: 'Fog' };
  if (code >= 51 && code <= 57) return { sky: 'drizzle', text: 'Drizzle' };
  if (code === 61 || code === 80) return { sky: 'rain', text: code === 80 ? 'Light showers' : 'Light rain' };
  if (code === 63 || code === 81) return { sky: 'rain', text: code === 81 ? 'Showers' : 'Rain' };
  if (code === 65 || code === 82) return { sky: 'rain', text: code === 82 ? 'Heavy showers' : 'Heavy rain' };
  if (code >= 66 && code <= 86) return { sky: 'rain', text: 'Wintry mix' };
  if (code >= 95) return { sky: 'storm', text: 'Thunderstorm' };
  return { sky: 'unknown', text: 'Unknown' };
}

export const hoursFrom = (f: Forecast, now: number, count: number): Hour[] => f.hours.filter((h) => h.time + H > now).slice(0, count);

export interface Outlook { kind: 'rain-now' | 'rain-later' | 'chance' | 'dry' | 'unknown'; from: number | null; to: number | null; peakChance: number | null; peakTime: number | null }
const wet = (h: Hour) => h.rain !== null && (h.rainChance === null ? h.rain >= 0.3 : h.rainChance >= 50 && h.rain >= 0.1);

/** First spell of likely rain in the next 24 hours. `to` is null when it runs past the window. */
export function rainOutlook(f: Forecast, now: number): Outlook {
  const hs = hoursFrom(f, now, 24);
  const known = hs.filter((h) => h.rain !== null);
  if (known.length < 12) return { kind: 'unknown', from: null, to: null, peakChance: null, peakTime: null };
  const peak = known.reduce((a, b) => ((b.rainChance ?? -1) > (a.rainChance ?? -1) ? b : a));
  const base = { peakChance: peak.rainChance, peakTime: peak.time };
  const i = hs.findIndex(wet);
  if (i < 0) return { kind: (peak.rainChance ?? 0) >= 30 ? 'chance' : 'dry', from: null, to: null, ...base };
  let j = i;
  while (j < hs.length && wet(hs[j]!)) j++;
  return { kind: hs[i]!.time <= now ? 'rain-now' : 'rain-later', from: hs[i]!.time, to: j < hs.length ? hs[j]!.time : null, ...base };
}

export interface HeadsUp { id: 'rain' | 'storm' | 'heat' | 'wind' | 'uv'; from: number; to: number; value: number; level: 'notice' | 'strong' }
/** Notable conditions in the forecast. These are model output and never official warnings. */
export function headsUps(f: Forecast, now: number, hours = 48): HeadsUp[] {
  const hs = hoursFrom(f, now, hours);
  const make = (id: HeadsUp['id'], val: (h: Hour) => number | null, min: number, strong: number): HeadsUp | null => {
    const hit = hs.filter((h) => (val(h) ?? -Infinity) >= min);
    if (!hit.length) return null;
    // Report only the first continuous spell so the time range stays meaningful.
    let end = 0;
    while (end + 1 < hit.length && hit[end + 1]!.time - hit[end]!.time === H) end++;
    const spell = hit.slice(0, end + 1);
    const value = Math.max(...spell.map((h) => val(h)!));
    return { id, from: spell[0]!.time, to: spell[end]!.time + H, value, level: value >= strong ? 'strong' : 'notice' };
  };
  return [
    make('storm', (h) => ((h.code ?? 0) >= 95 ? h.code : null), 95, 96),
    make('rain', (h) => h.rain, 7.5, 15),
    make('wind', (h) => h.windGust, 50, 62),
    make('heat', (h) => { const v = heatIndex(h.temperature, h.humidity); return v === null ? null : Math.round(v); }, 42, 52),
    make('uv', (h) => h.uv, 8, 11),
  ].filter((x) => x !== null);
}

export type Freshness = 'fresh' | 'ageing' | 'stale' | 'expired';
export function freshness(retrievedAt: number, validTo: number, now: number): Freshness {
  if (now >= validTo - H) return 'expired';
  const age = now - retrievedAt;
  return age < H ? 'fresh' : age < 3 * H ? 'ageing' : 'stale';
}
