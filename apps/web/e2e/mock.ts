/** Network stand-ins for tests. Values are invented and never ship in the app. */
import type { Page } from '@playwright/test';
import { rawForecast } from '../../../packages/weather-core/test/fixture.ts';
import { RSS, metNo, box, cap, feed, hazardTile, PAGES, type C } from '../../../packages/weather-core/test/fixtures-ph.ts';
import { FEED, handle } from '../../../services/relay/src/relay.ts';
import { toTile } from '../../../packages/weather-core/src/noah.ts';
const H = 3_600_000;
const vint = (n: number) => { const o: number[] = []; while (n > 127) { o.push((n % 128) | 128); n = Math.floor(n / 128); } o.push(n); return o; };
/** Smallest valid PMTiles v3 archive: one tile, repeated at every address from zoom 0 to 14. */
export function archive(tile: Uint8Array) {
  const dir = Buffer.from([...vint(1), ...vint(0), ...vint((4 ** 15 - 1) / 3), ...vint(tile.length), ...vint(1)]);
  const ids = ['flood_5yr', 'flood_25yr', 'flood_100yr', 'landslide', 'debris_flow', 'storm_surge_ssa1', 'storm_surge_ssa2', 'storm_surge_ssa3', 'storm_surge_ssa4'];
  const meta = Buffer.from(JSON.stringify({ vector_layers: ids.map((id) => ({ id, fields: {} })) }));
  const h = Buffer.alloc(127); h.write('PMTiles', 0); h[7] = 3; const o = [127, dir.length, 127 + dir.length, meta.length, 0, 0, 127 + dir.length + meta.length, tile.length, (4 ** 15 - 1) / 3, 1, 1];
  o.forEach((v, i) => h.writeBigUInt64LE(BigInt(v), 8 + i * 8)); h[96] = 1; h[97] = 1; h[98] = 1; h[99] = 1; h[100] = 0; h[101] = 14;
  [116, 4, 127, 21].forEach((v, i) => h.writeInt32LE(v * 1e7, 102 + i * 4)); h[118] = 6; return Buffer.concat([h, dir, meta, tile]);
}
const at = toTile({ lat: 10.32, lon: 123.89 });
const TILE = hazardTile(14, Math.floor(at.x), Math.floor(at.y), { flood_100yr: [2, 3], flood_25yr: [1, 2], landslide: [0, 1], storm_surge_ssa4: [2, 2] });
export const hourNow = () => Math.floor(Date.now() / H) * H;
export const wetSpell = { days: 14, rain: (h: number) => (h >= 3 && h < 7 ? [1.2, 5.4, 9.1, 2.2][h - 3]! : h >= 27 && h < 30 ? 2.4 : 0), chance: (h: number) => (h >= 3 && h < 7 ? [55, 72, 86, 60][h - 3]! : h >= 27 && h < 30 ? 58 : 12) };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const CLEAR = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const cors = { 'access-control-allow-origin': '*' };
export interface Mock { forecast?: object; forecastStatus?: number; sat?: 'ok' | 'bad' | 'old' | 'blank' | 'empty'; map?: boolean; relay?: 'ok' | 'down' | 'missing'; tc?: boolean; backup?: boolean; noah?: boolean; news?: boolean; caps?: C[]; calls: string[] }
export async function mock(page: Page, o: Partial<Mock> = {}): Promise<Mock> {
  const m: Mock = { calls: [], ...o };
  const pm = archive(TILE);
  // The real relay code runs here against stand-in PAGASA replies.
  const caps = m.caps ?? [{ id: 'cebu', sent: hourNow() - H, expires: hourNow() + 9 * H, poly: box(10.3, 123.9, 0.4) }, { id: 'bicol', sent: hourNow() - 2 * H, expires: hourNow() + 5 * H, poly: box(13.2, 123.7, 0.4), area: 'Albay' }];
  const upstream = async (u: unknown) => { const s = String(u); const c = caps.find((x) => s.endsWith(`/${x.id}.cap`)); const body = s === FEED ? feed(caps) : c ? cap(c) : s.includes('severe-weather') ? (m.tc ? PAGES.tcOn : PAGES.tcNone) : s.includes('advisory') ? PAGES.advNone : s.includes('regional') ? PAGES.region : PAGES.weather; return new Response(body); };
  const other = async (u: unknown, o?: RequestInit) => { const s = String(u); const r = /bytes=(\d+)-(\d+)/.exec((o?.headers as Record<string, string> | undefined)?.range ?? ''); if (r) return m.noah === false ? new Response('', { status: 503 }) : new Response(pm.subarray(+r[1]!, +r[2]! + 1) as never, { status: 206 }); if (s.includes('philstar.com/rss/headlines') && m.news !== false) return new Response(RSS(hourNow())); if (s.includes('api.met.no') && m.backup !== false) return new Response(JSON.stringify(metNo(hourNow()))); if (/rss|feed|gdelt|met\.no/.test(s) && !s.includes('publicalert')) return new Response('', { status: 503 }); return upstream(u); };
  await page.route(/\/api\/(alerts|bulletins|news|noah|forecast|area|notify|frame)/, async (r) => {
    if (m.relay === 'down') return r.fulfill({ status: 502, json: { error: 'x' } });
    if (m.relay === 'missing') return r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>' });
    const res = await handle(new Request(r.request().url()), { fetch: other as never, now: Date.now, store: { get: async () => null, put: async () => {}, getBytes: async () => null, putBytes: async () => {} } }); return r.fulfill({ status: res.status, contentType: res.headers.get('content-type')!, body: Buffer.from(await res.arrayBuffer()) });
  });
  await page.route(/^https:\/\//, async (r) => {
    const u = new URL(r.request().url()); m.calls.push(u.href);
    if (u.host === 'api.open-meteo.com') {
      if (m.forecastStatus) return r.fulfill({ status: m.forecastStatus, headers: cors, json: { error: true, reason: 'test' } });
      const lats = u.searchParams.get('latitude')!.split(',');
      if (lats.length > 1) return r.fulfill({ headers: cors, json: lats.map((_, i) => { const x = rawForecast({ days: 2, t0: hourNow() }); const s = x.hourly.time.findIndex((t) => t * 1000 === hourNow()); const cut = (a: unknown[]) => a.slice(s, s + 8); return { hourly: { time: cut(x.hourly.time), precipitation: Array.from({ length: 8 }, (_, h) => ([9, 10, 17, 18, 11].includes(i) ? [0, 0, 3, 8, 12, 5, 0, 0][h] : 0)), precipitation_probability: cut(x.hourly.precipitation_probability) } }; }) });
      return r.fulfill({ headers: cors, json: rawForecast({ t0: hourNow(), ...wetSpell, ...(m.forecast ?? {}) }) });
    }
    if (u.host.startsWith('air-quality')) return r.fulfill({ headers: cors, json: { current: { time: hourNow() / 1000, us_aqi: 62, pm2_5: 17.4, pm10: 24.1 } } });
    if (u.host === 'huggingface.co') {
      if (m.noah === false) return r.fulfill({ status: 503, headers: cors, body: '' });
      const [, a, b] = /bytes=(\d+)-(\d+)/.exec(r.request().headers().range ?? '') ?? []; const s = Number(a ?? 0), e = Math.min(Number(b ?? pm.length - 1), pm.length - 1);
      return r.fulfill({ status: 206, headers: { ...cors, 'access-control-expose-headers': '*', 'content-range': `bytes ${s}-${e}/${pm.length}`, 'content-type': 'application/octet-stream' }, body: pm.subarray(s, e + 1) });
    }
    if (u.host.startsWith('gibs')) {
      if (m.sat === 'bad') return r.fulfill({ status: 404, headers: cors, body: '' });
      if (u.pathname.endsWith('.xml')) { const t = hourNow() - (m.sat === 'old' ? 9 : 1) * H; return r.fulfill({ headers: cors, contentType: 'text/xml', body: `<Domains><Domain>2026-01-01T00:00:00Z/${new Date(t).toISOString()}/PT10M</Domain></Domains>` }); }
      const t = Date.parse(/default\/([^/]+)/.exec(u.pathname)?.[1] ?? '');
      if (m.sat === 'empty' || (m.sat === 'blank' && t > hourNow() - 1.4 * H)) return r.fulfill({ headers: cors, contentType: 'image/png', body: CLEAR }); // listed but not filled in yet
      return r.fulfill({ headers: cors, contentType: 'image/png', body: PNG });
    }
    if (u.host === 'www.panahon.gov.ph') return r.fulfill({ contentType: 'text/html', body: '<h1>PANaHON test page</h1>' });
    if (u.host === 'tiles.openfreemap.org' && m.map !== false) return r.fulfill({ headers: cors, json: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': u.pathname.includes('dark') ? '#1b2a31' : '#d5e1e5' } }] } });
    return r.abort();
  });
  return m;
}
export const seed = (page: Page, kv: Record<string, unknown>) => page.addInitScript((x) => { for (const [k, v] of Object.entries(x)) if (localStorage.getItem(k) === null) localStorage.setItem(k, JSON.stringify(v)); }, { 'wx.intro': { done: true }, ...kv });
