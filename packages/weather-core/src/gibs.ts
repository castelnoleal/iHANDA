import { ProviderError, type ResilientClient } from './resilience';

export const HIMAWARI_IR = { id: 'Himawari_AHI_Band13_Clean_Infrared', matrixSet: 'GoogleMapsCompatible_Level6', maxZoom: 6, geoMatrix: '2km' };

/** Reads the newest end time from a GIBS time domain such as "a/b/PT10M,c/d/PT10M". */
export function latestFromDomain(xml: string): number {
  const domain = /<Domain>([^<]+)<\/Domain>/.exec(xml)?.[1];
  const ends = (domain ?? '').split(',').map((p) => { const s = p.trim().split('/'); return Date.parse(s[1] ?? s[0] ?? ''); }).filter(Number.isFinite);
  if (!ends.length) throw new ProviderError('bad-data', 'NASA GIBS listed no recent satellite images.');
  return Math.max(...ends);
}

const iso = (t: number) => new Date(t).toISOString().replace('.000', '');

/** Finds the newest image time. Without a confirmed time we never show the picture. */
export function fetchLatestSatelliteTime(client: ResilientClient, base: string, now = Date.now): Promise<number> {
  const t = Math.floor(now() / 600_000) * 600_000;
  const url = `${base}/epsg4326/best/1.0.0/${HIMAWARI_IR.id}/default/${HIMAWARI_IR.geoMatrix}/all/${iso(t - 24 * 3_600_000)}--${iso(t)}.xml`;
  return client.request(url, async (r) => latestFromDomain(await r.text()));
}

export const satelliteTiles = (base: string, time: number) =>
  `${base}/epsg3857/best/${HIMAWARI_IR.id}/default/${iso(time)}/${HIMAWARI_IR.matrixSet}/{z}/{y}/{x}.png`;

/** Lists real image times up to the newest, `step` minutes apart, oldest first. Only times NASA lists are used. */
export function framesFromDomain(xml: string, count: number, step = 30, last = latestFromDomain(xml)): number[] {
  const spans = (/<Domain>([^<]+)<\/Domain>/.exec(xml)?.[1] ?? '').split(',').map((p) => { const [a, b] = p.trim().split('/').map((x) => Date.parse(x)); return [a!, Number.isFinite(b) ? b! : a!] as const; }).filter(([a]) => Number.isFinite(a));
  return Array.from({ length: count }, (_, i) => last - (count - 1 - i) * step * 60_000).filter((t) => spans.some(([a, b]) => t >= a && t <= b));
}
/**
 * NASA lists a time a few minutes before its picture is filled in, so the newest one can be blank.
 * `complete` looks at a sample tile, and the loop ends at the newest time that passes.
 */
export async function fetchSatelliteFrames(client: ResilientClient, base: string, count: number, complete: (sampleTile: string) => Promise<boolean>, now = Date.now): Promise<number[]> {
  const t = Math.floor(now() / 600_000) * 600_000;
  const xml = await client.request(`${base}/epsg4326/best/1.0.0/${HIMAWARI_IR.id}/default/${HIMAWARI_IR.geoMatrix}/all/${iso(t - 24 * 3_600_000)}--${iso(t)}.xml`, (r) => r.text());
  for (const c of framesFromDomain(xml, 12, 10).reverse()) if (await complete(satelliteTiles(base, c).replace('{z}/{y}/{x}', '4/7/13')).catch(() => false)) return framesFromDomain(xml, count, 30, c);
  throw new ProviderError('bad-data', 'NASA GIBS has no complete satellite picture from the past two hours.');
}
export type Box = [w: number, s: number, e: number, n: number];
/** One ready-made picture of an area, for the loop that needs no map engine. */
export const satellitePicture = (wms: string, time: number, b: Box, w: number, h: number) => `${wms}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${HIMAWARI_IR.id}&STYLES=&FORMAT=image/jpeg&SRS=EPSG:4326&BBOX=${b.join(',')}&WIDTH=${w}&HEIGHT=${h}&TIME=${iso(time)}`;
export const coastPicture = (wms: string, b: Box, w: number, h: number) => `${wms}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=Coastlines_15m&STYLES=&FORMAT=image/png&TRANSPARENT=true&SRS=EPSG:4326&BBOX=${b.join(',')}&WIDTH=${w}&HEIGHT=${h}`;
