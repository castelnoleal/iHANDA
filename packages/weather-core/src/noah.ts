import { VectorTile, type VectorTileLayer } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import type { Coordinates } from './types';

export const NOAH_LAYERS = {
  flood_5yr: { group: 'flood', name: 'Flood, 5-year rain', attr: 'Var' }, flood_25yr: { group: 'flood', name: 'Flood, 25-year rain', attr: 'Var' }, flood_100yr: { group: 'flood', name: 'Flood, 100-year rain', attr: 'Var' },
  landslide: { group: 'landslide', name: 'Landslide', attr: 'HAZ' }, debris_flow: { group: 'landslide', name: 'Debris flow', attr: 'HAZ' },
  storm_surge_ssa1: { group: 'surge', name: 'Storm surge, advisory 1', attr: 'HAZ' }, storm_surge_ssa2: { group: 'surge', name: 'Storm surge, advisory 2', attr: 'HAZ' }, storm_surge_ssa3: { group: 'surge', name: 'Storm surge, advisory 3', attr: 'HAZ' }, storm_surge_ssa4: { group: 'surge', name: 'Storm surge, advisory 4', attr: 'HAZ' },
} as const;
export type NoahLayer = keyof typeof NOAH_LAYERS;
export type HazardLevel = 0 | 1 | 2 | 3;
export const LEVEL_TEXT = ['None mapped', 'Low', 'Medium', 'High'] as const;
export const DEPTH_TEXT = ['', 'up to 0.5 m deep', '0.5 to 1.5 m deep', 'over 1.5 m deep'] as const;
/** `pin` is the exact spot. `near` is the highest level within about 1 km. */
export type HazardReport = Record<NoahLayer, { pin: HazardLevel; near: HazardLevel }>;
export type GetTile = (z: number, x: number, y: number) => Promise<ArrayBuffer | undefined>;

const Z = 14, N = 2 ** Z;
export function toTile(c: Coordinates) {
  const s = Math.sin((c.lat * Math.PI) / 180);
  return { x: ((c.lon + 180) / 360) * N, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N };
}
type Shape = { level: HazardLevel; rings: { x: number; y: number }[][]; box: [number, number, number, number] };
function shapes(layer: VectorTileLayer, attr: string): Shape[] {
  const out: Shape[] = [];
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i); const v = Math.round(Number(f.properties[attr]));
    if (f.type !== 3 || !(v >= 1 && v <= 3)) continue;
    const rings = f.loadGeometry(); const box: Shape['box'] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const r of rings) for (const p of r) { box[0] = Math.min(box[0], p.x); box[1] = Math.min(box[1], p.y); box[2] = Math.max(box[2], p.x); box[3] = Math.max(box[3], p.y); }
    out.push({ level: v as HazardLevel, rings, box });
  }
  return out;
}
function hit(s: Shape, x: number, y: number) {
  if (x < s.box[0] || x > s.box[2] || y < s.box[1] || y > s.box[3]) return false;
  let inside = false;
  for (const r of s.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i]!, b = r[j]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
/** Reads the hazard level at a spot and nearby from Project NOAH vector tiles. The exact spot never leaves the device; only map squares about 2 km wide are requested. */
export async function assessHazards(getTile: GetTile, at: Coordinates): Promise<HazardReport> {
  const c = toTile(at), r = N / (40_075 * Math.cos((at.lat * Math.PI) / 180)); // tiles per km
  const pts = [{ x: c.x, y: c.y, pin: true }];
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) if ((i || j) && i * i + j * j <= 16) pts.push({ x: c.x + (i / 4) * r, y: c.y + (j / 4) * r, pin: false });
  const keys = [...new Set(pts.map((p) => `${Math.floor(p.x)}/${Math.floor(p.y)}`))];
  const tiles = new Map(await Promise.all(keys.map(async (k) => { const [x, y] = k.split('/').map(Number); const b = await getTile(Z, x!, y!); return [k, b && b.byteLength ? new VectorTile(new PbfReader(new Uint8Array(b))) : null] as const; })));
  const out = {} as HazardReport;
  for (const id of Object.keys(NOAH_LAYERS) as NoahLayer[]) {
    const res = { pin: 0 as HazardLevel, near: 0 as HazardLevel }; const cache = new Map<string, { s: Shape[]; e: number }>();
    for (const [k, t] of tiles) { const l = t?.layers[id]; if (l) cache.set(k, { s: shapes(l, NOAH_LAYERS[id].attr), e: l.extent }); }
    for (const p of pts) {
      const fx = Math.floor(p.x), fy = Math.floor(p.y), t = cache.get(`${fx}/${fy}`); if (!t) continue;
      for (const s of t.s) if (s.level > (p.pin ? res.pin : res.near) && hit(s, (p.x - fx) * t.e, (p.y - fy) * t.e)) { if (p.pin) res.pin = s.level; if (s.level > res.near) res.near = s.level; }
    }
    out[id] = res;
  }
  return out;
}
