import { ExternalLink } from 'lucide-react';
import { HEAT_TEXT, fmt, headsUps, heatLevel, rainIntensity, type HeadsUp } from '@wx/core';
import { useApp } from '../lib/app';
import { OFFICIAL } from '../config';
import { Official } from '../ui/Official';
import { NotifySwitch } from '../ui/NotifySwitch';
import { PlaceBar } from '../ui/PlaceBar';
export function Alerts() {
  const { forecast: f, fresh, now, place, settings: s } = useApp();
  const list = f && fresh !== 'expired' ? headsUps(f, now) : null;
  const text = (h: HeadsUp): [string, string] => ({
    storm: ['Thunderstorms possible', 'Lightning can reach you before the rain does.'],
    rain: [rainIntensity(h.value), `Up to ${fmt.rain(h.value)} in an hour. Low-lying areas may flood.`],
    wind: ['Strong gusts', `Gusts up to ${fmt.wind(h.value, s.wind)}.`],
    heat: [`Heat index: ${HEAT_TEXT[heatLevel(h.value)].toLowerCase()}`, `Up to ${fmt.temp(h.value, s.temp)}. Limit time in the sun and drink water.`],
    uv: ['Very high UV', `Index up to ${Math.round(h.value)}. Cover up or stay in the shade.`],
  } as Record<HeadsUp['id'], [string, string]>)[h.id];
  return (
    <div className="page">
      <header className="top"><h1>Alerts</h1></header>
      <PlaceBar />
      <Official />
      <section><h2>Notifications</h2><NotifySwitch /></section>
      <section><h2>From the forecast for {place.name}</h2>
        <p>Worked out by this app from the next 48 hours of the forecast. These are not official warnings.</p>
        {list === null ? <p className="note">No usable forecast is loaded for this place.</p> : list.length === 0 ? <p className="note">Nothing in the forecast passes the app’s limits for rain, wind, heat, UV or thunderstorms.</p> :
          <ul className="heads">{list.map((h) => { const [t, d] = text(h); return <li key={h.id} className={h.level}><b>{t}</b><span>{fmt.dayName(h.from, now)}, {fmt.hour(h.from)} to {fmt.sameDay(h.from, h.to) ? '' : `${fmt.weekday(h.to)} `}{fmt.hour(h.to)}</span><p>{d}</p></li>; })}</ul>}</section>
      <section><h2>Go to the source</h2>
        <ul className="list">{OFFICIAL.map((o) => <li key={o.url}><a href={o.url} target="_blank" rel="noreferrer"><span><b>{o.name}</b><small>{o.what}</small></span><ExternalLink size={18} aria-hidden /></a></li>)}<li><a href="tel:911"><span><b>Call 911</b><small>National emergency hotline</small></span></a></li></ul></section>

    </div>
  );
}
