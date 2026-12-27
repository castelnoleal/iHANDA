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
