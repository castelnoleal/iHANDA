/** Network stand-ins for tests. Values are invented and never ship in the app. */
import type { Page } from '@playwright/test';
import { rawForecast } from '../../../packages/weather-core/test/fixture.ts';
const H = 3_600_000;
export const hourNow = () => Math.floor(Date.now() / H) * H;
export const wetSpell = { days: 14, rain: (h: number) => (h >= 3 && h < 7 ? [1.2, 5.4, 9.1, 2.2][h - 3]! : h >= 27 && h < 30 ? 2.4 : 0), chance: (h: number) => (h >= 3 && h < 7 ? [55, 72, 86, 60][h - 3]! : h >= 27 && h < 30 ? 58 : 12) };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const cors = { 'access-control-allow-origin': '*' };
export interface Mock { forecast?: object; forecastStatus?: number; sat?: 'ok' | 'bad' | 'old'; map?: boolean; calls: string[] }
export async function mock(page: Page, o: Partial<Mock> = {}): Promise<Mock> {
  const m: Mock = { calls: [], ...o };
  await page.route(/^https:\/\//, async (r) => {
    const u = new URL(r.request().url()); m.calls.push(u.href);
    if (u.host === 'api.open-meteo.com') {
      if (m.forecastStatus) return r.fulfill({ status: m.forecastStatus, headers: cors, json: { error: true, reason: 'test' } });
      const lats = u.searchParams.get('latitude')!.split(',');
      if (lats.length > 1) return r.fulfill({ headers: cors, json: lats.map((_, i) => { const x = rawForecast({ days: 2, t0: hourNow() }); const s = x.hourly.time.findIndex((t) => t * 1000 === hourNow()); const cut = (a: unknown[]) => a.slice(s, s + 8); return { hourly: { time: cut(x.hourly.time), precipitation: Array.from({ length: 8 }, (_, h) => ([9, 10, 17, 18, 11].includes(i) ? [0, 0, 3, 8, 12, 5, 0, 0][h] : 0)), precipitation_probability: cut(x.hourly.precipitation_probability) } }; }) });
      return r.fulfill({ headers: cors, json: rawForecast({ t0: hourNow(), ...wetSpell, ...(m.forecast ?? {}) }) });
    }
    if (u.host.startsWith('air-quality')) return r.fulfill({ headers: cors, json: { current: { time: hourNow() / 1000, us_aqi: 62, pm2_5: 17.4, pm10: 24.1 } } });
    if (u.host.startsWith('gibs')) {
      if (m.sat === 'bad') return r.fulfill({ status: 404, headers: cors, body: '' });
      if (u.pathname.endsWith('.xml')) { const t = hourNow() - (m.sat === 'old' ? 9 : 1) * H; return r.fulfill({ headers: cors, contentType: 'text/xml', body: `<Domains><Domain>2026-01-01T00:00:00Z/${new Date(t).toISOString()}/PT10M</Domain></Domains>` }); }
      return r.fulfill({ headers: cors, contentType: 'image/png', body: PNG });
    }
    if (u.host === 'tiles.openfreemap.org' && m.map !== false) return r.fulfill({ headers: cors, json: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': u.pathname.includes('dark') ? '#1b2a31' : '#d5e1e5' } }] } });
    return r.abort();
  });
  return m;
}
export const seed = (page: Page, kv: Record<string, unknown>) => page.addInitScript((x) => { for (const [k, v] of Object.entries(x)) if (localStorage.getItem(k) === null) localStorage.setItem(k, JSON.stringify(v)); }, { 'wx.intro': { done: true }, ...kv });
