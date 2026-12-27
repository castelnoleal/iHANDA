import { useCallback, useEffect, useState } from 'react';
import { fetchSatelliteFrames } from '@wx/core';
import { URLS } from '../config';
import { clients, useApp } from './app';
export interface Sat { frames: number[]; error: string | null; loading: boolean; reload: () => void }
/** True when nearly all of a tile that covers the Philippines holds a picture, not empty or black space. */
async function complete(url: string) {
  const r = await fetch(url, { signal: AbortSignal.timeout(15_000) }); if (!r.ok) return false;
  const b = await createImageBitmap(await r.blob()), c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(b, 0, 0, 32, 32); const d = g.getImageData(0, 0, 32, 32).data;
  let empty = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3]! < 40 || d[i]! + d[i + 1]! + d[i + 2]! < 12) empty++;
  return empty < 32 * 32 * 0.03;
}
let saved: { t: number; n: number; frames: number[] } | null = null;
/** Newest image times, checked again every 10 minutes while the screen is open. Shared by Home and Map. */
export function useSatellite(on = true): Sat {
  const { settings, online } = useApp(); const n = settings.lowData ? 1 : 7;
  const [s, set] = useState<Omit<Sat, 'reload'>>({ frames: saved?.n === n ? saved.frames : [], error: null, loading: true });
  const go = useCallback(async (force = false) => {
    if (!force && saved && saved.n === n && Date.now() - saved.t < 9 * 60_000) return set({ frames: saved.frames, error: null, loading: false });
    set((x) => ({ ...x, loading: true }));
    try { const frames = await fetchSatelliteFrames(clients.satellite, URLS.gibs, n, complete); saved = { t: Date.now(), n, frames }; set({ frames, error: null, loading: false }); }
    catch (e) { set((x) => ({ frames: x.frames, error: e instanceof Error ? e.message : 'Unknown problem.', loading: false })); }
  }, [n]);
  useEffect(() => { if (!on || !online) return; void go(); const t = setInterval(() => { if (!document.hidden) void go(); }, 600_000); return () => clearInterval(t); }, [go, on, online]);
  return { ...s, reload: () => void go(true) };
}
/** Steps through frames, resting on the newest one. */
export function useStep(count: number, playing: boolean) {
  const [i, setI] = useState(count - 1);
  useEffect(() => { setI(count - 1); }, [count]);
  useEffect(() => { if (!playing || count < 2) return; const t = setTimeout(() => setI((x) => (x + 1) % count), i === count - 1 ? 1800 : 550); return () => clearTimeout(t); }, [i, playing, count]);
  return [Math.max(0, Math.min(i, count - 1)), setI] as const;
}
