import type { AirQuality, Forecast, Hour } from './types';
import { describeCode, heatIndex, hoursFrom, rainOutlook } from './derived';
import { clock, hour as hourText, sameDay } from './units';

export type TipId = 'route' | 'storm' | 'raincoat' | 'umbrella' | 'shoes' | 'wind' | 'cool' | 'fan' | 'water' | 'sun' | 'mask' | 'fog' | 'jacket' | 'laundry' | 'easy';
export interface Tip { id: TipId; title: string; why: string }
const top = (hs: Hour[], v: (h: Hour) => number | null) => hs.reduce<{ v: number; t: number } | null>((m, h) => { const x = v(h); return x !== null && (!m || x > m.v) ? { v: x, t: h.time } : m; }, null);

/** What to bring or do in the next 12 hours, most important first. Plain rules on forecast values, never official advice. */
export function suggest(f: Forecast, now: number, air: AirQuality | null = null, temp: (c: number) => string = (c) => `${Math.round(c)}°`): Tip[] {
  const hs = hoursFrom(f, now, 12), known = hs.filter((h) => h.rain !== null), out: Tip[] = [];
  if (!hs.length) return out;
  const add = (id: TipId, title: string, why: string) => out.push({ id, title, why });
  const at = (t: number) => (t <= now ? 'now' : `around ${hourText(t)}${sameDay(t, now) ? '' : ' tomorrow'}`);
  const total = known.reduce((s, h) => s + h.rain!, 0), most = top(known, (h) => h.rain), gust = top(hs, (h) => h.windGust), heat = top(hs, (h) => heatIndex(h.temperature, h.humidity)), uv = top(hs, (h) => h.uv), cold = hs.reduce((m, h) => (h.temperature !== null && h.temperature < m ? h.temperature : m), 99);
  const storm = hs.find((h) => (h.code ?? 0) >= 95), o = rainOutlook(f, now), soon = o.from !== null && o.from < now + 12 * 3_600_000, hard = (most?.v ?? 0) >= 2.5, windy = (gust?.v ?? 0) >= 40, hi = Math.round(heat?.v ?? 0);
  if (total >= 30 || (most?.v ?? 0) >= 15) add('route', 'Avoid low roads', `About ${Math.round(total)} mm of rain by ${hourText(now + 12 * 3_600_000)}`);
  if (storm) add('storm', 'Stay indoors in thunder', `Thunderstorm possible ${at(storm.time)}`);
  if (soon && (hard || windy)) add('raincoat', 'Wear a raincoat', windy ? 'Wind may flip an umbrella' : `Heaviest rain ${at(most!.t)}`);
  const wetNow = now - f.current.time < 90 * 60_000 && ['drizzle', 'rain', 'storm'].includes(describeCode(f.current.code).sky);
  if (soon && !windy) add('umbrella', 'Bring an umbrella', o.kind === 'rain-now' ? 'Rain likely now' : `Rain likely from ${hourText(o.from!)}`);
  else if (!soon && wetNow) add('umbrella', 'Bring an umbrella', 'It may still be raining now');
  else if (!soon && known.some((h) => (h.rainChance ?? 0) >= 30)) { const p = top(known, (h) => h.rainChance)!; add('umbrella', 'Pack a small umbrella', `${Math.round(p.v)}% chance of rain ${at(p.t)}`); }
  if (total >= 4 && soon) add('shoes', 'Skip running shoes', 'Wear boots or shoes that can get wet');
  if ((gust?.v ?? 0) >= 50) add('wind', 'Tie down loose items', `Gusts to ${Math.round(gust!.v)} km/h ${at(gust!.t)}`);
  if (hi >= 42) add('cool', 'Rest somewhere cool', `Feels like ${temp(hi)} ${at(heat!.t)}. A fan is not enough`);
  else if (hi >= 33) add('fan', 'Bring a mini fan', `A JisuLife or similar. Feels like ${temp(hi)} ${at(heat!.t)}`);
  if (hi >= 33) add('water', 'Carry water', 'Drink before you feel thirsty');
  if ((uv?.v ?? 0) >= 6) add('sun', 'Hat and sunscreen', `Strong sun ${at(uv!.t)}, UV ${Math.round(uv!.v)}`);
  if ((air?.usAqi ?? 0) > 100) add('mask', 'Wear a mask outside', `Air quality index ${Math.round(air!.usAqi!)}`);
  const fog = hs.find((h) => describeCode(h.code).sky === 'fog' || (h.visibility !== null && h.visibility < 1000)); if (fog) add('fog', 'Drive with low beams', `Poor visibility ${at(fog.time)}`);
  if (cold <= 21) add('jacket', 'Bring a jacket', `Down to ${temp(cold)}`);
  const day = hs.filter((h) => h.isDay); // drying needs several known-dry daylight hours
  if (!soon && !wetNow && day.length >= 4 && day.every((h) => h.rain !== null && h.rain < 0.1 && (h.rainChance ?? 0) < 25)) add('laundry', 'Hang the laundry', `Dry until about ${clock(day.at(-1)!.time + 3_600_000)}`);
  if (!out.length && known.length >= 8) add('easy', 'Nothing special needed', 'No rain, strong wind or high heat forecast');
  return out;
}

export type SceneKind = 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'heavy' | 'storm' | 'unknown';
export interface SceneSpec { kind: SceneKind; phase: 'day' | 'dusk' | 'night'; wind: number }
/** Picks the backdrop from the same values the text uses, so the picture never disagrees with the words. */
export function sceneFor(c: { code: number | null; rain: number | null; windSpeed: number | null; isDay: boolean }, now: number, sunrise: number | null, sunset: number | null): SceneSpec {
  const s = describeCode(c.code).sky, near = (t: number | null) => t !== null && Math.abs(now - t) < 35 * 60_000;
  const heavy = s === 'rain' && ((c.rain ?? 0) >= 7.5 || c.code === 65 || c.code === 82);
  return { kind: heavy ? 'heavy' : s, phase: near(sunrise) || near(sunset) ? 'dusk' : c.isDay ? 'day' : 'night', wind: c.windSpeed ?? 8 };
}
