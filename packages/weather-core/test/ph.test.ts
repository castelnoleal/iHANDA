import { describe, expect, it } from 'vitest';
import { activeAlerts, assessHazards, checkFeed, covers, heavyRainNotice, issuedTime, mentions, officeFor, parseMetNo, rainOutlook, symbolCode, tidyNews, toTile } from '../src';
import { pageText, readAdvisory, readCyclone, readRainfall, readSynopsis, readThunderstorm } from '../src/pagasaParse';
import { parseGdelt, parseRss } from '../src/newsParse';
import { FEED, FEEDS, NOAH, handle, loadAlerts, loadArea, loadNews, type Deps } from '../../../services/relay/src/relay';
import { PAGES, RSS, box, cap, feed, hazardTile, metNo, type C } from './fixtures-ph';

const T = Date.UTC(2026, 11, 27, 8), H = 3_600_000, cebu = { lat: 10.3157, lon: 123.8854 };
function deps(cs: C[], over: Record<string, string | number> = {}) {
  const store = new Map<string, string>(), calls: string[] = []; const d = { t: T, down: false };
  const f = async (u: unknown) => { const s = String(u); calls.push(s); if (d.down) return new Response('', { status: 503 }); const o = over[s]; if (typeof o === 'number') return new Response('', { status: o }); if (o) return new Response(o); if (s === FEED) return new Response(feed(cs)); const c = cs.find((x) => s.endsWith(`/${x.id}.cap`)); if (c) return new Response(cap(c));
    if (s.includes('severe-weather')) return new Response(PAGES.tcNone); if (s.includes('weather-advisory')) return new Response(PAGES.advNone); if (s.includes('regional')) return new Response(PAGES.region); if (s.endsWith('/weather')) return new Response(PAGES.weather); return new Response('', { status: 404 }); };
  const x: Deps = { fetch: f as never, now: () => d.t, store: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v), getBytes: async () => null, putBytes: async () => {} } };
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
  it('reads a rainfall advisory, not only heavy rainfall warnings', () => { const r = readRainfall(PAGES.advisory, 'u'); expect(r).toMatchObject({ state: 'issued', issued: '8:00 PM, 27 December 2026(Sunday)' }); expect(r.text).toMatch(/^Rainfall Advisory No\. 5/); expect(r.text).toMatch(/Taguig\)\.$/); expect(readThunderstorm(PAGES.advisory, 'u').state).toBe('none'); });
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
  it('keeps recent weather and disaster headlines with safe links, once each', () => { const n = tidyNews(parseRss(RSS(T)), T); expect(n.map((x) => x.title)).toEqual(['Flood hits Cebu City & nearby towns', 'Typhoon enters PAR']); expect(n[0]!.about).toBe('Rain fell.'); expect(() => parseRss('<html></html>')).toThrow(); expect(() => parseGdelt('Please limit requests')).toThrow(); });
  it('matches places without mixing up shared town names', () => {
    const n = (title: string) => ({ title, url: '', domain: '', seen: 0, about: '' });
    expect(mentions(n('Flood in Cebu'), { name: 'Cebu City', area: 'Cebu' })).toBe(true); expect(mentions(n('Flood in San Jose, Nueva Ecija'), { name: 'San Jose', area: 'Antique' })).toBe(false); expect(mentions(n('Fire in Quezon City floods'), { name: 'Quezon City', area: 'Metro Manila' })).toBe(true); expect(mentions(n('Flood in Davao City'), { name: 'Cebu City', area: 'Cebu' })).toBe(false);
  });
  it('relay survives failed feeds and names them', async () => { const q = deps([], { [FEEDS[0]!]: RSS(T) }); const f = await loadNews(q.x); expect(f.items).toHaveLength(2); expect(f.working).toEqual(['philstar.com']); expect(f.failed.length).toBe(FEEDS.length); await expect(loadNews(deps([]).x)).rejects.toThrow('No news source'); });
});
describe('hazard map pieces', () => {
  const q = () => { const store = new Map<string, ArrayBuffer>(); const seen: string[] = []; const x: Deps = { now: () => T, fetch: (async (u: string, o: RequestInit) => { const r = (o.headers as Record<string, string>).range!; seen.push(`${u} ${r}`); return new Response(new Uint8Array(4), { status: 206 }); }) as never, store: { get: async () => null, put: async () => {}, getBytes: async (k) => store.get(k) ?? null, putBytes: async (k, v) => void store.set(k, v) } }; return { x, seen, get: (p: string) => handle(new Request(`https://a.test${p}`), x) }; };
  it('asks only for the NOAH file, once per piece', async () => { const a = q(); const r = await a.get('/api/noah/100-4'); expect(r.status).toBe(200); expect((await r.arrayBuffer()).byteLength).toBe(4); await a.get('/api/noah/100-4'); expect(a.seen).toEqual([`${NOAH} bytes=100-103`]); });
  it('refuses bad or huge ranges and full-file replies', async () => { const a = q(); for (const p of ['/api/noah/1-99999999', '/api/noah/x-1', '/api/noah/1-0', '/api/noah/1-4/../../x']) expect((await a.get(p)).status).toBeGreaterThanOrEqual(400); expect(a.seen).toEqual([]); const b = q(); b.x.fetch = (async () => new Response('all', { status: 200 })) as never; expect((await b.get('/api/noah/0-4')).status).toBe(502); });
});
describe('backup forecast', () => {
  it('reads MET Norway without inventing what it lacks', () => {
    const f = parseMetNo(metNo(T) as never, cebu, T); expect(f.hours).toHaveLength(60); expect(f.hours[5]).toMatchObject({ rain: 4, code: 82, rainChance: null, apparent: null, visibility: null, windSpeed: 18 }); expect(f.meta.issuedAt).toBe(T - H);
    expect(f.days[0]!.time).toBe(Date.UTC(2026, 11, 26, 16)); expect(f.days.every((d, i, a) => i === 0 || d.time - a[i - 1]!.time === 24 * H)).toBe(true); expect(f.days[5]).toMatchObject({ max: 33, min: 24, rain: 6 }); expect(Math.abs(f.days[0]!.sunrise! - Date.UTC(2026, 11, 26, 22))).toBeLessThan(15 * 60_000); expect(rainOutlook(f, T)).toMatchObject({ kind: 'rain-later', from: T + 5 * H });
    expect(() => parseMetNo({}, cebu, T)).toThrow(/incomplete/); expect(symbolCode('lightrainandthunder')).toBe(95); expect(symbolCode('weird')).toBeNull();
  });
  it('relay rounds the place, caches 3 hours and keeps the true fetch time', async () => {
    const url = 'https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=10.32&lon=123.89'; const q = deps([], { [url]: JSON.stringify(metNo(T)) }); await q.get('/api/forecast?lat=10.3157&lon=123.8854'); q.d.t += 2 * H; const j = (await (await q.get('/api/forecast?lat=10.32&lon=123.89')).json()) as { fetchedAt: number }; expect(j.fetchedAt).toBe(T); expect(q.calls).toEqual([url]); expect((await q.get('/api/forecast?lat=48&lon=2')).status).toBe(400);
  });
});
describe('backup rain around a place', () => {
  it('fills hours per point, shares grid squares and leaves gaps empty', async () => {
    const q = deps([]); let n = 0; q.x.fetch = (async (u: string) => { n++; return String(u).includes('lat=10.30&lon=123.90') || n % 5 ? new Response(JSON.stringify(metNo(T))) : new Response('', { status: 500 }); }) as never;
    const a = await loadArea(q.x, { lat: 10.32, lon: 123.89 }, 50); expect(a.times[0]).toBe(T); expect(a.rain).toHaveLength(17); expect(a.rain[0]![5]).toBe(4); expect(a.rain.some((r) => r.every((x) => x === null))).toBe(true);
    const before = n; await loadArea(q.x, { lat: 10.31, lon: 123.91 }, 50); expect(n - before).toBeLessThan(6); expect((await q.get('/api/area?lat=10&lon=123&radius=7')).status).toBe(400);
  });
  it('fails when most points are missing', async () => { await expect(loadArea(deps([]).x, cebu, 50)).rejects.toThrow('did not answer'); });
});
describe('heavy rainfall notices', () => {
  const b = (text: string, issued: string | null = '2:00 PM, 27 December 2026') => ({ id: 'rainfall', state: 'issued', issued, text, url: '' }) as const; const now = Date.UTC(2026, 11, 27, 7), cc = { name: 'Cebu City', area: 'Cebu' };
  const W = 'Heavy Rainfall Warning No. 3 #VISPRSD\nIssued at 2:00 PM, 27 December 2026\nORANGE WARNING LEVEL: Cebu(Cebu City, Talisay), Northern Samar and South Cotabato.';
  it('reads PAGASA times as Manila time', () => { expect(issuedTime('8:00 PM, 27 December 2026(Sunday)')).toBe(Date.UTC(2026, 11, 27, 12)); expect(issuedTime('10:00 PM 26 December 2026')).toBe(Date.UTC(2026, 11, 26, 14)); expect(issuedTime('12:30 AM, 1 January 2027')).toBe(Date.UTC(2026, 11, 31, 16, 30)); expect(issuedTime('soon')).toBeNull(); });
  it('covers the province and says when a town is not listed', () => { expect(heavyRainNotice(b(W), cc, now)).toMatchObject({ title: 'PAGASA: Heavy Rainfall Warning No. 3', time: Date.UTC(2026, 11, 27, 6) }); expect(heavyRainNotice(b(W), { name: 'Talisay', area: 'Cebu' }, now)!.body).toMatch(/^Names Talisay, Cebu/); expect(heavyRainNotice(b(W), { name: 'Moalboal', area: 'Cebu' }, now)!.body).toContain('Check if your town is listed'); });
  it('does not confuse provinces, advisories, ended or old warnings', () => { expect(heavyRainNotice(b(W), { name: 'Catbalogan', area: 'Samar' }, now)).toBeNull(); expect(heavyRainNotice(b(W), { name: 'Kidapawan', area: 'Cotabato' }, now)).toBeNull(); expect(heavyRainNotice(b(W), { name: 'Catarman', area: 'Northern Samar' }, now)).not.toBeNull(); expect(heavyRainNotice(b(W.replace('Heavy Rainfall Warning', 'Rainfall Advisory')), cc, now)).toBeNull(); expect(heavyRainNotice(b(W.replace('No. 3', 'No. 4 (FINAL)')), cc, now)).toBeNull(); expect(heavyRainNotice(b(W), cc, now + 6 * H)).toBeNull(); expect(heavyRainNotice(b(W, null), cc, now)).not.toBeNull(); });
  it('reaches the background feed, newest first, and survives one source failing', async () => {
    const url = 'https://www.pagasa.dost.gov.ph/regional-forecast/visprsd', q = deps([{ id: 'a', ...base, sent: T - 3 * H }], { [url]: PAGES.rain }); const ask = async (x: typeof q) => (await (await x.get('/api/notify?lat=10.32&lon=123.89')).json()) as { announcement?: { title: string; body: string } };
    const r = await ask(q); expect(r.announcement!.title).toBe('PAGASA: Heavy Rainfall Warning No. 3'); expect(r.announcement!.body).toContain('1 more PAGASA notice applies'); expect((await ask(deps([], { [url]: PAGES.rain, [FEED]: 500 }))).announcement!.title).toContain('Heavy Rainfall'); const dn = deps([]); dn.d.down = true; expect((await dn.get('/api/notify?lat=10.32&lon=123.89')).status).toBe(502);
  });
});
describe('background notices', () => {
  const ask = async (q: ReturnType<typeof deps>, s = '?lat=10.32&lon=123.89') => (await (await q.get(`/api/notify${s}`)).json()) as { announcement?: { id: string; body: string } };
  it('announces the newest alert covering the place, and nothing otherwise', async () => { const cs = [{ id: 'a', ...base, sent: T - 2 * H }, { id: 'b', ...base }, { id: 'c', ...base, poly: box(14.6, 121, 0.2) }]; expect((await ask(deps(cs))).announcement).toMatchObject({ id: 'pagasa-b', body: 'TEST flood advisory b 1 more PAGASA notice applies to you.' }); expect(await ask(deps(cs), '?lat=7&lon=125')).toEqual({}); expect(await ask(deps(cs), '')).toEqual({}); });
  it('announces a new cyclone bulletin to everyone', async () => { const q = deps([], { 'https://www.pagasa.dost.gov.ph/tropical-cyclone/severe-weather-bulletin': PAGES.tcOn }); expect((await ask(q, '')).announcement!.id).toBe('tc-05:00 PM, 27 December 2026'); });
});
