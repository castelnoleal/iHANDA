import { useCallback, useEffect, useRef, useState } from 'react';
import { PMTiles } from 'pmtiles';
import { ProviderError, activeAlerts, assessHazards, checkBulletins, checkFeed, covers, fetchNews, mergeNews, nearestPlace, officeFor, type AlertFeed, type Bulletins, type HazardReport, type NewsItem } from '@wx/core';
import { clients, loadPlaces, useApp, type Place } from './app';
import { cacheGet, cacheSet } from './store';
import { URLS, relay } from '../config';

export interface Remote<T> { data: T | null; error: string | null; loading: boolean; reload: () => void }
/** Saved copy first, then a refresh when it is older than `maxAge`. Shared by every screen that asks for the same key. */
function useRemote<T>(key: string | null, maxAge: number, load: () => Promise<T>, at: (t: T) => number, every?: number): Remote<T> {
  const [s, set] = useState<{ key: string | null; data: T | null; error: string | null; loading: boolean }>({ key, data: null, error: null, loading: true });
  const fn = useRef(load); fn.current = load; const live = useRef<string | null>(null);
  const go = useCallback(async (force: boolean) => {
    if (!key) return;
    live.current = key; const mine = () => live.current === key;
    const old = await cacheGet<T>(key); if (!mine()) return;
    const fresh = old && Date.now() - at(old) < maxAge;
    set({ key, data: old ?? null, error: null, loading: force || !fresh });
    if (fresh && !force) return;
    try { const data = await once(key, () => fn.current()); void cacheSet(key, data); if (mine()) set({ key, data, error: null, loading: false }); }
    catch (e) { if (mine()) set({ key, data: old ?? null, error: e instanceof Error ? e.message : 'Could not load.', loading: false }); }
  }, [key, maxAge]);
  useEffect(() => {
    void go(false);
    const f = () => { if (!document.hidden && navigator.onLine) void go(false); };
    const t = every ? setInterval(f, every) : undefined;
    if (every) { document.addEventListener('visibilitychange', f); addEventListener('online', f); }
    return () => { live.current = null; clearInterval(t); document.removeEventListener('visibilitychange', f); removeEventListener('online', f); };
  }, [go, every]);
  const ok = s.key === key;
  return { data: ok ? s.data : null, error: ok ? s.error : null, loading: ok ? s.loading : true, reload: () => void go(true) };
}
const flying = new Map<string, Promise<unknown>>();
function once<T>(k: string, f: () => Promise<T>): Promise<T> {
  const p = (flying.get(k) as Promise<T> | undefined) ?? f().finally(() => flying.delete(k)); flying.set(k, p); return p;
}

export const loadAlerts = async () => clients.pagasa.request(`${await relay()}/api/alerts`, async (r) => checkFeed(await r.json()));
const MIN = 60_000;
export function useAlerts() {
  const { now, place, settings } = useApp();
  const every = (settings.lowData ? 15 : 5) * MIN;
  const r = useRemote<AlertFeed>('pagasa:alerts', every - 5_000, loadAlerts, (d) => d.fetchedAt, every);
  const active = r.data ? activeAlerts(r.data, now) : [];
  return { ...r, here: active.filter((a) => covers(a, place, place.area)), elsewhere: active.filter((a) => !covers(a, place, place.area)), old: r.data ? now - r.data.fetchedAt > 30 * MIN : false };
}
export function useBulletins() {
  const { place, settings } = useApp();
  const [office, setOffice] = useState<ReturnType<typeof officeFor> | null>(null);
  useEffect(() => { let on = true; loadPlaces().then((rows) => { const n = nearestPlace(rows, place), row = n && rows.find((x) => x[0] === n.name && x[3] === n.lat && x[4] === n.lon); if (on) setOffice(officeFor(row?.[2] ?? '', place.area)); }, () => { if (on) setOffice(officeFor('', place.area)); }); return () => { on = false; }; }, [place]);
  const every = (settings.lowData ? 30 : 10) * MIN;
  return useRemote<Bulletins>(office && `pagasa:${office}`, every - 5_000, async () => clients.pagasa.request(`${await relay()}/api/bulletins?office=${office}`, async (r) => checkBulletins(await r.json())), (d) => d.fetchedAt, every);
}

let noah: PMTiles | null = null;
export async function checkHazards(p: { lat: number; lon: number }): Promise<HazardReport> {
  try {
    noah ??= new PMTiles(URLS.noah);
    const r = await assessHazards(async (z, x, y) => (await noah!.getZxy(z, x, y, AbortSignal.timeout(25_000)))?.data, p);
    clients.noah.report(null); return r;
  } catch { noah = null; const m = navigator.onLine ? 'The Project NOAH map file could not be read.' : 'You’re offline.'; clients.noah.report(m); throw new ProviderError('server', m); }
}
type Saved<T> = { t: number; v: T };
/** Hazard maps are static, so a result is kept for 30 days. */
export function useHazards() {
  const { place } = useApp();
  const r = useRemote<Saved<HazardReport>>(`noah:${place.lat.toFixed(4)},${place.lon.toFixed(4)}`, 30 * 24 * 60 * MIN, async () => ({ t: Date.now(), v: await checkHazards(place) }), (d) => d.t);
  return { ...r, data: r.data?.v ?? null };
}
/** The news index allows about one request every five seconds, so local and national are asked in turn. */
let lastAsk = 0;
async function ask(p: Pick<Place, 'name' | 'area'> | null) {
  const wait = Math.max(0, lastAsk + 5_500 - Date.now()); lastAsk = Date.now() + wait;
  if (wait) await new Promise((r) => setTimeout(r, wait));
  return fetchNews(clients.news, URLS.news, p);
}
export function useNews() {
  const { place, settings } = useApp();
  const age = (settings.lowData ? 60 : 20) * MIN;
  const local = useRemote<Saved<NewsItem[]>>(`news:${place.name}|${place.area}`, age, async () => ({ t: Date.now(), v: await ask(place) }), (d) => d.t);
  const nat = useRemote<Saved<NewsItem[]>>(local.loading ? null : 'news:ph', age, async () => ({ t: Date.now(), v: await ask(null) }), (d) => d.t);
  return { local: local.data?.v ?? null, all: mergeNews(local.data?.v ?? [], nat.data?.v ?? []), checked: local.data?.t ?? nat.data?.t ?? null, loading: local.loading, more: nat.loading, error: local.error ?? nat.error, reload: () => { local.reload(); } };
}
