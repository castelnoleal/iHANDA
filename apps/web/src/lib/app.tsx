import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ResilientClient, distanceKm, fetchAirQuality, freshness, metNorway, inCoverage, nearestPlace, openMeteo, type AirQuality, type Coordinates, type DistUnit, type Forecast, type Freshness, type PlaceRow, type ProviderHealth, type TempUnit, type WindUnit } from '@wx/core';
import { URLS, relay } from '../config';
import { cacheDelete, cacheGet, cacheSet, loadLocal, saveLocal } from './store';

export interface Place extends Coordinates { id: string; name: string; area: string; label?: 'home' | 'work'; gps?: boolean; accuracy?: number }
export const PANELS = { tips: 'What to bring', satellite: 'Satellite clouds', hazards: 'Project NOAH hazards', news: 'News', heat: 'Heat index', details: 'Current details', sun: 'Sun and moon', air: 'Air quality' } as const;
export type PanelId = keyof typeof PANELS;
export interface Settings { theme: 'system' | 'light' | 'dark' | 'amoled' | 'contrast'; text: 'normal' | 'large' | 'larger'; temp: TempUnit; wind: WindUnit; dist: DistUnit; reduceMotion: boolean; lowData: boolean; hidden: PanelId[]; notify: boolean }
const DEFAULTS: Settings = { theme: 'system', text: 'normal', temp: 'C', wind: 'kmh', dist: 'km', reduceMotion: false, lowData: false, hidden: [], notify: false };
const MANILA: Place = { id: 'default', name: 'Manila', area: 'Metro Manila', lat: 14.6042, lon: 120.9822 };

const healthListeners = new Set<() => void>();
const health: Record<string, ProviderHealth> = {};
const mk = (id: string) => { const c = new ResilientClient(id, { onChange: (h) => { health[id] = h; healthListeners.forEach((f) => f()); } }); health[id] = c.health; return c; };
export const clients = { forecast: mk('forecast'), air: mk('air'), backup: mk('backup'), satellite: mk('satellite'), pagasa: mk('pagasa'), noah: mk('noah'), news: mk('news') };
export function useHealth() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); healthListeners.add(f); return () => { healthListeners.delete(f); }; }, []);
  return health;
}
const provider = openMeteo(clients.forecast, URLS.forecast);
const backup = metNorway(clients.backup, relay);
export const checkBackup = (at: Coordinates) => backup.fetchForecast(at, { days: 9 });

let placesP: Promise<PlaceRow[]> | null = null;
export const loadPlaces = (): Promise<PlaceRow[]> => (placesP ??= fetch('./data/places-ph.json').then((r) => { if (!r.ok) throw new Error('places'); return r.json(); }).catch((e) => { placesP = null; throw e; }));

export type LocateError = 'denied' | 'unavailable' | 'timeout' | 'outside' | 'unsupported';
export const LOCATE_TEXT: Record<LocateError, string> = {
  denied: 'Location is blocked for this app. Allow it in your phone’s settings, or search for a place below.',
  unavailable: 'Your phone could not find its location. Check that location is on, or search for a place below.',
  timeout: 'Finding your location took too long. Try again outdoors, or search for a place below.',
  outside: 'You appear to be outside the Philippines, which is the only area covered.',
  unsupported: 'This browser cannot share your location. Search for a place below.',
};
export async function locate(): Promise<Place> {
  if (!('geolocation' in navigator)) throw 'unsupported' as LocateError;
  const pos = await new Promise<GeolocationPosition>((res, rej) => navigator.geolocation.getCurrentPosition(res, (e) => rej((e.code === 1 ? 'denied' : e.code === 3 ? 'timeout' : 'unavailable') as LocateError), { enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000 }));
  const c = { lat: pos.coords.latitude, lon: pos.coords.longitude };
  if (!inCoverage(c)) throw 'outside' as LocateError;
  return { id: 'gps', gps: true, accuracy: pos.coords.accuracy, ...(await namePoint(c)) };
}
/** Exact coordinates stay on the device, for hazard checks. Everything sent out is rounded in weather-core. */
export async function namePoint(c: Coordinates): Promise<Pick<Place, 'name' | 'area' | 'lat' | 'lon'>> {
  const lat = Math.round(c.lat * 1e5) / 1e5, lon = Math.round(c.lon * 1e5) / 1e5;
  const n = await loadPlaces().then((r) => nearestPlace(r, c), () => null);
  return { lat, lon, name: n ? (n.km > 5 ? `Near ${n.name}` : n.name) : `${lat.toFixed(2)}, ${lon.toFixed(2)}`, area: n?.area ?? 'At sea or unnamed' };
}

type Load = 'idle' | 'loading' | 'error';
interface Ctx {
  now: number; online: boolean; settings: Settings; set: (p: Partial<Settings>) => void;
  place: Place; saved: Place[]; choose: (p: Place) => void; save: (p: Place) => void; remove: (id: string) => void; label: (id: string, l?: Place['label']) => void; reset: () => void;
  forecast: Forecast | null; air: AirQuality | null; fresh: Freshness | null; load: Load; error: string | null; refresh: () => Promise<void>; firstRun: boolean; dismissIntro: () => void; dark: boolean;
}
const C = createContext<Ctx>(null!);
export const useApp = () => useContext(C);
const spot = (p: Coordinates) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`;
const key = (p: Coordinates) => `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`;

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setS] = useState(() => loadLocal('wx.settings', DEFAULTS));
  const [place, setPlace] = useState<Place>(() => loadLocal('wx.place', MANILA));
  const [saved, setSaved] = useState<Place[]>(() => loadLocal<Place[]>('wx.saved', []));
  const [intro, setIntro] = useState(() => !loadLocal('wx.intro', { done: false }).done);
  const [now, setNow] = useState(Date.now);
  const [online, setOnline] = useState(navigator.onLine);
  const [data, setData] = useState<{ key: string; forecast: Forecast | null; air: AirQuality | null }>({ key: '', forecast: null, air: null });
  const [load, setLoad] = useState<Load>('idle');
  const [error, setError] = useState<string | null>(null);
  const [sysDark, setSysDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  const k = key(place);
  const job = useRef<AbortController | null>(null);

  useEffect(() => { saveLocal('wx.settings', settings); }, [settings]);
  useEffect(() => { saveLocal('wx.place', place); }, [place]);
  useEffect(() => { saveLocal('wx.saved', saved); }, [saved]);
  const dark = settings.theme === 'dark' || settings.theme === 'amoled' || (settings.theme === 'system' && sysDark);
  useEffect(() => {
    const m = matchMedia('(prefers-color-scheme: dark)'); const f = () => setSysDark(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f);
  }, []);
  useEffect(() => {
    const d = document.documentElement;
    d.dataset.theme = settings.theme === 'system' ? (sysDark ? 'dark' : 'light') : settings.theme;
    d.dataset.text = settings.text; d.dataset.motion = settings.reduceMotion ? 'reduced' : '';
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(d).getPropertyValue('--bg').trim());
  }, [settings, sysDark]);

  const refresh = useCallback(async () => {
    job.current?.abort();
    const ac = (job.current = new AbortController());
    setLoad('loading'); setError(null);
    const at = { lat: place.lat, lon: place.lon };
    if (!settings.lowData && !settings.hidden.includes('air')) {
      fetchAirQuality(clients.air, URLS.air, at).then((air) => { if (!ac.signal.aborted) { setData((d) => (d.key === k ? { ...d, air } : d)); void cacheSet(`air:${k}`, air); } }, () => {});
    }
    try {
      const forecast = await provider.fetchForecast(at, { days: settings.lowData ? 7 : 14, signal: ac.signal }).catch(async (e) => {
        if (ac.signal.aborted || !navigator.onLine) throw e;
        return backup.fetchForecast(at, { days: 9, signal: ac.signal }).catch(() => { throw e; }); // both failed: report the main one
      });
      if (ac.signal.aborted) return;
      setData((d) => ({ key: k, forecast, air: d.key === k ? d.air : null })); setNow(Date.now()); setLoad('idle');
      void cacheSet(`fc:${k}`, forecast);
    } catch (e) {
      if (ac.signal.aborted) return;
      setError(e instanceof Error ? e.message : 'The forecast could not be loaded.'); setLoad('error');
    }
  }, [k, settings.lowData, settings.hidden, place.lat, place.lon]);
  const refreshRef = useRef(refresh); refreshRef.current = refresh;
  const dataRef = useRef(data); dataRef.current = data;
  const every = settings.lowData ? 60 : 30;

  // Show the saved copy first, then fetch if it is old enough to be worth the data.
  useEffect(() => {
    let live = true;
    job.current?.abort(); setError(null); setLoad('loading');
    void Promise.all([cacheGet<Forecast>(`fc:${k}`), cacheGet<AirQuality>(`air:${k}`)]).then(([f, a]) => {
      if (!live) return;
      setData({ key: k, forecast: f ?? null, air: a ?? null });
      if (!f || Date.now() - f.meta.retrievedAt > 20 * 60_000) void refreshRef.current(); else setLoad('idle');
    });
    return () => { live = false; };
  }, [k]);

  useEffect(() => {
    const due = () => { const t = dataRef.current.forecast?.meta.retrievedAt ?? 0; return Date.now() - t > every * 60_000; };
    const tick = () => { setNow(Date.now()); if (!document.hidden && navigator.onLine && due()) void refreshRef.current(); };
    const timer = setInterval(tick, 60_000);
    const net = () => { setOnline(navigator.onLine); tick(); };
    document.addEventListener('visibilitychange', tick); addEventListener('online', net); addEventListener('offline', net);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); removeEventListener('online', net); removeEventListener('offline', net); };
  }, [every]);

  // When following the phone, look again on return to the app and move only for a real change.
  const placeRef = useRef(place); placeRef.current = place;
  useEffect(() => {
    let last = 0;
    const f = () => {
      if (document.hidden || !placeRef.current.gps || Date.now() - last < 600_000) return;
      last = Date.now();
      locate().then((p) => { if (placeRef.current.gps && distanceKm(p, placeRef.current) > 3) setPlace(p); }, () => {});
    };
    f(); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f);
  }, []);

  const forecast = data.key === k ? data.forecast : null;
  const v = useMemo<Ctx>(() => ({
    now, online, settings, set: (p) => setS((s) => ({ ...s, ...p })), dark,
    place, saved, choose: setPlace,
    save: (p) => setSaved((s) => (s.some((x) => spot(x) === spot(p)) ? s : [...s, { id: spot(p), name: p.name, area: p.area, lat: p.lat, lon: p.lon }])),
    remove: (id) => setSaved((s) => { const x = s.find((q) => q.id === id); if (x) { void cacheDelete(`fc:${key(x)}`); void cacheDelete(`air:${key(x)}`); } return s.filter((q) => q.id !== id); }),
    label: (id, l) => setSaved((s) => s.map((q) => (q.id === id ? { ...q, label: l } : q.label === l ? { ...q, label: undefined } : q))),
    reset: () => { setSaved([]); setPlace(MANILA); },
    forecast, air: data.key === k ? data.air : null, fresh: forecast ? freshness(forecast.meta.retrievedAt, forecast.meta.validTo, now) : null,
    load, error, refresh, firstRun: intro, dismissIntro: () => { setIntro(false); saveLocal('wx.intro', { done: true }); },
  }), [now, online, settings, dark, place, saved, forecast, data, k, load, error, refresh, intro]);
  return <C.Provider value={v}>{children}</C.Provider>;
}
