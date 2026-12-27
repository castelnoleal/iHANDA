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
