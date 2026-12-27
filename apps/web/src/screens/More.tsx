import { useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { fetchAirQuality, fetchLatestSatelliteTime, fmt } from '@wx/core';
import { PANELS, checkBackup, clients, useApp, useHealth, type PanelId, type Settings } from '../lib/app';
import { APP, URLS } from '../config';
import { cacheClear } from '../lib/store';
import { checkHazards, loadAlerts, loadNews } from '../lib/ph';

function Pick<K extends keyof Settings>({ k, label, opts }: { k: K; label: string; opts: [Settings[K], string][] }) {
  const { settings, set } = useApp();
  return <label className="opt"><span>{label}</span><select value={String(settings[k])} onChange={(e) => set({ [k]: opts.find((o) => String(o[0]) === e.target.value)![0] } as Partial<Settings>)}>{opts.map((o) => <option key={String(o[0])} value={String(o[0])}>{o[1]}</option>)}</select></label>;
}
function Switch({ on, onChange, title, hint }: { on: boolean; onChange: (v: boolean) => void; title: string; hint?: string }) {
  return <label className="sw"><span><b>{title}</b>{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} /></label>;
}
const Head = ({ t }: { t: string }) => <header className="top"><a className="icon" href="#/more" aria-label="Back to More"><ArrowLeft size={22} aria-hidden /></a><h1>{t}</h1></header>;

export function More({ section }: { section: string }) {
  return section === 'status' ? <Status /> : section === 'about' ? <About /> : <Main />;
}
function Main() {
  const { settings: s, set, reset } = useApp();
  const [msg, setMsg] = useState('');
  return (
    <div className="page">
      <header className="top"><h1>More</h1></header>
      <ul className="list"><li><a href="#/status"><span><b>Data sources and status</b><small>Check whether each source is working</small></span><ChevronRight size={18} aria-hidden /></a></li><li><a href="#/about"><span><b>About, privacy and credits</b><small>What this version does and does not do</small></span><ChevronRight size={18} aria-hidden /></a></li></ul>
      <section><h2>Display</h2>
        <Pick k="theme" label="Theme" opts={[['system', 'Match phone'], ['light', 'Light'], ['dark', 'Dark'], ['amoled', 'Black (AMOLED)'], ['contrast', 'High contrast']]} />
        <Pick k="text" label="Text size" opts={[['normal', 'Normal'], ['large', 'Large'], ['larger', 'Larger']]} />
        <Pick k="temp" label="Temperature" opts={[['C', 'Celsius'], ['F', 'Fahrenheit']]} />
        <Pick k="wind" label="Wind" opts={[['kmh', 'km/h'], ['ms', 'm/s'], ['kt', 'Knots'], ['mph', 'mph']]} />
        <Pick k="dist" label="Distance" opts={[['km', 'Kilometres'], ['mi', 'Miles']]} />
        <Switch title="Reduce motion" on={s.reduceMotion} onChange={(v) => set({ reduceMotion: v })} /></section>
      <section><h2>Home screen panels</h2>{(Object.keys(PANELS) as PanelId[]).map((id) => <Switch key={id} title={PANELS[id]} on={!s.hidden.includes(id)} onChange={(v) => set({ hidden: v ? s.hidden.filter((x) => x !== id) : [...s.hidden, id] })} />)}</section>
      <section><h2>Data</h2><Switch title="Low data mode" hint="7 days instead of 14, fewer updates, no air quality or news on Home" on={s.lowData} onChange={(v) => set({ lowData: v })} />
        <div className="row"><button className="btn" onClick={() => void cacheClear().then(() => setMsg('Saved forecasts cleared.'))}>Clear saved forecasts</button><button className="btn" onClick={() => { if (confirm('Remove all saved places and go back to Manila?')) { reset(); void cacheClear(); setMsg('Places and forecasts removed from this device.'); } }}>Remove my places</button></div><p role="status">{msg}</p></section>
    </div>
  );
}
function Status() {
  const h = useHealth();
  const { now, place, refresh, load } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const src = [
    { id: 'pagasa', name: 'DOST-PAGASA, through this app’s relay', what: 'PAGASA alerts', kind: 'Official warnings', lic: 'Government work. Using it for profit needs PAGASA’s approval', run: () => loadAlerts().then(() => {}) },
    { id: 'noah', name: 'Project NOAH, hosted by BetterGov.ph', what: 'Hazard maps', kind: 'Scenario maps, not live', lic: 'Open Database License', run: () => checkHazards(place).then(() => {}) },
    { id: 'news', name: 'Philippine news feeds and the GDELT Project', what: 'News', kind: 'Headlines and summaries', lic: 'Full articles stay with each publisher', run: () => loadNews().then(() => {}) },
    { id: 'forecast', name: 'Open-Meteo', what: 'Forecast', kind: 'Computer model', lic: 'Free service is for non-commercial use', run: refresh },
    { id: 'backup', name: 'MET Norway, through this app’s relay', what: 'Backup forecast', kind: 'Computer model', lic: 'CC BY 4.0', run: () => checkBackup(place).then(() => {}) },
    { id: 'air', name: 'Copernicus CAMS via Open-Meteo', what: 'Air quality', kind: 'Computer model', lic: 'Free service is for non-commercial use', run: () => fetchAirQuality(clients.air, URLS.air, place).then(() => {}) },
    { id: 'satellite', name: 'Himawari via NASA GIBS', what: 'Satellite clouds', kind: 'Satellite image', lic: 'Open data with credit', run: () => fetchLatestSatelliteTime(clients.satellite, URLS.gibs).then(() => {}) },
  ];
  return (
    <div className="page"><Head t="Data sources and status" /><p>Results are from this device since the app was opened.</p>
      <ul className="status">{src.map((x) => { const v = h[x.id]!; const ok = v.lastSuccess !== null && (v.lastFailure === null || v.lastSuccess > v.lastFailure), bad = v.lastFailure !== null && !ok; return (
        <li key={x.id}><div className="head"><h2>{x.what}</h2><span className={`st ${ok ? 'ok' : bad ? 'no' : ''}`}>{ok ? 'Working' : bad ? 'Not working' : 'Not checked yet'}</span></div>
          <p>{x.name}. {x.kind}. {x.lic}.</p>{ok && <p>Last reply {fmt.ago(v.lastSuccess!, now)}.</p>}{bad && <p className="badtext">{v.lastError}</p>}
          <button className="btn" disabled={busy !== null || load === 'loading'} onClick={() => { setBusy(x.id); void Promise.resolve(x.run()).catch(() => {}).finally(() => setBusy(null)); }}>{busy === x.id ? 'Checking…' : 'Check now'}</button></li>); })}</ul>
      <section><h2>Not connected yet</h2><p>Tropical cyclone track maps and our own radar, lightning or station layers. PAGASA’s live map, under Map, has those.</p></section></div>
  );
}
const About = () => (
  <div className="page"><Head t="About" />
    <section><h2>{APP.name} 0.4</h2><p>{APP.fullName}</p><p>This app adds to official warnings and emergency services. It does not replace them. When PAGASA or your local government says something different, follow them.</p><p>Forecasts are estimates and can be wrong about timing, amount and place.</p></section>
    <section><h2>Privacy</h2><p>There is no account, tracking or advertising. Your exact pin and settings stay on this device. The forecast request sends coordinates rounded to about 1 km to Open-Meteo. If it is busy, the same rounded spot goes to this app’s own server, which asks MET Norway. Hazard checks ask our server for map squares about 2 km wide. PAGASA alerts and news are matched to your place on this device. If you turn on background notifications, the rounded spot is sent to our server with each check. We don’t store it with anything that identifies you. Map and satellite pictures come from OpenFreeMap and NASA, which see your internet address and the area you view, as any website does. The same goes for PAGASA’s live map and any full article you open here.</p></section>
    <section><h2>Credits</h2><ul className="plain"><li>Alerts and bulletins: DOST-PAGASA. This app is not affiliated with PAGASA</li><li>Hazard maps: Project NOAH, UP Resilience Institute, Open Database License. Tiles by BetterGov.ph</li><li>News: each publisher named beside its headline, and the <a href="https://www.gdeltproject.org/" target="_blank" rel="noreferrer">GDELT Project</a></li><li>Backup forecast: <a href="https://api.met.no/" target="_blank" rel="noreferrer">MET Norway</a>, CC BY 4.0</li><li>Weather data by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a>, CC BY 4.0</li><li>Air quality: Copernicus Atmosphere Monitoring Service</li><li>Himawari imagery: Japan Meteorological Agency, through NASA EOSDIS GIBS</li><li>Map: OpenFreeMap, © OpenMapTiles, data © OpenStreetMap contributors</li><li>Place names: <a href="https://www.geonames.org" target="_blank" rel="noreferrer">GeoNames</a>, CC BY 4.0, trimmed to the Philippines</li><li>Typeface: Barlow, SIL Open Font License</li></ul></section></div>
);
