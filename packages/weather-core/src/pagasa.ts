import type { Coordinates } from './types';
import { ProviderError } from './resilience';
import { fold } from './places';

/** One PAGASA alert. Wording, severity and times are PAGASA's own and must be shown unchanged. */
export interface OfficialAlert {
  id: string; title: string; event: string; headline: string; description: string; instruction: string;
  severity: string; urgency: string; certainty: string; msgType: string; allClear: boolean;
  sent: number; expires: number | null; link: string;
  areas: { name: string; polygons: [number, number][][] }[]; // [lat, lon]
}
export interface AlertFeed { fetchedAt: number; feedUpdated: number | null; alerts: OfficialAlert[]; unreadable: number }
export type BulletinState = 'issued' | 'none' | 'unknown';
export interface Bulletin { id: 'cyclone' | 'advisory' | 'rainfall' | 'thunderstorm' | 'synopsis'; state: BulletinState; issued: string | null; text: string; url: string }
export interface Bulletins { fetchedAt: number; office: Office; items: Bulletin[] }

export const OFFICES = { nlprsd: 'Northern Luzon', ncrprsd: 'Metro Manila and nearby', slprsd: 'Southern Luzon', visprsd: 'Visayas', minprsd: 'Mindanao' } as const;
export type Office = keyof typeof OFFICES;
export function officeFor(region: string, province: string): Office {
  const r = fold(region), p = fold(province);
  if (/visayas/.test(r)) return 'visprsd';
  if (/mindanao|davao|caraga|amboanga|soccsksargen/.test(r)) return 'minprsd';
  if (/ilocos|cagayan|cordillera/.test(r) || p === 'aurora') return 'nlprsd';
  if (/bicol|mimaropa/.test(r)) return 'slprsd';
  return 'ncrprsd'; // Metro Manila, Central Luzon, Calabarzon
}

export function inPolygon(p: Coordinates, ring: [number, number][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ay, ax] = ring[i]!, [by, bx] = ring[j]!;
    if (ay > p.lat !== by > p.lat && p.lon < ((bx - ax) * (p.lat - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
/** An alert covers a place when a polygon contains it, or when an area without a polygon names its province. */
export function covers(a: OfficialAlert, at: Coordinates, province: string): boolean {
  const p = fold(province);
  return a.areas.some((x) => (x.polygons.length ? x.polygons.some((r) => inPolygon(at, r)) : p.length > 2 && fold(x.name).includes(p)));
}
export const activeAlerts = (f: AlertFeed, now: number) => f.alerts.filter((a) => !a.allClear && (a.expires === null ? now - a.sent < 24 * 3_600_000 : a.expires > now));

/** Checks the shape of a relay reply so a wrong server is an error, not an empty list of warnings. */
export function checkFeed(j: unknown): AlertFeed {
  const f = j as AlertFeed;
  if (!f || typeof f.fetchedAt !== 'number' || !Array.isArray(f.alerts)) throw new ProviderError('bad-data', 'The PAGASA relay gave an unexpected reply.');
  return f;
}
export function checkBulletins(j: unknown): Bulletins {
  const f = j as Bulletins;
  if (!f || typeof f.fetchedAt !== 'number' || !Array.isArray(f.items)) throw new ProviderError('bad-data', 'The PAGASA relay gave an unexpected reply.');
  return f;
}

/** PAGASA writes issue times a few ways, always in Manila time: "8:00 PM, 27 December 2026(Sunday)". */
export function issuedTime(s: string | null): number | null {
  const m = /(\d{1,2}):(\d{2})\s*([AP])\.?M\.?,?\s+(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})/i.exec(s ?? '');
  if (!m) return null;
  const h = (Number(m[1]) % 12) + (m[3]!.toUpperCase() === 'P' ? 12 : 0);
  const t = Date.parse(`${m[4]} ${m[5]} ${m[6]} ${String(h).padStart(2, '0')}:${m[2]}:00 GMT+0800`);
  return Number.isFinite(t) ? t : null;
}
export interface Notice { id: string; title: string; body: string; time: number }
/**
 * A heavy rainfall warning that names the place's province. Rainfall advisories are left out: they often cover light rain.
 * PAGASA lists towns, but not always the same way, so the notice covers the province and says to check.
 */
export function heavyRainNotice(b: Bulletin | undefined, place: { name: string; area: string }, now: number): Notice | null {
  if (!b || b.id !== 'rainfall' || b.state !== 'issued') return null;
  const first = b.text.split('\n')[0]!.replace(/#\S+/g, '').trim();
  if (!/^heavy rainfall warning/i.test(first) || /\b(final|terminated|lifted|cancel+ed)\b/i.test(first)) return null;
  const time = issuedTime(b.issued);
  if (time !== null && now - time > 6 * 3_600_000) return null; // PAGASA renews these every few hours
  const body = ` ${fold(b.text.split('\n').slice(1).join(' '))} `, area = fold(place.area), town = fold(place.name).replace(/^(near|city of) /, '').replace(/ city$/, '');
  // "Samar" must not match "Northern Samar", nor "Cotabato" "South Cotabato".
  const longer = ['northern', 'eastern', 'southern', 'south', 'north'].filter((w) => !area.startsWith(`${w} `));
  const named = area.length > 2 && [...body.matchAll(new RegExp(` ${area} `, 'g'))].some((m) => !longer.some((w) => body.slice(0, m.index).endsWith(` ${w}`) && !(area === 'cotabato' && w === 'north')));
  if (!named) return null;
  const listed = town !== area && town.length > 3 && body.includes(` ${town} `);
  const level = /\b(red|orange|yellow)\b(?= (?:rainfall )?warning| warning level)/i.exec(b.text)?.[1];
  return { id: `rain-${fold(first).replace(/ /g, '-')}-${time ?? fold(b.issued ?? 'undated').replace(/ /g, '-')}`, title: `PAGASA: ${first}`, time: time ?? now,
    body: `${listed ? `Names ${place.name}, ${place.area}` : `Names ${place.area}. Check if your town is listed`}.${level ? ' See the warning colour for your area.' : ''} Flooding is possible in low areas. Open iHANDA for the full warning.` };
}
