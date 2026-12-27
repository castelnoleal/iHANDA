import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, MapPin, RefreshCw } from 'lucide-react';
import { HEAT_TEXT, aqiText, compass, describeCode, fmt, heatIndex, heatLevel, hoursFrom, moon, rainOutlook, sceneFor, suggest, uvText, type Forecast, type Outlook } from '@wx/core';
import { useApp } from '../lib/app';
import { WeatherIcon } from '../ui/WeatherIcon';
import { HazardPanel } from '../ui/Hazards';
import { NewsPanel } from '../ui/News';
import { OfficialBanner } from '../ui/Official';
import { SatLoop } from '../ui/SatLoop';
import { Scene, skyOf } from '../ui/Scene';
import { Tips } from '../ui/Tips';
import { HourTable, Meteogram } from '../ui/Meteogram';

function headline(o: Outlook, now: number, wet: boolean): [string, string] {
  const chance = o.peakChance !== null && o.peakTime !== null ? `Highest chance is ${fmt.percent(o.peakChance)}, around ${fmt.hour(Math.max(o.peakTime, now))}.` : '';
  const t = (x: number) => (fmt.sameDay(x, now) ? fmt.hour(x) : `${fmt.hour(x)} tomorrow`);
  // The current reading can be wet while the hourly outlook is dry. Say both, so words and picture agree.
  if (wet && (o.kind === 'dry' || o.kind === 'chance')) return ['Rain now, mostly dry later', chance];
  if (wet && o.kind === 'rain-later') return [`Rain now, and again from about ${t(o.from!)}`, chance];
  switch (o.kind) {
    case 'rain-now': return [o.to ? `Rain likely until about ${t(o.to)}` : 'Rain likely for the next 24 hours', chance];
    case 'rain-later': return [o.to ? `Rain likely from about ${t(o.from!)} to ${t(o.to)}` : `Rain likely from about ${t(o.from!)}`, chance];
    case 'chance': return ['A chance of rain in the next 24 hours', chance];
    case 'dry': return ['Mostly dry for the next 24 hours', chance];
    default: return ['No rain outlook available', 'The forecast is missing rain values for this place.'];
  }
}

const VIEWS = [['today', 'Today'], ['hours', 'Hours'], ['days', 'Days'], ['more', 'Details']] as const;
type View = (typeof VIEWS)[number][0];

export function Home() {
  const a = useApp();
  const { forecast, place, now, load, error, fresh, settings: s } = a;
  const [view, setView] = useState<View>('today');
  const show = (id: string) => !s.hidden.includes(id as never);
  const f = forecast && fresh !== 'expired' ? forecast : null;
  // "Current" is only current for a while. After that, read the saved forecast for this hour instead.
  const live = !!f && now - f.current.time < 90 * 60_000, h0 = f && hoursFrom(f, now, 1)[0]!, c = f && (live ? f.current : h0!);
  const today = f?.days.find((d) => d.time + 86_400_000 > now);
  const spec = c ? sceneFor(c, now, today?.sunrise ?? null, today?.sunset ?? null) : { kind: 'unknown' as const, phase: 'day' as const, wind: 0 };
  const sky = skyOf(spec), words = describeCode(c?.code ?? null);
  const [head, sub] = f ? headline(rainOutlook(f, now), now, live && ['drizzle', 'rain', 'storm'].includes(words.sky)) : ['', ''];
  const tips = useMemo(() => (f ? suggest(f, now, a.air && now - a.air.time < 3 * 3_600_000 ? a.air : null, (x) => fmt.temp(x, s.temp)) : []), [f, Math.floor(now / 600_000), a.air, s.temp]);
  const [all, setAll] = useState(false);
  useEffect(() => { const m = document.querySelector('meta[name=theme-color]'), was = m?.getAttribute('content') ?? ''; m?.setAttribute('content', sky[0]); return () => m?.setAttribute('content', was); }, [sky[0], s.theme]);
  return (
    <div className="home" style={{ '--sky': sky[1] } as React.CSSProperties}>
      <section className="hero" aria-label="Weather now" style={{ background: `linear-gradient(${sky[0]}, ${sky[1]})` }}>
        <Scene spec={spec} still={s.reduceMotion || s.theme === 'contrast'} />
        <header className="top">
          <a className="place" href="#/places"><MapPin size={18} aria-hidden /><span><b>{place.name}</b><small>{place.area}{place.gps && place.accuracy ? `, within ${fmt.distance(Math.max(place.accuracy / 1000, 1), s.dist)}` : ''}</small></span><span className="sr">Change place</span><ChevronDown size={18} aria-hidden /></a>
          <button className="icon" onClick={() => void a.refresh()} disabled={load === 'loading'} aria-label="Refresh forecast"><RefreshCw size={20} className={load === 'loading' ? 'spin' : ''} aria-hidden /></button>
        </header>
        {f && c ? <>
          <div className="now"><strong>{fmt.temp(c.temperature, s.temp)}</strong><span><b>{words.text}</b>{c.apparent !== null && <span>Feels like {fmt.temp(c.apparent, s.temp)}</span>}{today && <span>High {fmt.temp(today.max, s.temp)}, low {fmt.temp(today.min, s.temp)}</span>}</span></div>
          <h1>{head}</h1>{sub && <p>{sub}</p>}
          <p className={`stamp ${fresh}`}>{live ? `Model estimate for ${fmt.clock(f.current.time)}` : `Forecast for ${fmt.hour(h0!.time)}, saved ${fmt.ago(f.meta.retrievedAt, now)}`}{fresh === 'stale' ? '. This is old and may have changed.' : ''}</p>
        </> : load === 'loading' ? <p className="pad" role="status">Getting the forecast for {place.name}…</p> : <h1>No forecast to show yet</h1>}
      </section>
      <OfficialBanner />
      {error && <div className="note bad" role="alert"><b>{forecast ? 'Couldn’t update the forecast' : 'Couldn’t load the forecast'}</b><p>{a.online ? error : 'You’re offline. Connect to the internet to load this place.'}</p><button className="btn" onClick={() => void a.refresh()}>Try again</button></div>}
      {forecast && fresh === 'expired' && <div className="note bad"><b>This saved forecast has run out</b><p>It was saved {fmt.ago(forecast.meta.retrievedAt, now)} and no longer covers today. Connect to update it.</p></div>}
      {f && <div className="views" role="group" aria-label="Forecast view">{VIEWS.map(([id, n]) => <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>{n}</button>)}</div>}
      {f && view === 'today' && <>
        <HourStrip f={f} />
        {show('tips') && tips.length > 0 && <section className="bring" aria-labelledby="tp"><h2 id="tp">What to bring and do</h2><Tips list={all ? tips : tips.slice(0, 4)} />{tips.length > 4 && <button className="link" onClick={() => setAll(!all)} aria-expanded={all}>{all ? 'Show fewer' : `Show ${tips.length - 4} more`}</button>}</section>}
      </>}
      {(!f || view === 'today') && <div className="cols">
        {show('satellite') && <section aria-labelledby="st"><div className="head"><h2 id="st">Satellite clouds</h2><a href="#/map">Open the map</a></div><SatLoop /></section>}
        <div>{show('hazards') && <HazardPanel />}{show('news') && !s.lowData && <NewsPanel />}</div></div>}
      {f && view !== 'today' && <Body f={f} view={view} show={show} live={live} />}
      {f && <p className="source">{f.meta.attribution}. Computer model forecast, not a station reading. {f.meta.source === 'MET Norway' && 'The main forecast service is busy, so rain chance and visibility are missing. '}Received {fmt.ago(f.meta.retrievedAt, now)}. See <a href="#/alerts">PAGASA alerts</a>.</p>}
    </div>
  );
}
function HourStrip({ f }: { f: Forecast }) {
  const { now, settings: s } = useApp();
  return <ol className="strip" tabIndex={0} aria-label="Next 24 hours">{hoursFrom(f, now, 24).map((h, i) => { const d = describeCode(h.code); return <li key={h.time}><span>{i ? fmt.hour(h.time) : 'Now'}</span><WeatherIcon sky={d.sky} day={h.isDay} size={34} /><span className="sr">{d.text}</span><b>{fmt.temp(h.temperature, s.temp)}</b><small>{h.rainChance === null ? fmt.rain(h.rain) : fmt.percent(h.rainChance)}</small></li>; })}</ol>;
}

function Body({ f, view, show, live }: { f: Forecast; view: View; show: (id: string) => boolean; live: boolean }) {
  const { now, settings: s, place, air } = useApp();
  const [span, setSpan] = useState(24);
  const [asTable, setTable] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const hours = useMemo(() => hoursFrom(f, now, span), [f, Math.floor(now / 3_600_000), span]);
  const h0 = hours[0]!, c = live ? f.current : h0;
  const hi = heatIndex(c.temperature, c.humidity), lvl = heatLevel(hi);
  const day24 = hoursFrom(f, now, 24);
  const peak = day24.map((h) => ({ t: h.time, v: heatIndex(h.temperature, h.humidity) })).reduce<{ t: number; v: number | null }>((x, y) => ((y.v ?? -99) > (x.v ?? -99) ? y : x), { t: 0, v: null });
  const days = f.days.filter((d) => d.time + 86_400_000 > now);
  const lo = Math.min(...days.map((d) => d.min ?? 99)), up = Math.max(...days.map((d) => d.max ?? -99));
  const m = moon(place, now), today = days[0];
  const rows: [string, string, string?][] = [
    ['Humidity', fmt.percent(c.humidity)], ['Dew point', fmt.temp(h0.dewPoint, s.temp)],
    ['Wind', `${fmt.wind(c.windSpeed, s.wind)} ${compass(c.windDirection)}`], ['Gusts', fmt.wind(c.windGust, s.wind)],
    ['Pressure', c.pressure === null ? fmt.DASH : `${Math.round(c.pressure)} hPa`], ['Cloud cover', fmt.percent(c.cloud)],
    ['Visibility', fmt.distance(h0.visibility === null ? null : h0.visibility / 1000, s.dist)], ['UV index', h0.uv === null ? fmt.DASH : `${Math.round(h0.uv)}, ${uvText(h0.uv).toLowerCase()}`],
    ['Rain this hour', fmt.rain(h0.rain)], ['Rain today', fmt.rain(today?.rain ?? null)],
  ];
  return (
    <>
      {view === 'hours' && <section aria-labelledby="hrs">
        <div className="head"><h2 id="hrs">Hour by hour</h2>
          <div className="seg" role="group" aria-label="Period"><button aria-pressed={span === 24} onClick={() => setSpan(24)}>24 h</button><button aria-pressed={span === 48} onClick={() => setSpan(48)}>48 h</button></div></div>
        {asTable ? <HourTable hours={hours} /> : <Meteogram key={span} hours={hours} />}
        <button className="link" onClick={() => setTable(!asTable)}>{asTable ? 'Show as chart' : 'Show as table'}</button>
      </section>}
      {view === 'days' && <section className="wide" aria-labelledby="days"><h2 id="days">Next {days.length} days</h2><p className="hint">Chance of rain, then low and high. Tap a day for more.</p>
          <ol className="days">{days.map((d, i) => { const x = describeCode(d.code), on = open === d.time; return (
            <li key={d.time} className={i === 7 ? 'far' : ''}>
              {i === 7 && <p>Beyond a week, treat these as a trend. Timing and amounts often change.</p>}
              <button aria-expanded={on} onClick={() => setOpen(on ? null : d.time)}>
                <span className="d">{fmt.dayName(d.time + 43_200_000, now)}<small>{fmt.date(d.time + 43_200_000)}</small></span>
                <WeatherIcon sky={x.sky} size={28} /><span className="pc">{fmt.percent(d.rainChance)}</span>
                <span className="lo">{fmt.temp(d.min, s.temp)}</span>
                <span className="bar"><i style={d.min !== null && d.max !== null ? { left: `${((d.min - lo) / (up - lo || 1)) * 100}%`, right: `${((up - d.max) / (up - lo || 1)) * 100}%` } : { display: 'none' }} /></span>
                <span className="hi">{fmt.temp(d.max, s.temp)}</span>
              </button>
              {on && <div className="dd"><b>{x.text}</b><span>Rain {fmt.rain(d.rain)}</span><span>Wind to {fmt.wind(d.windMax, s.wind)}, gusts {fmt.wind(d.gustMax, s.wind)}</span><span>UV {d.uvMax === null ? fmt.DASH : `${Math.round(d.uvMax)}, ${uvText(d.uvMax).toLowerCase()}`}</span><span>Sun {fmt.clock(d.sunrise)} to {fmt.clock(d.sunset)}</span></div>}
            </li>); })}</ol></section>}
      {view === 'more' && <div className="cols">
        {show('heat') && hi !== null && <section aria-labelledby="heat"><h2 id="heat">Heat index</h2>
          <div className="heat"><strong>{fmt.temp(hi, s.temp)}</strong><span className={`lvl ${lvl}`}>{HEAT_TEXT[lvl]}</span></div>
          <p>{peak.v !== null && `Peaks at ${fmt.temp(peak.v, s.temp)} around ${fmt.hour(peak.t)}, ${HEAT_TEXT[heatLevel(peak.v)].toLowerCase()}.`} Worked out here from forecast temperature and humidity, using PAGASA’s categories.</p></section>}
        {show('details') && <section aria-labelledby="det"><h2 id="det">{live ? 'Right now' : 'This hour'}</h2><dl className="facts">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>}
        {show('sun') && <section aria-labelledby="sun"><h2 id="sun">Sun and moon</h2><dl className="facts">
          <div><dt>Sunrise</dt><dd>{fmt.clock(today?.sunrise ?? null)}</dd></div><div><dt>Sunset</dt><dd>{fmt.clock(today?.sunset ?? null)}</dd></div>
          <div><dt>Moonrise</dt><dd>{m.rise ? fmt.clock(m.rise) : 'None today'}</dd></div><div><dt>Moonset</dt><dd>{m.set ? fmt.clock(m.set) : 'None today'}</dd></div>
          <div className="full"><dt>Moon</dt><dd>{m.name}, {Math.round(m.fraction * 100)}% lit</dd></div></dl></section>}
        {show('air') && !s.lowData && air && now - air.time < 3 * 3_600_000 && <section aria-labelledby="air"><h2 id="air">Air quality</h2>
          <div className="heat"><strong>{air.usAqi === null ? fmt.DASH : Math.round(air.usAqi)}</strong><span className="lvl plain">{aqiText(air.usAqi)}</span></div>
          <p>US AQI. PM2.5 {air.pm25 ?? fmt.DASH} and PM10 {air.pm10 ?? fmt.DASH} µg/m³. A coarse Copernicus model estimate, so nearby roads or smoke may not show.</p></section>}
      </div>}
    </>
  );
}
