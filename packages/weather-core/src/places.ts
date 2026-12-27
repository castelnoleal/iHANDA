import type { Coordinates } from './types';
/** [name, province, region, lat, lon] */
export type PlaceRow = [string, string, string, number, number];
export interface PlaceHit extends Coordinates { name: string; area: string }
const toHit = (r: PlaceRow): PlaceHit => ({ name: r[0], area: r[1] || r[2], lat: r[3], lon: r[4] });
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/z/g, 's').replace(/[^a-z0-9]+/g, ' ').trim(); // z/s: Legazpi and Legaspi are the same city

export function distanceKm(a: Coordinates, b: Coordinates) {
  const r = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}
export const inCoverage = (c: Coordinates) => c.lat >= 4 && c.lat <= 22 && c.lon >= 114 && c.lon <= 128;

export function parseCoordinates(q: string): Coordinates | null {
  const m = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(q);
  if (!m) return null;
  const c = { lat: Number(m[1]), lon: Number(m[2]) };
  return Math.abs(c.lat) <= 90 && Math.abs(c.lon) <= 180 ? c : null;
}

export function searchPlaces(rows: PlaceRow[], q: string, limit = 12): PlaceHit[] {
  const hits = search(rows, q, limit);
  // "Tacloban City" is listed as "Tacloban".
  return hits.length || !/\scity$/i.test(q.trim()) ? hits : search(rows, q.trim().replace(/\scity$/i, ''), limit);
}
function search(rows: PlaceRow[], q: string, limit: number): PlaceHit[] {
  const words = fold(q).split(' ').filter(Boolean);
  if (!words.length || words.join('').length < 2) return [];
  const full = words.join(' ');
  const out: [number, PlaceRow][] = [];
  for (const r of rows) {
    const n = fold(r[0]);
    const all = `${n} ${fold(r[1])} ${fold(r[2])}`;
    if (!words.every((w) => all.includes(w)) || !n.includes(words[0]!)) continue;
    const bare = n.replace(/^city of | city$/g, '');
    out.push([(n === full || bare === full ? 0 : n.startsWith(full) ? 1 : n.startsWith(words[0]!) ? 2 : 3) * 100 + n.length, r]);
  }
  return out.sort((a, b) => a[0] - b[0]).slice(0, limit).map((x) => toHit(x[1]));
}
export function nearestPlace(rows: PlaceRow[], c: Coordinates): (PlaceHit & { km: number }) | null {
  let best: PlaceRow | null = null, km = Infinity;
  for (const r of rows) { const d = distanceKm(c, { lat: r[3], lon: r[4] }); if (d < km) { km = d; best = r; } }
  return best && km <= 60 ? { ...toHit(best), km } : null;
}
/** Province and region for a point, or null when no listed place is near. */
export function whereIs(rows: PlaceRow[], c: Coordinates): { name: string; area: string; region: string } | null {
  const n = nearestPlace(rows, c), r = n && rows.find((x) => x[0] === n.name && x[3] === n.lat && x[4] === n.lon);
  return r ? { name: r[0], area: r[1] || r[2], region: r[2] } : null;
}
