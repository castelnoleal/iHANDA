import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { LocateFixed, Search } from 'lucide-react';
import { inCoverage, parseCoordinates, searchPlaces, type PlaceHit, type PlaceRow } from '@wx/core';
import { LOCATE_TEXT, loadPlaces, locate, namePoint, useApp, type LocateError, type Place } from '../lib/app';

/** Typing a place comes first. GPS is optional and asked for only when its button is pressed. */
export function PlaceSearch({ onPick, children }: { onPick?: () => void; children?: ReactNode }) {
  const { choose } = useApp();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<PlaceRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { loadPlaces().then(setRows, () => setFailed(true)); }, []);
  const hits = useMemo(() => (rows ? searchPlaces(rows, q) : []), [rows, q]);
  const point = parseCoordinates(q);
  const go = (p: Place) => { choose(p); onPick?.(); location.hash = '#/home'; };
  const pick = (h: PlaceHit) => go({ name: h.name, area: h.area, lat: h.lat, lon: h.lon, id: `${h.lat},${h.lon}` });
  const here = async () => { setBusy(true); setErr(null); try { go(await locate()); } catch (e) { setErr(LOCATE_TEXT[e as LocateError] ?? LOCATE_TEXT.unavailable); } finally { setBusy(false); } };
  return (
    <>
      <label className="search"><Search size={18} aria-hidden /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type your city, town or barangay" aria-label="Search for a place" autoComplete="off" enterKeyHint="search" /></label>
      {failed && <p className="note bad">The place list could not be loaded. You can still use your location or type coordinates.</p>}
      {point && (inCoverage(point) ? <ul className="list"><li><button onClick={() => void namePoint(point).then(pick)}><b>Use {point.lat}, {point.lon}</b><small>Coordinates</small></button></li></ul> : <p className="note">Those coordinates are outside the Philippines.</p>)}
      {!point && q.trim().length > 1 && rows && (hits.length ? <ul className="list" aria-label="Results">{hits.map((h) => <li key={`${h.name}${h.lat}${h.lon}`}><button onClick={() => pick(h)}><b>{h.name}</b><small>{h.area}</small></button></li>)}</ul> : <p className="note">No match for “{q.trim()}”. Not every barangay is listed. Try the city or town, then tap your exact spot on the map.</p>)}
      <button className="btn block" onClick={() => void here()} disabled={busy}><LocateFixed size={18} aria-hidden />{busy ? 'Finding you…' : 'Use my location instead'}</button>
      {err && <p className="note bad" role="alert">{err}</p>}
      {!q && children}
    </>
  );
}
