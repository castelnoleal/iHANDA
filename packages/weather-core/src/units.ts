export type TempUnit = 'C' | 'F'; export type WindUnit = 'kmh' | 'ms' | 'kt' | 'mph'; export type DistUnit = 'km' | 'mi';
export const DASH = '–';
export const temp = (c: number | null, u: TempUnit) => (c === null ? DASH : `${Math.round(u === 'F' ? c * 1.8 + 32 : c)}°`);
const W = { kmh: [1, 'km/h'], ms: [1 / 3.6, 'm/s'], kt: [0.539957, 'kt'], mph: [0.621371, 'mph'] } as const;
export const wind = (k: number | null, u: WindUnit) => (k === null ? DASH : `${Math.round(k * W[u][0])} ${W[u][1]}`);
export function distance(km: number | null, u: DistUnit) {
  if (km === null) return DASH;
  const v = u === 'mi' ? km * 0.621371 : km;
  return `${v < 10 ? v.toFixed(1).replace(/\.0$/, '') : Math.round(v)} ${u}`;
}
export const rain = (mm: number | null) => (mm === null ? DASH : mm > 0 && mm < 0.1 ? '<0.1 mm' : `${mm < 10 ? mm.toFixed(1).replace(/\.0$/, '') : Math.round(mm)} mm`);
export const percent = (p: number | null) => (p === null ? DASH : `${Math.round(p)}%`);
const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', ...o });
const HR = f({ hour: 'numeric', hour12: true }), TM = f({ hour: 'numeric', minute: '2-digit', hour12: true }), WD = f({ weekday: 'short' }), DT = f({ month: 'short', day: 'numeric' }), KEY = f({ year: 'numeric', month: '2-digit', day: '2-digit' });
const up = (s: string) => s.replace(/\s?([ap])\.?m\.?/i, (_, x: string) => `\u00a0${x.toUpperCase()}M`);
export const hour = (t: number) => up(HR.format(t));
export const clock = (t: number | null) => (t === null ? DASH : up(TM.format(t)));
export const weekday = (t: number) => WD.format(t);
export const date = (t: number) => DT.format(t);
export const sameDay = (a: number, b: number) => KEY.format(a) === KEY.format(b);
export function dayName(t: number, now: number) { return sameDay(t, now) ? 'Today' : sameDay(t, now + 86_400_000) ? 'Tomorrow' : weekday(t); }
export function ago(t: number, now: number) {
  const m = Math.floor((now - t) / 60_000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`;
}
