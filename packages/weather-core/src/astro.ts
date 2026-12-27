import { getMoonIllumination, getMoonTimes } from 'suncalc';
import type { Coordinates } from './types';
export function moon(at: Coordinates, now: number) {
  const t = getMoonTimes(new Date(now), at.lat, at.lon, 480);
  const i = getMoonIllumination(new Date(now));
  const p = i.phase;
  const name = p < 0.03 || p > 0.97 ? 'New moon' : p < 0.22 ? 'Waxing crescent' : p < 0.28 ? 'First quarter' : p < 0.47 ? 'Waxing gibbous' : p < 0.53 ? 'Full moon' : p < 0.72 ? 'Waning gibbous' : p < 0.78 ? 'Last quarter' : 'Waning crescent';
  return { rise: t.rise?.getTime() ?? null, set: t.set?.getTime() ?? null, fraction: i.fraction, name };
}
