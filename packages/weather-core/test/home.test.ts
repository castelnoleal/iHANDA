import { describe, expect, it } from 'vitest';
import { ResilientClient, coastPicture, fetchSatelliteFrames, framesFromDomain, newsTopic, parseForecast, satellitePicture, sceneFor, suggest } from '../src';
import { parseRss } from '../src/newsParse';
import { frameRule, handle } from '../../../services/relay/src/relay';
import { rawForecast, T0 } from './fixture';
const H = 3_600_000, at = { lat: 10.32, lon: 123.89 };
const make = (o = {}, edit: (r: ReturnType<typeof rawForecast>) => void = () => {}) => { const r = rawForecast(o); edit(r); return parseForecast(r as never, at, T0); };
const ids = (f: ReturnType<typeof make>) => suggest(f, T0).map((t) => t.id);
const calm = (r: ReturnType<typeof rawForecast>) => { r.hourly.temperature_2m.fill(25); r.hourly.relative_humidity_2m.fill(55); r.hourly.uv_index.fill(1); r.hourly.wind_gusts_10m.fill(10); };
describe('suggestions', () => {
  it('rain asks for rain gear, and hard rain drops running shoes', () => { const x = ids(make({ rain: (h: number) => (h >= 1 && h < 4 ? 4 : 0), chance: () => 80 }, calm)); expect(x).toEqual(expect.arrayContaining(['raincoat', 'umbrella', 'shoes'])); expect(x).not.toContain('laundry'); });
  it('strong wind replaces the umbrella with a raincoat', () => { const x = ids(make({ rain: (h: number) => (h === 1 ? 1 : 0), chance: () => 80 }, (r) => { calm(r); r.hourly.wind_gusts_10m.fill(55); })); expect(x).toContain('raincoat'); expect(x).toContain('wind'); expect(x).not.toContain('umbrella'); });
  it('heat asks for a fan, but dangerous heat says a fan is not enough', () => { const hot = (t: number, rh: number) => ids(make({}, (r) => { calm(r); r.hourly.temperature_2m.fill(t); r.hourly.relative_humidity_2m.fill(rh); })); expect(hot(31, 65)).toContain('fan'); const d = hot(35, 70); expect(d).toContain('cool'); expect(d).not.toContain('fan'); expect(d).toContain('water'); });
  it('torrential rain puts roads first', () => expect(ids(make({ rain: () => 16, chance: () => 95 }, calm))[0]).toBe('route'));
  it('cool weather asks for a jacket', () => expect(ids(make({}, (r) => { calm(r); r.hourly.temperature_2m.fill(17); }))).toContain('jacket'));
  it('missing rain values never promise a dry day', () => { const x = ids(make({ rain: () => null }, calm)); expect(x).not.toContain('laundry'); expect(x).not.toContain('easy'); });
});
describe('scene', () => {
  const c = { code: 0, rain: 0, windSpeed: 9, isDay: true };
  it('follows code and light', () => { expect(sceneFor(c, T0, null, null)).toEqual({ kind: 'clear', phase: 'day', wind: 9 }); expect(sceneFor({ ...c, isDay: false }, T0, null, null).phase).toBe('night'); expect(sceneFor(c, T0, null, T0 + 10 * 60_000).phase).toBe('dusk'); expect(sceneFor({ ...c, code: 63, rain: 9 }, T0, null, null).kind).toBe('heavy'); expect(sceneFor({ ...c, code: null }, T0, null, null).kind).toBe('unknown'); });
});
describe('satellite frames', () => {
  const xml = `<Domain>2026-01-01T00:00:00Z/2026-01-01T02:00:00Z/PT10M,2026-01-01T03:00:00Z/2026-01-01T04:00:00Z/PT10M</Domain>`;
  it('uses only times NASA lists, newest last', () => expect(framesFromDomain(xml, 5).map((t) => new Date(t).toISOString().slice(11, 16))).toEqual(['02:00', '03:00', '03:30', '04:00']));
  it('asks for a fixed area and time', () => { expect(satellitePicture('https://w', T0, [119, 7, 128, 13], 640, 440)).toContain('BBOX=119,7,128,13&WIDTH=640&HEIGHT=440&TIME='); expect(coastPicture('https://w', [1, 2, 3, 4], 1, 1)).toContain('Coastlines'); });
});
describe('news reader', () => {
  it('picks a topic from the headline first', () => { expect(newsTopic({ title: 'Magnitude 4.1 quake triggers landslide at Kanlaon Volcano', about: '' })).toBe('volcano'); expect(newsTopic({ title: 'Magnitude 5.3 quake jolts Mindanao', about: 'flood' })).toBe('quake'); expect(newsTopic({ title: 'Classes suspended', about: 'due to rain' })).toBe('rain'); });
  it('cleans double-escaped text and never cuts mid-word', () => { const long = `CITY &amp;#8212; Flood. ${'word '.repeat(200)}`; const [n] = parseRss(`<rss><channel><item><title>Flood &amp;#8217;s</title><link>https://a.b/c</link><pubDate>${new Date(T0).toUTCString()}</pubDate><description>${long}</description></item></channel></rss>`); expect(n!.title).toBe('Flood ’s'); expect(n!.about).toContain('CITY — Flood.'); expect(n!.about.length).toBeLessThan(425); expect(n!.about).toMatch(/word…$/); });
  const deps = (h: Record<string, string>, status = 200) => ({ fetch: (async () => new Response('', { status, headers: h })) as never, now: () => T0, store: { get: async () => null, put: async () => {}, getBytes: async () => null, putBytes: async () => {} } });
  it('respects each site’s embedding rule', async () => { const e = async (h: Record<string, string>, s?: number) => (await frameRule(deps(h, s), 'https://a.b')).embed; expect(await e({})).toBe('yes'); expect(await e({ 'x-frame-options': 'SAMEORIGIN' })).toBe('no'); expect(await e({ 'content-security-policy': "frame-ancestors 'self' https://x.y" })).toBe('no'); expect(await e({ 'content-security-policy': 'frame-ancestors *' })).toBe('yes'); expect(await e({}, 403)).toBe('unknown'); });
  it('only checks listed sites', async () => { const s = async (u: string) => (await handle(new Request(`https://x/api/frame?url=${encodeURIComponent(u)}`), deps({}))).status; expect(await s('https://www.rappler.com/a')).toBe(200); expect(await s('https://evil.test/')).toBe(400); expect(await s('https://notrappler.com/')).toBe(400); expect(await s('http://www.rappler.com/')).toBe(400); expect(await s('https://u:p@www.rappler.com/')).toBe(400); });
});
void H;
describe('incomplete satellite pictures', () => {
  const xml = '<Domain>2026-01-01T00:00:00Z/2026-01-01T04:00:00Z/PT10M</Domain>', c = () => new ResilientClient('t', { fetch: (async () => new Response(xml)) as never, sleep: async () => {}, now: () => T0 });
  it('ends the loop at the newest complete one', async () => { const f = await fetchSatelliteFrames(c(), 'https://g', 3, async (u) => !/T04:00|T03:50/.test(u)); expect(f.map((t) => new Date(t).toISOString().slice(11, 16))).toEqual(['02:40', '03:10', '03:40']); });
  it('says so when none are complete', async () => { await expect(fetchSatelliteFrames(c(), 'https://g', 3, async () => false)).rejects.toThrow(/no complete/); });
});
