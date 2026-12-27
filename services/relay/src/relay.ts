/**
 * PAGASA relay. Reads PAGASA's public alert feed and bulletin pages and returns them as JSON.
 * It fetches a fixed list of public addresses only, slowly, and shares one copy between all users.
 */
import type { Coordinates } from '../../../packages/weather-core/src/types';
import { offset } from '../../../packages/weather-core/src/openMeteo';
import { AREA_SPEC, rainHours, type AreaReply } from '../../../packages/weather-core/src/metno';
import PLACES from '../../../apps/web/public/data/places-ph.json' with { type: 'json' };
import { inCoverage, whereIs, type PlaceRow } from '../../../packages/weather-core/src/places';
import { tidyNews, type NewsFeed } from '../../../packages/weather-core/src/news';
import { parseGdelt, parseRss } from '../../../packages/weather-core/src/newsParse';
import { OFFICES, activeAlerts, heavyRainNotice, inPolygon, issuedTime, officeFor, type Notice, type AlertFeed, type Bulletin, type Bulletins, type Office } from '../../../packages/weather-core/src/pagasa';
import { currentAlerts, parseCap, parseFeed, readAdvisory, readCyclone, readRainfall, readSynopsis, readThunderstorm } from '../../../packages/weather-core/src/pagasaParse';

export const FEED = 'http://publicalert.pagasa.dost.gov.ph/feeds/';
const CAP_PREFIX = 'https://src.panahon.gov.ph/cap-tool/output/';
const SITE = 'https://www.pagasa.dost.gov.ph';
const FRESH = 5 * 60_000, KEEP = 24 * 3600, DAYS = 3 * 86_400_000, MAX_CAPS = 30;
const UA = 'iHANDA/0.4 https://ihanda.nolealtohka.workers.dev https://github.com/castelnoleal/iHANDA';
const CORS = { 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff' };

export interface Store { get(k: string): Promise<string | null>; put(k: string, v: string, seconds: number): Promise<void>; getBytes(k: string): Promise<ArrayBuffer | null>; putBytes(k: string, v: ArrayBuffer, seconds: number): Promise<void> }
export interface Deps { fetch: typeof fetch; store: Store; now: () => number }

async function get(d: Deps, url: string) {
  const r = await d.fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(12_000) });
  if (!r.ok) throw new Error(`${new URL(url).hostname} answered ${r.status}`);
  return r.text();
}
/** Fresh copy if recent; otherwise fetch; if PAGASA is down, the last good copy with its true time. */
async function cached<T extends { fetchedAt: number }>(d: Deps, key: string, make: () => Promise<T>, fresh = FRESH): Promise<T> {
  const old = await d.store.get(key).then((s) => (s ? (JSON.parse(s) as T) : null));
  if (old && d.now() - old.fetchedAt < fresh) return old;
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

/** Public RSS feeds. A feed that fails is skipped and reported. */
export const FEEDS = ['https://www.philstar.com/rss/headlines', 'https://www.philstar.com/rss/nation', 'https://www.inquirer.net/fullfeed', 'https://www.rappler.com/feed/', 'https://data.gmanetwork.com/gno/rss/news/feed.xml', 'https://mindanews.com/feed/', 'https://pia.gov.ph/news/feed.rss'];
const GDELT = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent('(flood OR typhoon OR landslide OR storm OR earthquake OR PAGASA OR evacuation) sourcecountry:philippines')}&mode=artlist&format=json&maxrecords=75&timespan=2d&sort=datedesc`;
export async function loadNews(d: Deps): Promise<NewsFeed> {
  const working: string[] = [], failed: string[] = [];
  const all = await Promise.all([...FEEDS, GDELT].map(async (u) => {
    const name = new URL(u).hostname.replace(/^www\./, '');
    try { const r = (u === GDELT ? parseGdelt : parseRss)(await get(d, u)); working.push(name); return r; } catch { failed.push(name); return []; }
  }));
  if (!working.length) throw new Error('No news source answered');
  return { fetchedAt: d.now(), items: tidyNews(all.flat(), d.now()).slice(0, 120), working, failed };
}

/** Sites the app may show inside itself: the news feeds it already lists, and PAGASA's live map. */
const FRAMEABLE = ['philstar.com', 'inquirer.net', 'rappler.com', 'gmanetwork.com', 'mindanews.com', 'pia.gov.ph', 'panahon.gov.ph'];
/** Reads a page's own headers to see whether its owner lets other apps embed it. The answer is respected, never worked around. */
export async function frameRule(d: Deps, raw: string): Promise<{ fetchedAt: number; embed: 'yes' | 'no' | 'unknown' }> {
  const r = await d.fetch(raw, { headers: { 'user-agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(10_000) });
  void r.body?.cancel(); const xfo = r.headers.get('x-frame-options'), anc = /frame-ancestors([^;]*)/i.exec(r.headers.get('content-security-policy') ?? '')?.[1]?.trim();
  if (!r.ok) return { fetchedAt: d.now(), embed: 'unknown' };
  return { fetchedAt: d.now(), embed: anc !== undefined ? (/(^|\s)(\*|https:)(\s|$)/.test(anc) ? 'yes' : 'no') : xfo ? 'no' : 'yes' };
}

/** Feed for instApped's background checker: the newest PAGASA alert, heavy rainfall warning or cyclone bulletin for a place. */
export async function loadNotice(d: Deps, at: Coordinates | null) {
  const here = at ? whereIs(PLACES as PlaceRow[], at) : null, quiet = <T,>(p: Promise<T>) => p.catch(() => null);
  const [feed, cyclone, rain] = await Promise.all([
    at ? quiet(cached(d, 'alerts', () => loadAlerts(d))) : null,
    quiet(cached(d, 'cyclone', async () => ({ fetchedAt: d.now(), b: readCyclone(await get(d, `${SITE}/tropical-cyclone/severe-weather-bulletin`), '') }))),
    here ? quiet(cached(d, `bulletins:${officeFor(here.region, here.area)}`, () => loadBulletins(d, officeFor(here.region, here.area)))) : null,
  ]);
  if (!feed && !cyclone && !rain) throw new Error('PAGASA could not be read'); // the phone tries again later
  const found: Notice[] = (feed && at ? activeAlerts(feed, d.now()) : []).filter((x) => x.areas.some((r) => r.polygons.some((p) => inPolygon(at!, p))))
    .map((a) => ({ id: `pagasa-${a.id}`, title: `PAGASA: ${a.event || 'Alert'}`, body: a.headline || a.title, time: a.sent }));
  const heavy = here && heavyRainNotice(rain?.items.find((x) => x.id === 'rainfall'), here, d.now());
  if (heavy) found.push(heavy);
  const c = cyclone?.b;
  if (c?.state === 'issued' && c.issued) found.push({ id: `tc-${c.issued}`, title: 'PAGASA: Tropical cyclone bulletin', body: `${c.text.split('\n').slice(0, 3).join('. ')}. Open iHANDA for details.`, time: issuedTime(c.issued) ?? 0 });
  const top = found.sort((x, y) => y.time - x.time)[0];
  if (!top) return {}; // nothing to announce
  const more = found.length - 1;
  return { announcement: { id: top.id, title: top.title, body: more ? `${top.body} ${more} more PAGASA ${more === 1 ? 'notice applies' : 'notices apply'} to you.` : top.body, url: '' } };
}

/** Rain around a place. Points snap to a 0.05 degree grid (about 5 km) so neighbours share saved copies. */
export async function loadArea(d: Deps, c: Coordinates, radius: number): Promise<AreaReply> {
  const snap = (n: number) => (Math.round(n * 20) / 20).toFixed(2);
  const home = { lat: Number(snap(c.lat)), lon: Number(snap(c.lon)) }; // everyone in one square asks for the same points
  const seen = new Map<string, Promise<{ fetchedAt: number; h: [number, number][] }>>();
  const got = await Promise.all(AREA_SPEC.map((s) => {
    const p = offset(home, radius * s.f, s.bearing), k = `lat=${snap(p.lat)}&lon=${snap(p.lon)}`;
    if (!seen.has(k)) seen.set(k, cached(d, `rain:${k}`, async () => ({ fetchedAt: d.now(), h: rainHours(JSON.parse(await get(d, `https://api.met.no/weatherapi/locationforecast/2.0/compact?${k}`))) }), 3 * 3_600_000));
    return seen.get(k)!.catch(() => null);
  }));
  const ok = got.filter((x) => x !== null);
  if (!got[0] || ok.length < 12) throw new Error('The backup rain check did not answer');
  const start = Math.floor(d.now() / 3_600_000) * 3_600_000, times = Array.from({ length: 7 }, (_, i) => start + i * 3_600_000);
  return { fetchedAt: Math.min(...ok.map((x) => x.fetchedAt)), times, rain: got.map((x) => { const m = new Map(x?.h ?? []); return times.map((t) => m.get(t) ?? null); }) };
}

export const NOAH = 'https://huggingface.co/datasets/bettergovph/project-noah-hazard-maps/resolve/main/PMTiles/noah_hazard_maps.pmtiles';
const MAX_PIECE = 12_000_000, YEARISH = 30 * 24 * 3600;
/** Passes through one piece of the Project NOAH map file, as an ordinary cacheable reply. */
async function noahPiece(d: Deps, path: string): Promise<Response> {
  const m = /^\/api\/noah\/(\d{1,11})-(\d{1,8})$/.exec(path), from = Number(m?.[1]), len = Number(m?.[2]);
  if (!m || len < 1 || len > MAX_PIECE) return Response.json({ error: 'Bad range' }, { status: 400, headers: CORS });
  const head = { ...CORS, 'content-type': 'application/octet-stream', 'cache-control': `public, max-age=${YEARISH}, immutable` };
  const hit = await d.store.getBytes(path); if (hit) return new Response(hit, { headers: head });
  const r = await d.fetch(NOAH, { headers: { range: `bytes=${from}-${from + len - 1}`, 'user-agent': UA }, signal: AbortSignal.timeout(25_000) });
  if (r.status !== 206) throw new Error(`Hazard map host answered ${r.status}`);
  const b = await r.arrayBuffer(); if (b.byteLength > len) throw new Error('Hazard map host sent the wrong piece');
  await d.store.putBytes(path, b, YEARISH);
  return new Response(b, { headers: head });
}
const place = (u: URL): Coordinates | null => {
  const [lat, lon] = ['lat', 'lon'].map((k) => { const v = u.searchParams.get(k); return v && /^-?\d{1,3}(\.\d+)?$/.test(v) ? Math.round(Number(v) * 100) / 100 : NaN; });
  const c = { lat: lat!, lon: lon! }; return inCoverage(c) ? c : null;
};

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
    if (u.pathname === '/api/news') return json(await cached(d, 'news2', () => loadNews(d), 15 * 60_000));
    if (u.pathname === '/api/frame') {
      let t: URL; try { t = new URL(u.searchParams.get('url') ?? ''); } catch { return json({ error: 'Bad address' }, 400); }
      if (t.protocol !== 'https:' || t.port || t.username || !FRAMEABLE.some((h) => t.hostname === h || t.hostname.endsWith(`.${h}`))) return json({ error: 'Not a listed site' }, 400);
      return json(await cached(d, `frame:${t.origin}${t.pathname}`, () => frameRule(d, t.href), 24 * 3_600_000));
    }
    if (u.pathname.startsWith('/api/noah/')) return await noahPiece(d, u.pathname);
    if (u.pathname === '/api/notify') return json(await loadNotice(d, place(u)));
    if (u.pathname === '/api/area') {
      const c = place(u), radius = Number(u.searchParams.get('radius')); if (!c || ![25, 50, 100].includes(radius)) return json({ error: 'Bad area' }, 400);
      return json(await loadArea(d, c, radius));
    }
    if (u.pathname === '/api/forecast') {
      const c = place(u); if (!c) return json({ error: 'Outside the Philippines' }, 400);
      // MET Norway asks for at least 3 hours of caching outside the Nordic countries.
      const f = await cached(d, `metno:${c.lat},${c.lon}`, async () => ({ fetchedAt: d.now(), f: JSON.parse(await get(d, `https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${c.lat}&lon=${c.lon}`)) }), 3 * 3_600_000);
      return json(f); // carries the true fetch time
    }
    return json({ error: 'Not found' }, 404);
  } catch (e) { return json({ error: e instanceof Error ? e.message : 'The source could not be read' }, 502); }
}

