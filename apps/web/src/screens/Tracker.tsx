import { useCallback, useEffect, useState } from 'react';
import { compass, fetchAreaRain, fetchBackupArea, fmt, rainIntensity, type AreaRain } from '@wx/core';
import { MapTabs } from './MapTabs';
import { clients, useApp } from '../lib/app';
import { URLS, relay } from '../config';
import { cacheGet, cacheSet } from '../lib/store';

const RADII = [25, 50, 100];
const size = (mm: number | null) => (mm === null ? 0 : mm < 0.1 ? 3 : mm < 2.5 ? 7 : mm < 7.5 ? 11 : mm < 15 ? 15 : 18);

export function Tracker() {
  const { place, now, online, settings: s } = useApp();
  const [radius, setRadius] = useState(50);
  const [data, setData] = useState<{ key: string; area: AreaRain } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [i, setI] = useState(0);
  const key = `area:${place.lat.toFixed(2)},${place.lon.toFixed(2)},${radius}`;
  const load = useCallback(async (force = false) => {
    setErr(null);
    const old = await cacheGet<AreaRain>(key);
    if (old && !force && Date.now() - old.retrievedAt < 30 * 60_000) return setData({ key, area: old });
    try { const area = await fetchAreaRain(clients.forecast, URLS.forecast, place, radius).catch(async (e) => { if (!navigator.onLine) throw e; return fetchBackupArea(clients.backup, relay, place, radius).catch(() => { throw e; }); }); setData({ key, area }); void cacheSet(key, area); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not load.'); if (old && old.times.at(-1)! + 3_600_000 > Date.now()) setData({ key, area: old }); }
  }, [key]);
  useEffect(() => { setI(0); void load(); }, [load]);
  const a = data?.key === key ? data.area : null;
  const skip = a ? a.times.findIndex((t) => t + 3_600_000 > now) : -1;
  const steps = a && skip >= 0 ? a.times.length - skip : 0;
  const k = Math.min(i, steps - 1) + Math.max(skip, 0);
  const wet = a && steps ? a.points.map((p) => ({ ...p, mm: p.rain[k] ?? null, pc: p.chance[k] ?? null })) : [];
  const near = wet.filter((p) => (p.mm ?? 0) >= 0.1).sort((x, y) => x.distanceKm - y.distanceKm)[0];
  const most = wet.reduce((m, p) => Math.max(m, p.mm ?? 0), 0);
  const missing = wet.some((p) => p.mm === null);
  const say = !near ? (missing ? 'Some rain values are missing for this hour' : 'No rain forecast around you') : near.distanceKm === 0 ? `${rainIntensity(near.mm)} forecast where you are` : `Nearest forecast rain is about ${fmt.distance(near.distanceKm, s.dist)} ${compass(near.bearing)}`;
  const C = 160, S = 118;
  return (
    <div className="page">
      <MapTabs on="tracker" /><header className="top"><h1>Rain around {place.name}</h1></header>
      <p className="note">This is a forecast model, not radar. It cannot see a shower forming right now.</p>
      <div className="seg" role="group" aria-label="Distance">{RADII.map((r) => <button key={r} aria-pressed={r === radius} onClick={() => setRadius(r)}>{fmt.distance(r, s.dist)}</button>)}</div>
      {err && <div className="note bad" role="alert"><b>Couldn’t update</b><p>{online ? err : 'You’re offline.'}</p><button className="btn" onClick={() => void load(true)}>Try again</button></div>}
      {!a && !err && <p role="status">Checking the area…</p>}
      {a && steps > 0 && <>
        <div className="ringwrap">
          <svg viewBox="0 0 320 320" role="img" aria-label={`${say} at ${fmt.hour(a.times[k]!)}.`}>
            {[1 / 3, 2 / 3, 1].map((f) => <circle key={f} className="ring" cx={C} cy={C} r={S * f} />)}
            {[['N', C, 16], ['E', 310, C + 5], ['S', C, 313], ['W', 10, C + 5]].map(([t, x, y]) => <text key={t} className="card" x={x} y={y} textAnchor="middle">{t}</text>)}
            {wet.map((p, n) => { const r = S * (p.distanceKm / radius), b = (p.bearing * Math.PI) / 180, on = (p.mm ?? 0) >= 0.1; return p.mm === null ? null : <circle key={n} className={on ? 'wet' : 'dry'} cx={C + r * Math.sin(b)} cy={C - r * Math.cos(b)} r={size(p.mm)} />; })}
            <circle className="you" cx={C} cy={C} r={4} />
            {[1 / 3, 2 / 3, 1].map((f) => <text key={f} className="km" x={C + S * f * 0.383 + 4} y={C - S * f * 0.924 - 3}>{fmt.distance(radius * f, s.dist)}</text>)}
          </svg>
          <div><h2>{say}</h2><p>{fmt.dayName(a.times[k]!, now)}, {fmt.hour(a.times[k]!)} to {fmt.hour(a.times[k]! + 3_600_000)}. {most >= 0.1 ? `Heaviest nearby is ${fmt.rain(most)} in the hour, ${rainIntensity(most).toLowerCase()}.` : ''}</p>
            <label className="op">Hour<input type="range" min={0} max={steps - 1} value={Math.min(i, steps - 1)} onChange={(e) => setI(+e.target.value)} aria-valuetext={`${fmt.hour(a.times[k]!)}. ${say}`} /></label>
            <p className="key"><svg width="112" height="24" aria-hidden="true"><circle className="dry" cx="8" cy="12" r="3" /><circle className="wet" cx="28" cy="12" r="5" /><circle className="wet" cx="54" cy="12" r="8" /><circle className="wet" cx="88" cy="12" r="11" /></svg>Dry to heavy</p></div>
        </div>
        <p className="source">{a.source === 'MET Norway' ? 'Backup forecast by MET Norway, CC BY 4.0, because the main service is busy' : 'Weather data by Open-Meteo.com'}. Received {fmt.ago(a.retrievedAt, now)}. Samples {a.points.length} points. Distances under 25 km are not offered because the model is too coarse to tell them apart.</p></>}
      {a && steps === 0 && <p className="note bad">This saved check has run out. Connect to update it.</p>}
      <section><h2>Tropical cyclones</h2><p>PAGASA’s current cyclone bulletin is on the <a href="#/alerts">Alerts</a> tab. Track maps are not in this version.</p></section>
    </div>
  );
}
