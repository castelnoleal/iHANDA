import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, LocateFixed, Plus, Search, Trash2 } from 'lucide-react';
import { inCoverage, parseCoordinates, searchPlaces, type PlaceHit, type PlaceRow } from '@wx/core';
import { LOCATE_TEXT, loadPlaces, locate, namePoint, useApp, type LocateError, type Place } from '../lib/app';

export function Places() {
  const { place, saved, choose, save, remove, label } = useApp();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<PlaceRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { loadPlaces().then(setRows, () => setFailed(true)); }, []);
  const hits = useMemo(() => (rows ? searchPlaces(rows, q) : []), [rows, q]);
  const point = parseCoordinates(q);
  const go = (p: Place) => { choose(p); location.hash = '#/home'; };
  const pick = (h: PlaceHit) => go({ ...h, id: `${h.lat},${h.lon}` });
  const here = async () => {
    setBusy(true); setErr(null);
    try { go(await locate()); } catch (e) { setErr(LOCATE_TEXT[e as LocateError] ?? LOCATE_TEXT.unavailable); } finally { setBusy(false); }
  };
  const isSaved = saved.some((p) => p.lat === place.lat && p.lon === place.lon);
  return (
    <div className="page">
      <header className="top"><a className="icon" href="#/home" aria-label="Back to forecast"><ArrowLeft size={22} aria-hidden /></a><h1>Places</h1></header>
      <button className="btn primary block" onClick={() => void here()} disabled={busy}><LocateFixed size={18} aria-hidden />{busy ? 'Finding you…' : 'Use my location'}</button>
      {err && <p className="note bad" role="alert">{err}</p>}
      <label className="search"><Search size={18} aria-hidden /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="City, town, barangay or coordinates" aria-label="Search for a place" autoComplete="off" enterKeyHint="search" /></label>
      {failed && <p className="note bad">The place list could not be loaded. You can still use your location or type coordinates.</p>}
      {point && (inCoverage(point) ? <ul className="list"><li><button onClick={() => void namePoint(point).then((p) => pick(p))}><b>Use {point.lat}, {point.lon}</b><small>Coordinates</small></button></li></ul> : <p className="note">Those coordinates are outside the Philippines.</p>)}
      {!point && q.trim().length > 1 && rows && (hits.length ? <ul className="list" aria-label="Results">{hits.map((h) => <li key={`${h.name}${h.lat}${h.lon}`}><button onClick={() => pick(h)}><b>{h.name}</b><small>{h.area}</small></button></li>)}</ul> : <p className="note">No match for “{q.trim()}”. Not every barangay is listed. Try the city or town, or tap your spot on the map.</p>)}
      {!q && <section aria-labelledby="sv"><div className="head"><h2 id="sv">Saved</h2>{!isSaved && <button className="btn" onClick={() => save(place)}><Plus size={16} aria-hidden />Save {place.name}</button>}</div>
        {saved.length === 0 ? <p>Save the places you check often to switch between them here.</p> : <ul className="list">{saved.map((p) => (
          <li key={p.id} className="two"><button onClick={() => go(p)}><b>{p.name}</b><small>{p.area}</small></button>
            <select value={p.label ?? ''} onChange={(e) => label(p.id, (e.target.value || undefined) as Place['label'])} aria-label={`Label for ${p.name}`}><option value="">No label</option><option value="home">Home</option><option value="work">Work</option></select>
            <button className="icon" onClick={() => remove(p.id)} aria-label={`Remove ${p.name}`}><Trash2 size={18} aria-hidden /></button></li>))}</ul>}</section>}
    </div>
  );
}
