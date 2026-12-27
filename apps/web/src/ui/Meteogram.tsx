import { useEffect, useMemo, useRef, useState } from 'react';
import { compass, describeCode, fmt, rainIntensity, type Hour } from '@wx/core';
import { useApp } from '../lib/app';
import { WeatherIcon } from './WeatherIcon';

/** Temperature, rain and wind on one shared time axis. Drag anywhere, or use arrow keys, to read an hour. */
export function Meteogram({ hours }: { hours: Hour[] }) {
  const { settings: s, now } = useApp();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(340);
  const [i, setI] = useState(0);
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(e!.contentRect.width)); o.observe(box.current!); return () => o.disconnect(); }, []);
  const n = hours.length, sel = hours[Math.min(i, n - 1)]!;
  const step = w / n, x = (k: number) => (k + 0.5) * step;
  const T = { top: 22, h: 74 }, R = { top: 112, h: 52 }, W = 184, A = 210;
  const g = useMemo(() => {
    const ts = hours.map((h) => h.temperature).filter((v) => v !== null);
    const lo = Math.min(...ts), hi = Math.max(...ts), span = Math.max(hi - lo, 4);
    const y = (t: number) => T.top + T.h * (1 - (t - lo) / span);
    let d = '', pen = false;
    hours.forEach((h, k) => { if (h.temperature === null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(k).toFixed(1)} ${y(h.temperature).toFixed(1)}`; pen = true; });
    const max = Math.max(5, ...hours.map((h) => h.rain ?? 0));
    return { y, d, max, hiAt: hours.findIndex((h) => h.temperature === hi), loAt: hours.findIndex((h) => h.temperature === lo) };
  }, [hours, w]);
  const every = n <= 24 ? (w < 520 ? 4 : 2) : w < 520 ? 8 : 4;
  const sky = describeCode(sel.code);
  const edge = (k: number) => (k < 2 ? 'start' : k > n - 3 ? 'end' : 'middle');
  return (
    <div className="mg">
      <div className="mg-read" aria-live="off">
        <WeatherIcon sky={sky.sky} day={sel.isDay} size={36} />
        <div><b>{fmt.dayName(sel.time, now)}, {fmt.hour(sel.time)}</b><span>{sky.text}</span></div>
        <dl>
          <div><dt>Temp</dt><dd>{fmt.temp(sel.temperature, s.temp)}</dd></div>
          <div><dt>Rain</dt><dd>{fmt.percent(sel.rainChance)}</dd></div>
          <div><dt>Amount</dt><dd>{fmt.rain(sel.rain)}</dd></div>
          <div><dt>Wind</dt><dd>{fmt.wind(sel.windSpeed, s.wind)} {compass(sel.windDirection)}</dd></div>
        </dl>
      </div>
      <div className="mg-plot" ref={box}>
        <svg width={w} height={230} aria-hidden="true">
          {hours.map((h, k) => !h.isDay && <rect key={k} className="mg-night" x={k * step} y={0} width={step} height={A - 8} />)}
          <rect className="mg-sel" x={i * step} y={0} width={step} height={A - 8} />
          <path className="mg-base" d={`M0 ${R.top + R.h + 0.5}H${w}`} />
          {hours.map((h, k) => (h.rain ?? 0) >= 0.1 && <rect key={k} className="mg-rain" x={k * step + step * 0.14} width={step * 0.72} y={R.top + R.h * (1 - h.rain! / g.max)} height={Math.max(2, R.h * (h.rain! / g.max))} rx={Math.min(2, step / 5)} />)}
          <path className="mg-temp" d={g.d} />
          {g.hiAt >= 0 && <text className="mg-t" x={x(g.hiAt)} y={g.y(hours[g.hiAt]!.temperature!) - 8} textAnchor={edge(g.hiAt)}>{fmt.temp(hours[g.hiAt]!.temperature, s.temp)}</text>}
          {g.loAt >= 0 && g.loAt !== g.hiAt && <text className="mg-t" x={x(g.loAt)} y={g.y(hours[g.loAt]!.temperature!) + 17} textAnchor={edge(g.loAt)}>{fmt.temp(hours[g.loAt]!.temperature, s.temp)}</text>}
          {sel.temperature !== null && <circle className="mg-dot" cx={x(i)} cy={g.y(sel.temperature)} r={4.5} />}
          {hours.map((h, k) => k % (every / 2) === 0 && h.windDirection !== null && <path key={k} className="mg-wind" transform={`translate(${x(k)} ${W}) rotate(${h.windDirection + 180})`} d="M0 6V-6M-3.2 -2.4L0 -6 3.2 -2.4" />)}
          {hours.map((h, k) => k % every === 0 && k < n - 1 && <text key={k} className="mg-a" x={x(k)} y={A + 12} textAnchor={edge(k)}>{k === 0 && h.time <= now ? 'Now' : fmt.hour(h.time)}</text>)}
        </svg>
        <input type="range" min={0} max={n - 1} value={i} onChange={(e) => setI(+e.target.value)} aria-label="Hour to read"
          aria-valuetext={`${fmt.dayName(sel.time, now)} ${fmt.hour(sel.time)}: ${sky.text}, ${fmt.temp(sel.temperature, s.temp)}, rain chance ${fmt.percent(sel.rainChance)}, ${rainIntensity(sel.rain)}`} />
      </div>
      <p className="key"><span><i className="k-temp" />Temperature</span><span><i className="k-rain" />Rain, axis to {fmt.rain(g.max)}/h</span><span>↑ Wind heading</span></p>
    </div>
  );
}
export function HourTable({ hours }: { hours: Hour[] }) {
  const { settings: s, now } = useApp();
  return (
    <div className="scroll" tabIndex={0} role="region" aria-label="Hourly forecast table">
      <table><thead><tr><th scope="col">Time</th><th scope="col">Sky</th><th scope="col">Temp</th><th scope="col">Feels</th><th scope="col">Rain</th><th scope="col">mm</th><th scope="col">Wind</th><th scope="col">Gust</th></tr></thead>
        <tbody>{hours.map((h) => <tr key={h.time}><th scope="row">{fmt.sameDay(h.time, now) ? '' : `${fmt.weekday(h.time)} `}{fmt.hour(h.time)}</th><td>{describeCode(h.code).text}</td><td>{fmt.temp(h.temperature, s.temp)}</td><td>{fmt.temp(h.apparent, s.temp)}</td><td>{fmt.percent(h.rainChance)}</td><td>{h.rain ?? fmt.DASH}</td><td>{fmt.wind(h.windSpeed, s.wind)}</td><td>{fmt.wind(h.windGust, s.wind)}</td></tr>)}</tbody></table>
    </div>
  );
}
