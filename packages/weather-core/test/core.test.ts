import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { ResilientClient, ProviderError, openMeteo, parseForecast, fetchAreaRain, offset, latestFromDomain, satelliteTiles, heatIndex, heatLevel, rainIntensity, rainOutlook, headsUps, freshness, compass, describeCode, distanceKm, inCoverage, parseCoordinates, searchPlaces, nearestPlace, moon, fmt, type PlaceRow } from '../src';
import { rawForecast, T0 } from './fixture';

const H = 3_600_000, at = { lat: 10.3157, lon: 123.8854 };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
const parse = (o = {}) => parseForecast(rawForecast(o) as never, at, T0);
const client = (f: typeof fetch, o = {}) => new ResilientClient('t', { fetch: f, sleep: async () => {}, now: () => T0, ...o });
const PLACES = JSON.parse(readFileSync(new URL('../../../apps/web/public/data/places-ph.json', import.meta.url), 'utf8')) as PlaceRow[];

describe('forecast parsing', () => {
  it('shifts rain so it covers the hour that follows the label', () => {
    const f = parse({ rain: (h: number) => (h === 3 ? 4 : 0) });
    expect(f.hours.find((h) => h.rain === 4)!.time).toBe(T0 + 3 * H);
  });
  it('keeps missing values as null, never zero', () => {
    const raw = rawForecast(); (raw.hourly.temperature_2m as unknown[])[5] = null; delete (raw.hourly as Record<string, unknown>).visibility;
    const f = parseForecast(raw as never, at, T0);
    expect(f.hours[5]!.temperature).toBeNull(); expect(f.hours[0]!.visibility).toBeNull(); expect(f.hours.at(-1)!.rain).toBeNull();
  });
  it('labels data as a model forecast with no invented issue time', () => {
    const { meta } = parse(); expect(meta.kind).toBe('forecast-model'); expect(meta.issuedAt).toBeNull();
  });
  it('rejects empty or out-of-order replies', () => {
    expect(() => parseForecast({ current: { time: 1 } } as never, at, T0)).toThrow(ProviderError);
    const raw = rawForecast(); raw.hourly.time[3] = raw.hourly.time[2]!;
    expect(() => parseForecast(raw as never, at, T0)).toThrow(/out of order/);
    expect(() => parseForecast({} as never, at, T0)).toThrow(/current/);
  });
  it('sends rounded coordinates only', async () => {
    const f = vi.fn(async (_: unknown) => json(rawForecast()));
    await openMeteo(client(f as never), 'https://x.test/f').fetchForecast(at, { days: 3 });
    const u = new URL(String(f.mock.calls[0]![0]));
    expect(u.searchParams.get('latitude')).toBe('10.32'); expect(u.searchParams.get('longitude')).toBe('123.89');
  });
});

describe('resilience', () => {
  it('retries server errors, then succeeds', async () => {
    const f = vi.fn().mockResolvedValueOnce(json({}, 503)).mockResolvedValueOnce(json({ ok: 1 }));
    const c = client(f); await c.request('u', (r) => r.json()); expect(f).toHaveBeenCalledTimes(2); expect(c.health.failures).toBe(0);
  });
  it('does not retry a refused request and passes on the reason', async () => {
    const f = vi.fn(async () => json({ error: true, reason: 'bad latitude' }, 400));
    await expect(client(f).request('u', (r) => r.json())).rejects.toThrow('bad latitude'); expect(f).toHaveBeenCalledTimes(1);
  });
  it('backs off at once when rate limited', async () => {
    const f = vi.fn(async () => json({}, 429)); const c = client(f);
    await expect(c.request('u', (r) => r.json())).rejects.toMatchObject({ reason: 'rate-limited' });
    await expect(c.request('u', (r) => r.json())).rejects.toMatchObject({ reason: 'paused' }); expect(f).toHaveBeenCalledTimes(1);
  });
  it('opens the breaker after repeated failures and closes after the pause', async () => {
    let t = T0; const f = vi.fn(async () => json({}, 500)); const c = client(f, { now: () => t, attempts: 1 });
    for (let i = 0; i < 3; i++) await c.request('u', (r) => r.json()).catch(() => {});
    await expect(c.request('u', (r) => r.json())).rejects.toMatchObject({ reason: 'paused' }); expect(f).toHaveBeenCalledTimes(3);
    t += 61_000; f.mockResolvedValueOnce(json({ ok: 1 })); await expect(c.request('u', (r) => r.json())).resolves.toEqual({ ok: 1 });
  });
  it('does not blame the provider for being offline', async () => {
    const c = client(vi.fn(async () => { throw new TypeError('x'); }), { attempts: 1 });
    for (let i = 0; i < 5; i++) await expect(c.request('u', (r) => r.json())).rejects.toMatchObject({ reason: 'offline' });
  });
});

describe('derived values', () => {
  it('matches the NWS heat index table', () => {
    const f = (t: number, r: number) => Math.round(heatIndex((t - 32) / 1.8, r)! * 1.8 + 32);
    expect(f(90, 70)).toBe(106); expect(f(96, 50)).toBe(108); expect(f(86, 90)).toBe(105); expect(f(80, 40)).toBe(80); expect(heatIndex(null, 50)).toBeNull();
  });
  it('uses PAGASA heat bands', () => { expect([26, 27, 33, 42, 52].map(heatLevel)).toEqual(['none', 'caution', 'extreme-caution', 'danger', 'extreme-danger']); });
  it('names rain, wind and codes', () => {
    expect([null, 0, 1, 5, 10, 20, 40].map(rainIntensity)).toEqual(['No data', 'No rain', 'Light rain', 'Moderate rain', 'Heavy rain', 'Intense rain', 'Torrential rain']);
    expect([0, 225, 359, -90].map(compass)).toEqual(['N', 'SW', 'N', 'W']); expect(describeCode(95).sky).toBe('storm'); expect(describeCode(null).text).toBe('No data');
  });
  it('finds when rain starts and stops', () => {
    const f = parse({ rain: (h: number) => (h >= 6 && h < 9 ? 3 : 0), chance: (h: number) => (h >= 6 && h < 9 ? 80 : 10) });
    expect(rainOutlook(f, T0)).toMatchObject({ kind: 'rain-later', from: T0 + 6 * H, to: T0 + 9 * H, peakChance: 80 });
    expect(rainOutlook(f, T0 + 7.5 * H).kind).toBe('rain-now');
  });
  it('separates a chance, dry and unknown', () => {
    expect(rainOutlook(parse({ chance: () => 40 }), T0).kind).toBe('chance'); expect(rainOutlook(parse(), T0).kind).toBe('dry');
    expect(rainOutlook(parse({ rain: () => null }), T0).kind).toBe('unknown'); expect(rainOutlook(parse(), T0 + 90 * H).kind).toBe('unknown');
  });
  it('raises heads-ups only past thresholds', () => {
    const calm = headsUps(parse({ temp: () => 26 }), T0).map((h) => h.id); expect(calm).toEqual(['uv']);
    const r = headsUps(parse({ temp: () => 36, rain: (h: number) => (h === 4 ? 20 : 0) }), T0);
    expect(r.find((h) => h.id === 'rain')).toMatchObject({ from: T0 + 4 * H, to: T0 + 5 * H, level: 'strong' }); expect(r.some((h) => h.id === 'heat')).toBe(true);
  });
  it('ages data and expires it', () => {
    const v = T0 + 72 * H; expect([0.5, 2, 5, 80].map((h) => freshness(T0, v, T0 + h * H))).toEqual(['fresh', 'ageing', 'stale', 'expired']);
  });
  it('formats Manila time and units', () => {
    expect(fmt.hour(T0)).toBe('8\u00a0AM'); expect(fmt.temp(30, 'F')).toBe('86°'); expect(fmt.temp(null, 'C')).toBe('–'); expect(fmt.wind(36, 'ms')).toBe('10 m/s'); expect(fmt.rain(0.04)).toBe('<0.1 mm');
  });
  it('gives moon times', () => { const m = moon(at, Date.UTC(2026, 6, 29, 4)); expect(m.name).toBe('Full moon'); expect(m.fraction).toBeGreaterThan(0.98); });
});

describe('places', () => {
  it.each([['Manila', 'Metro Manila'], ['cebu city', 'Cebu'], ['Tacloban City', 'Leyte'], ['Legazpi', 'Albay'], ['zamboanga', 'Zamboanga'], ['davao', 'Davao']])('finds %s', (q, area) => { expect(searchPlaces(PLACES, q)[0]!.area).toContain(area); });
  it('narrows by province', () => { const r = searchPlaces(PLACES, 'san jose antique'); expect(r.length).toBeGreaterThan(0); expect(r.every((x) => /antique/i.test(x.area + x.name))).toBe(true); });
  it('reads coordinates', () => { expect(parseCoordinates('10.3, 123.9')).toEqual({ lat: 10.3, lon: 123.9 }); expect(parseCoordinates('99, 10')).toBeNull(); expect(parseCoordinates('Cebu')).toBeNull(); });
  it('names the nearest place across Luzon, Visayas and Mindanao', () => {
    for (const [lat, lon, n] of [[14.6, 120.98, 'Quiapo'], [10.317, 123.89, 'Cebu City'], [7.07, 125.61, 'Davao']] as const) expect(nearestPlace(PLACES, { lat, lon })!.name).toBe(n);
    expect(nearestPlace(PLACES, { lat: 18, lon: 132 })).toBeNull(); expect(inCoverage({ lat: 35, lon: 139 })).toBe(false);
  });
});

describe('area rain and satellite', () => {
  it('places sample points at the right distance', () => { for (const b of [0, 90, 225]) expect(distanceKm(at, offset(at, 50, b))).toBeCloseTo(50, 1); });
  it('asks for 25 points in one call and refuses a partial reply', async () => {
    const one = rawForecast({ days: 1 }); const f = vi.fn(async (u: unknown) => json(new URL(String(u)).searchParams.get('latitude')!.split(',').map(() => one)));
    const a = await fetchAreaRain(client(f as never), 'https://x.test/f', at, 50); expect(a.points).toHaveLength(25); expect(a.source).toBe('Open-Meteo'); expect(a.times[0]).toBe(one.hourly.time[0]! * 1000);
    await expect(fetchAreaRain(client((async () => json([one])) as never), 'https://x.test/f', at, 50)).rejects.toThrow(/every point/);
  });
  it('takes the newest confirmed satellite time or fails', () => {
    expect(latestFromDomain('<D><Domain>2026-07-14T00:00:00Z/2026-07-14T03:00:00Z/PT10M,2026-07-14T04:00:00Z/2026-07-14T23:20:00Z/PT10M</Domain></D>')).toBe(Date.UTC(2026, 6, 14, 23, 20));
    expect(() => latestFromDomain('<html>')).toThrow(ProviderError); expect(satelliteTiles('https://g', Date.UTC(2026, 6, 14, 23, 20))).toContain('2026-07-14T23:20:00Z');
  });
});
