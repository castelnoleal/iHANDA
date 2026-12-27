import { useMemo, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { coastPicture, fmt, satellitePicture, type Box } from '@wx/core';
import { URLS } from '../config';
import { useApp } from '../lib/app';
import { useSatellite, useStep } from '../lib/sat';
const W = 640, H = 440;
/** Himawari pictures around the place. Works without a map engine, so it also stands in when the map can't draw. */
export function SatLoop({ span = 9 }: { span?: number }) {
  const { place, now, settings, online } = useApp(); const s = useSatellite();
  const calm = settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [play, setPlay] = useState(!calm), [bad, setBad] = useState<string[]>([]), [ok, setOk] = useState<string[]>([]);
  const box = useMemo<Box>(() => { const h = (span * H) / W, r = (n: number) => Math.round(n * 2) / 2, w = r(place.lon - span / 2), b = r(place.lat - h / 2); return [w, b, w + span, b + h]; }, [place.lat, place.lon, span]);
  const pics = s.frames.map((t) => ({ t, u: satellitePicture(URLS.wms, t, box, W, H) }));
  const ready = pics.filter((p) => ok.includes(p.u)), newest = ready.at(-1);
  const [i] = useStep(ready.length, play); const cur = ready[i] ?? newest;
  const x = ((place.lon - box[0]) / (box[2] - box[0])) * 100, y = ((box[3] - place.lat) / (box[3] - box[1])) * 100;
  const failed = !!s.error && !s.frames.length || (pics.length > 0 && pics.every((p) => bad.includes(p.u)));
  return (
    <div className="sat">
      <div className="sat-pic">
        {pics.map((p) => <img key={p.u} src={p.u} alt="" className={cur?.u === p.u ? 'on' : ''} onLoad={() => setOk((o) => [...o, p.u])} onError={() => setBad((o) => [...o, p.u])} />)}
        {cur && <><img src={coastPicture(URLS.wms, box, W, H)} alt="" className="coast" onError={(e) => e.currentTarget.remove()} /><i className="here" style={{ left: `${x}%`, top: `${y}%` }}><span>{place.name}</span></i></>}
        {!cur && <p role="status">{failed || !online ? 'Satellite pictures can’t be loaded right now.' : 'Loading the newest satellite picture…'}</p>}
        {failed && <button className="btn" onClick={() => { setBad([]); s.reload(); }}>Try again</button>}
        {ready.length > 1 && <button className="sat-play" onClick={() => setPlay(!play)} aria-label={play ? 'Pause satellite loop' : 'Play satellite loop'}>{play ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}</button>}
        {cur && <p className={`sat-time ${now - newest!.t > 3 * 3_600_000 ? 'old' : ''}`}>Clouds at {fmt.clock(cur.t)}<small>Newest picture {fmt.ago(newest!.t, now)}{now - newest!.t > 3 * 3_600_000 ? '. Old image' : ''}</small></p>}
      </div>
    </div>
  );
}
