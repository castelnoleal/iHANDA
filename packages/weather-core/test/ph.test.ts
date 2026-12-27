import { describe, expect, it } from 'vitest';
import { ResilientClient, activeAlerts, assessHazards, checkFeed, covers, fetchNews, mergeNews, newsQuery, officeFor, parseNews, toTile } from '../src';
import { pageText, readAdvisory, readCyclone, readRainfall, readSynopsis, readThunderstorm } from '../src/pagasaParse';
import { FEED, handle, loadAlerts, type Deps } from '../../../services/relay/src/relay';
import { NEWS, PAGES, box, cap, feed, hazardTile, type C } from './fixtures-ph';

const T = Date.UTC(2026, 11, 27, 8), H = 3_600_000, cebu = { lat: 10.3157, lon: 123.8854 };
function deps(cs: C[], over: Record<string, string | number> = {}) {
  const store = new Map<string, string>(), calls: string[] = []; const d = { t: T, down: false };
  const f = async (u: unknown) => { const s = String(u); calls.push(s); if (d.down) return new Response('', { status: 503 }); const o = over[s]; if (typeof o === 'number') return new Response('', { status: o }); if (o) return new Response(o); if (s === FEED) return new Response(feed(cs)); const c = cs.find((x) => s.endsWith(`/${x.id}.cap`)); if (c) return new Response(cap(c));
    if (s.includes('severe-weather')) return new Response(PAGES.tcNone); if (s.includes('weather-advisory')) return new Response(PAGES.advNone); if (s.includes('regional')) return new Response(PAGES.region); if (s.endsWith('/weather')) return new Response(PAGES.weather); return new Response('', { status: 404 }); };
  const x: Deps = { fetch: f as never, now: () => d.t, store: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v) } };
  return { x, d, calls, get: (p: string) => handle(new Request(`https://a.test${p}`), x) };
}
const base = { sent: T - H, expires: T + 6 * H, poly: box(10.3, 123.9, 0.3) };

describe('PAGASA alerts', () => {
  it('keeps PAGASA’s wording and matches the place by polygon', async () => {
    const f = await loadAlerts(deps([{ id: 'a', ...base }, { id: 'b', ...base, poly: box(14.6, 121, 0.3), area: 'Rizal' }]).x);
    expect(f.alerts).toHaveLength(2); const a = f.alerts.find((q) => q.id === 'a')!;
    expect(a).toMatchObject({ headline: 'TEST flood advisory a', severity: 'Moderate', description: 'Test description & rivers.', sent: T - H }); expect(covers(a, cebu, 'Cebu')).toBe(true); expect(covers(f.alerts.find((q) => q.id === 'b')!, cebu, 'Cebu')).toBe(false);
  });
  it('drops cancelled, replaced and test messages; hides all-clear and expired ones', async () => {
    const f = await loadAlerts(deps([{ id: 'old', ...base, sent: T - 3 * H }, { id: 'new', ...base, type: 'Update', refs: 'old' }, { id: 'x', ...base }, { id: 'cx', ...base, type: 'Cancel', refs: 'x' }, { id: 't', ...base, status: 'Test' }, { id: 'fin', ...base, resp: 'AllClear', urgency: 'Past' }, { id: 'exp', ...base, expires: T - 1 }]).x);
    expect(f.alerts.map((a) => a.id).sort()).toEqual(['exp', 'fin', 'new']); expect(activeAlerts(f, T).map((a) => a.id)).toEqual(['new']);
  });
  it('matches by province name only when there is no polygon', async () => {
    const f = await loadAlerts(deps([{ id: 'a', ...base, poly: undefined, area: 'Province of Cebu' }]).x); expect(covers(f.alerts[0]!, cebu, 'Cebu')).toBe(true); expect(covers(f.alerts[0]!, cebu, 'Bohol')).toBe(false);
  });
  it('counts alerts it could not read instead of hiding them', async () => {
    const f = await loadAlerts(deps([{ id: 'a', ...base }], { 'https://src.panahon.gov.ph/cap-tool/output/gfa/a.cap': 500 }).x); expect(f).toMatchObject({ alerts: [], unreadable: 1 });
  });
  it('shares one copy, then serves the last good one with its real time when PAGASA is down', async () => {
    const q = deps([{ id: 'a', ...base }]); await q.get('/api/alerts'); const n = q.calls.length; await q.get('/api/alerts'); expect(q.calls.length).toBe(n);
    q.d.t += 10 * 60_000; q.d.down = true; const r = await q.get('/api/alerts'); expect(r.status).toBe(200); expect(((await r.json()) as { fetchedAt: number }).fetchedAt).toBe(T);
  });
  it('fails loudly with nothing saved, and refuses other addresses', async () => {
    const q = deps([]); q.d.down = true; expect((await q.get('/api/alerts')).status).toBe(502); expect((await q.get('/api/bulletins?office=evil')).status).toBe(400); expect((await q.get('/api/x?url=http://a')).status).toBe(404); expect(() => checkFeed({ hello: 1 })).toThrow();
  });
});
describe('PAGASA pages', () => {
  it('tells none, issued and unknown apart', () => {
    expect(readCyclone(PAGES.tcNone, 'u').state).toBe('none'); expect(readCyclone(PAGES.tcOn, 'u')).toMatchObject({ state: 'issued', issued: '05:00 PM, 27 December 2026' }); expect(readCyclone(PAGES.tcOn, 'u').text).toContain('Typhoon "TEST"'); expect(readCyclone(PAGES.tcOn, 'u').text).not.toContain('find ways');
    expect(readCyclone('<p>New layout</p>', 'u').state).toBe('unknown'); expect(readAdvisory(PAGES.advNone, 'u').state).toBe('none'); expect(readAdvisory('<nav>Weather Advisory</nav>', 'u').state).toBe('unknown');
  });
  it('reads regional warnings and stops at the next section', () => {
    expect(readRainfall(PAGES.region, 'u').state).toBe('none'); expect(readRainfall(PAGES.rain, 'u').text).toContain('ORANGE'); const t = readThunderstorm(PAGES.region, 'u'); expect(t).toMatchObject({ state: 'issued', issued: '10:00 PM 26 December 2026' }); expect(t.text).toMatch(/within 12 hours\.$/); expect(readSynopsis(PAGES.weather, 'u').text).toBe('Test Northeast Monsoon affecting Luzon.'); expect(pageText('<b>a&amp;b</b>')).toBe('a&b');
  });
  it('serves bulletins per office', async () => { const r = (await (await deps([]).get('/api/bulletins?office=visprsd')).json()) as { items: { id: string; state: string }[] }; expect(r.items.map((i) => `${i.id}:${i.state}`)).toEqual(['cyclone:none', 'advisory:none', 'rainfall:none', 'thunderstorm:issued', 'synopsis:issued']); });
  it('picks the forecasting office', () => { expect([['Central Visayas', 'Cebu'], ['Davao Region', ''], ['Bicol Region', 'Albay'], ['National Capital Region', 'Metro Manila'], ['Central Luzon', 'Aurora'], ['Zamboanga Peninsula', '']].map(([r, p]) => officeFor(r!, p!))).toEqual(['visprsd', 'minprsd', 'slprsd', 'ncrprsd', 'nlprsd', 'minprsd']); });
});
describe('Project NOAH', () => {
  const c = toTile(cebu), x = Math.floor(c.x), y = Math.floor(c.y);
  const at = (fx: number) => ({ lat: cebu.lat, lon: ((x + fx) / 2 ** 14) * 360 - 180 });
  const get = async (z: number, tx: number, ty: number) => (tx === x ? (hazardTile(z, tx, ty, { flood_100yr: [1, 3], landslide: [0, 2] }).buffer as ArrayBuffer) : undefined);
  it('reads the level at the pin and the highest nearby', async () => {
    const l = await assessHazards(get, at(0.25)); expect(l.flood_100yr).toEqual({ pin: 1, near: 3 }); expect(l.landslide).toEqual({ pin: 0, near: 2 }); expect(l.storm_surge_ssa4).toEqual({ pin: 0, near: 0 });
    expect((await assessHazards(get, at(0.75))).flood_100yr).toEqual({ pin: 3, near: 3 });
  });
  it('treats empty squares as none mapped and passes failures on', async () => { expect((await assessHazards(async () => undefined, cebu)).flood_5yr).toEqual({ pin: 0, near: 0 }); await expect(assessHazards(async () => { throw new Error('net'); }, cebu)).rejects.toThrow('net'); });
});
describe('news', () => {
  it('asks for the town and province together', () => { expect(newsQuery({ name: 'San Jose', area: 'Antique' })).toMatch(/^"San Jose" "Antique" \(/); expect(newsQuery({ name: 'Cebu City', area: 'Cebu' })).toMatch(/^"Cebu" \(/); expect(newsQuery({ name: 'Quezon City', area: 'Metro Manila' })).toMatch(/^"Quezon" Manila/); expect(newsQuery(null)).toContain('sourcecountry:philippines'); });
  it('removes repeats, sorts, and spots plain-text errors', async () => {
    const a = parseNews(NEWS(T, 'cebu'), true); expect(a).toHaveLength(2); expect(a[0]!.seen).toBe(T - H); expect(mergeNews(a, a)).toHaveLength(2); expect(() => parseNews('Please limit requests to one every 5 seconds', true)).toThrow(/slow down/);
    const c = new ResilientClient('n', { fetch: (async () => new Response(NEWS(T, 'x'))) as never }); expect(await fetchNews(c, 'https://g.test/doc', null)).toHaveLength(2);
  });
});
