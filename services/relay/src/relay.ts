/**
 * PAGASA relay. Reads PAGASA's public alert feed and bulletin pages and returns them as JSON.
 * It fetches a fixed list of public addresses only, slowly, and shares one copy between all users.
 */
import { OFFICES, type AlertFeed, type Bulletin, type Bulletins, type Office } from '../../../packages/weather-core/src/pagasa';
import { currentAlerts, parseCap, parseFeed, readAdvisory, readCyclone, readRainfall, readSynopsis, readThunderstorm } from '../../../packages/weather-core/src/pagasaParse';

export const FEED = 'http://publicalert.pagasa.dost.gov.ph/feeds/';
const CAP_PREFIX = 'https://src.panahon.gov.ph/cap-tool/output/';
const SITE = 'https://www.pagasa.dost.gov.ph';
const FRESH = 5 * 60_000, KEEP = 24 * 3600, DAYS = 3 * 86_400_000, MAX_CAPS = 30;
const CORS = { 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff' };

export interface Store { get(k: string): Promise<string | null>; put(k: string, v: string, seconds: number): Promise<void> }
export interface Deps { fetch: typeof fetch; store: Store; now: () => number }

async function get(d: Deps, url: string) {
  const r = await d.fetch(url, { headers: { 'user-agent': 'iHANDA/0.2 (public weather safety app)' }, signal: AbortSignal.timeout(12_000) });
  if (!r.ok) throw new Error(`${new URL(url).hostname} answered ${r.status}`);
  return r.text();
}
/** Fresh copy if recent; otherwise fetch; if PAGASA is down, the last good copy with its true time. */
async function cached<T extends { fetchedAt: number }>(d: Deps, key: string, make: () => Promise<T>): Promise<T> {
  const old = await d.store.get(key).then((s) => (s ? (JSON.parse(s) as T) : null));
  if (old && d.now() - old.fetchedAt < FRESH) return old;
  try { const v = await make(); await d.store.put(key, JSON.stringify(v), KEEP); return v; }
  catch (e) { if (old) return old; throw e; }
}

export async function loadAlerts(d: Deps): Promise<AlertFeed> {
  const entries = parseFeed(await get(d, FEED));
  const recent = entries.filter((e) => d.now() - e.updated < DAYS && e.link.startsWith(CAP_PREFIX)).slice(0, MAX_CAPS);
  let unreadable = 0;
  const caps = await Promise.all(recent.map(async (e) => {
    try {
      let t = await d.store.get(e.link); // CAP files do not change once issued
      if (!t) { t = await get(d, e.link); parseCap(t, e); await d.store.put(e.link, t, KEEP); }
      return parseCap(t, e);
    } catch { unreadable++; return null; }
  }));
  return { fetchedAt: d.now(), feedUpdated: entries[0]?.updated ?? null, alerts: currentAlerts(caps.filter((c) => c !== null)), unreadable };
}

export async function loadBulletins(d: Deps, office: Office): Promise<Bulletins> {
  const page = (id: Bulletin['id'], url: string, read: (h: string, u: string) => Bulletin) => [id, url, read] as const;
  const regional = `${SITE}/regional-forecast/${office}`;
  const html = new Map<string, Promise<string>>();
  const items = await Promise.all([
    page('cyclone', `${SITE}/tropical-cyclone/severe-weather-bulletin`, readCyclone), page('advisory', `${SITE}/weather/weather-advisory`, readAdvisory),
    page('rainfall', regional, readRainfall), page('thunderstorm', regional, readThunderstorm), page('synopsis', `${SITE}/weather`, readSynopsis),
  ].map(async ([id, url, read]): Promise<Bulletin> => {
    if (!html.has(url)) html.set(url, get(d, url));
    try { return read(await html.get(url)!, url); } catch { return { id, state: 'unknown', issued: null, text: '', url }; }
  }));
  if (items.every((i) => i.state === 'unknown')) throw new Error('No PAGASA page could be read');
  return { fetchedAt: d.now(), office, items };
}

export async function handle(req: Request, d: Deps): Promise<Response> {
  const u = new URL(req.url), json = (b: unknown, status = 200) => Response.json(b, { status, headers: { ...CORS, 'cache-control': status === 200 ? 'public, max-age=60' : 'no-store' } });
  if (req.method !== 'GET') return json({ error: 'GET only' }, 405);
  try {
    if (u.pathname === '/api/alerts') return json(await cached(d, 'alerts', () => loadAlerts(d)));
    if (u.pathname === '/api/bulletins') {
      const o = u.searchParams.get('office') ?? '';
      if (!Object.hasOwn(OFFICES, o)) return json({ error: 'Unknown office' }, 400);
      return json(await cached(d, `bulletins:${o}`, () => loadBulletins(d, o as Office)));
    }
    return json({ error: 'Not found' }, 404);
  } catch (e) { return json({ error: e instanceof Error ? e.message : 'PAGASA could not be read' }, 502); }
}

