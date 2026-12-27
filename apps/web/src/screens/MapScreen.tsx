import { useEffect, useRef, useState } from 'react';
import { Layers, LocateFixed, Pause, Play } from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
type GLMap = maplibregl.Map;
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { Protocol } from 'pmtiles';
import { SharedPromiseCache } from 'pmtiles';
import { noahTiles } from '../lib/ph';
import { HIMAWARI_IR, NOAH_LAYERS, fmt, inCoverage, satelliteTiles, type Coordinates, type NoahLayer } from '@wx/core';
import { LOCATE_TEXT, clients, locate, namePoint, useApp, type LocateError, type Place } from '../lib/app';
import { useSatellite, useStep } from '../lib/sat';
import { SatLoop } from '../ui/SatLoop';
import { MapTabs } from './MapTabs';
import { URLS } from '../config';
import { useAlerts } from '../lib/ph';
maplibregl.setWorkerUrl(workerUrl);
const pm = new Protocol(); pm.add(noahTiles);
maplibregl.addProtocol('pmtiles', pm.tile);
const RAMP = { flood: ['#9CC9F0', '#3F86D2', '#123F8C'], landslide: ['#F3D98B', '#E0912F', '#8A3B0C'], surge: ['#A9E3D2', '#2FA58B', '#0B5A4A'] };

/** Philippine Area of Responsibility, standard corner points. Check against PAGASA before relying on it. */
const PAR = [[115, 5], [115, 15], [120, 21], [120, 25], [135, 25], [135, 5], [115, 5]];

export default function MapScreen() {
  const { place, saved, choose, dark, online, settings, now } = useApp();
  const [clouds, setClouds] = useState(true), sat = useSatellite(clouds), [gaps, setGaps] = useState(false);
  const [play, setPlay] = useState(!settings.reduceMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [at, setAt] = useStep(sat.frames.length, play && clouds), time = clouds ? sat.frames[at] : undefined;
  const el = useRef<HTMLDivElement>(null), map = useRef<GLMap | null>(null);
  const [ready, setReady] = useState(0);
  const [fail, setFail] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [panel, setPanel] = useState(false);
  const [opacity, setOpacity] = useState(0.75);
  const [par, setPar] = useState(true);
  const [noah, setNoah] = useState<NoahLayer | ''>('');
  const [noahBad, setNoahBad] = useState(false);
  const alerts = useAlerts();
  const zones = [...alerts.here, ...alerts.elsewhere].flatMap((a) => a.areas.flatMap((x) => x.polygons));
  const zoneKey = JSON.stringify([...alerts.here, ...alerts.elsewhere].map((a) => a.id));
  const [picked, setPicked] = useState<Place | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    setFail(null); setReady(0);
    let m: GLMap;
    try {
      m = new maplibregl.Map({ container: el.current!, style: dark ? URLS.mapDark : URLS.mapLight, center: [place.lon, place.lat], zoom: 5.6, minZoom: 3.5, maxZoom: 15, attributionControl: { compact: true }, fadeDuration: settings.reduceMotion ? 0 : 200 });
    } catch { setFail('This device cannot draw the map. The rest of the app still works.'); return; }
    map.current = m;
    m.addControl(new maplibregl.ScaleControl({ unit: settings.dist === 'mi' ? 'imperial' : 'metric' }), 'bottom-left');
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), 'top-right');
    let loaded = false;
    m.on('load', () => { loaded = true; setReady((n) => n + 1); });
    m.on('error', (e) => {
      if (!loaded) setFail(navigator.onLine ? 'The background map could not be loaded. Try again in a moment.' : 'The map needs an internet connection.');
      else if ((e as unknown as { sourceId?: string }).sourceId === 'noah') { noahTiles.cache = new SharedPromiseCache(); setNoahBad(true); }
      else if ((e as unknown as { sourceId?: string }).sourceId?.startsWith('sat')) setGaps(true);
    });
    m.on('click', async (e) => {
      const c: Coordinates = { lat: e.lngLat.lat, lon: e.lngLat.lng };
      if (!inCoverage(c)) { setPicked(null); setMsg('Forecasts cover the Philippines only.'); return; }
      const p = await namePoint(c); setMsg(null); setPicked({ ...p, id: `${p.lat},${p.lon}` });
    });
    return () => { m.remove(); map.current = null; };
  }, [dark, tries]);

  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    const pins = [...saved.filter((p) => p.lat !== place.lat || p.lon !== place.lon).map((p) => [p, 'pin'] as const), [place, 'pin main'] as const, ...(picked ? [[picked, 'pin pick'] as const] : [])]
      .map(([p, cls]) => { const d = document.createElement('div'); d.className = cls; d.title = p.name; return new maplibregl.Marker({ element: d }).setLngLat([p.lon, p.lat]).addTo(m); });
    return () => pins.forEach((p) => p.remove());
  }, [ready, saved, place, picked]);

  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    if (!m.getSource('par')) {
      m.addSource('par', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: PAR } } });
      m.addLayer({ id: 'par', type: 'line', source: 'par', paint: { 'line-color': dark ? '#E9B872' : '#8A4B08', 'line-width': 1.5, 'line-dasharray': [4, 3] } });
    }
    m.setLayoutProperty('par', 'visibility', par ? 'visible' : 'none');
  }, [ready, par, dark]);

  // One layer per picture, under the place names. Stepping only changes which one is visible.
  const key = clouds ? sat.frames.join() : '';
  useEffect(() => {
    const m = map.current; if (!m || !ready || !key) return; setGaps(false);
    const ls = m.getStyle().layers, under = (ls.find((l) => /boundary/.test(l.id)) ?? ls.find((l) => l.type === 'symbol') ?? ls.find((l) => l.id === 'par'))?.id, ids = sat.frames.map((t) => `sat${t}`);
    sat.frames.forEach((t, i) => { m.addSource(ids[i]!, { type: 'raster', tiles: [satelliteTiles(URLS.gibs, t)], tileSize: 256, maxzoom: HIMAWARI_IR.maxZoom, attribution: 'Himawari imagery: JMA, NASA EOSDIS GIBS' }); m.addLayer({ id: ids[i]!, type: 'raster', source: ids[i]!, paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 0 }, 'raster-fade-duration': 0 } }, under); });
    if (m.getSource('openmaptiles')) m.addLayer({ id: 'coast', type: 'line', source: 'openmaptiles', 'source-layer': 'water', paint: { 'line-color': '#F6D98A', 'line-width': 1, 'line-opacity': 0.9 } }, under);
    return () => { if (map.current !== m) return; if (m.getLayer('coast')) m.removeLayer('coast'); ids.forEach((d) => { if (m.getLayer(d)) { m.removeLayer(d); m.removeSource(d); } }); };
  }, [ready, key]);
  useEffect(() => { const m = map.current; if (!m || !ready) return; for (const t of sat.frames) if (m.getLayer(`sat${t}`)) m.setPaintProperty(`sat${t}`, 'raster-opacity', t === time ? opacity : 0); }, [opacity, time, key, ready]);

  useEffect(() => {
    const m = map.current; if (!m || !ready || !noah) return;
    const l = NOAH_LAYERS[noah], c = RAMP[l.group]; setNoahBad(false);
    m.addSource('noah', { type: 'vector', url: 'pmtiles://noah', attribution: 'Hazards: Project NOAH (ODbL)' });
    m.addLayer({ id: 'noah', type: 'fill', source: 'noah', 'source-layer': noah, paint: { 'fill-color': ['match', ['to-number', ['get', l.attr]], 1, c[0]!, 2, c[1]!, 3, c[2]!, 'transparent'], 'fill-opacity': 0.65 } }, m.getLayer('par') ? 'par' : undefined);
    return () => { if (map.current === m && m.getLayer('noah')) { m.removeLayer('noah'); m.removeSource('noah'); } };
  }, [ready, noah]);
  useEffect(() => {
    const m = map.current; if (!m || !ready || !zones.length) return;
    m.addSource('zones', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: zones.map((r) => [r.map(([a, o]) => [o, a])]) } } });
    m.addLayer({ id: 'zones', type: 'fill', source: 'zones', paint: { 'fill-color': '#D9531E', 'fill-opacity': 0.22, 'fill-outline-color': '#D9531E' } });
    return () => { if (map.current === m && m.getLayer('zones')) { m.removeLayer('zones'); m.removeSource('zones'); } };
  }, [ready, zoneKey]);

  const here = async () => { setMsg('Finding you…'); try { const p = await locate(); choose(p); setMsg(null); map.current?.flyTo({ center: [p.lon, p.lat], zoom: 8, animate: !settings.reduceMotion }); } catch (e) { setMsg(LOCATE_TEXT[e as LocateError] ?? LOCATE_TEXT.unavailable); } };
  const newest = sat.frames.at(-1), old = newest ? now - newest > 3 * 3_600_000 : false;
  return (
    <div className="map">
      <h1 className="sr">Map</h1><MapTabs on="map" />
      <div ref={el} className="gl" role="application" aria-label="Map of the Philippines. Tap a spot to choose it." />
      {fail && <div className="mapfail"><b>Map unavailable</b><p>{fail}</p>{online && <div className="stand"><SatLoop span={14} /></div>}<button className="btn" onClick={() => setTries((n) => n + 1)}>Try again</button></div>}
      <div className="mapbtns"><button className="icon solid" onClick={() => setPanel(!panel)} aria-expanded={panel} aria-label="Map layers"><Layers size={20} aria-hidden /><span>Layers</span></button><button className="icon solid" onClick={() => void here()} aria-label="Go to my location"><LocateFixed size={20} aria-hidden /><span>Me</span></button></div>
      {panel && <section className="layers" aria-label="Layers">
        <label className="opt"><span><b>Project NOAH hazards</b><small>Possible in a severe event, not live</small></span><select value={noah} onChange={(e) => setNoah(e.target.value as NoahLayer | '')} disabled={!ready}><option value="">Off</option>{(Object.keys(NOAH_LAYERS) as NoahLayer[]).map((id) => <option key={id} value={id}>{NOAH_LAYERS[id].name}</option>)}</select></label>
        {noahBad && <p role="alert" className="badtext">The hazard map did not load.</p>}
        <label className="sw"><span><b>Satellite clouds</b><small>Himawari infrared, day and night</small></span><input type="checkbox" role="switch" checked={clouds} onChange={(e) => setClouds(e.target.checked)} /></label>
        {clouds && newest && <><label className="op">Opacity<input type="range" min={0.2} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(+e.target.value)} /></label>
          <p>Shows cloud-top temperature. Colour marks the coldest, tallest clouds, which often bring heavy rain, but not always. New pictures come about every 10 minutes, with a delay. Detail about 2 km. Source: JMA, NASA GIBS. {gaps && 'Some image tiles did not load, so there may be gaps.'}</p></>}
        <label className="sw"><span><b>PAR boundary</b><small>Philippine Area of Responsibility</small></span><input type="checkbox" role="switch" checked={par} onChange={(e) => setPar(e.target.checked)} /></label>
        <p>For rain radar, open <a href="#/pagasa">PAGASA live</a>.</p>
      </section>}
      {clouds && !newest && !fail && <p className="stampbar">{sat.error ? <>Satellite images are unavailable. <button className="link" onClick={sat.reload}>Try again</button></> : online ? 'Finding the newest satellite picture…' : 'Satellite needs internet'}</p>}
      {time && !fail && <div className="timebar">{sat.frames.length > 1 && <button className="icon" onClick={() => setPlay(!play)} aria-label={play ? 'Pause satellite loop' : 'Play satellite loop'}>{play ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}</button>}
        <label><span className={old ? 'badtext' : ''}>Clouds at <b>{fmt.clock(time)}</b>, newest {fmt.ago(newest!, now)}{old ? '. Old image' : ''}</span>{sat.frames.length > 1 && <input type="range" min={0} max={sat.frames.length - 1} value={at} onChange={(e) => { setPlay(false); setAt(+e.target.value); }} aria-label="Satellite picture time" aria-valuetext={fmt.clock(time)} />}</label></div>}
      {!panel && !picked && !msg && <div className="mapkey">
      {noah && <div className="legend"><b>{NOAH_LAYERS[noah].name}</b>{['Low', 'Medium', 'High'].map((t, i) => <span key={t}><i style={{ background: RAMP[NOAH_LAYERS[noah].group][i] }} />{t}</span>)}<small>Project NOAH. No colour doesn’t mean safe</small></div>}
      {zones.length > 0 && <a className="zonebar" href="#/alerts"><i />Area under a PAGASA alert</a>}</div>}
      {(picked || msg) && <div className="pickbar" role="status">{msg ? <p>{msg}</p> : <><span><b>{picked!.name}</b><small>{picked!.area}</small></span><button className="btn primary" onClick={() => { choose(picked!); location.hash = '#/home'; }}>Check this spot</button></>}</div>}
    </div>
  );
}
