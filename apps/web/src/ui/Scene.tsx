import { useEffect, useRef } from 'react';
import type { SceneSpec } from '@wx/core';

/** Sky colours, top to horizon. The upper two stay dark enough for white text. */
const SKY: Record<string, [string, string, string]> = {
  'clear-day': ['#0B4F8F', '#1F73AE', '#F3D7A2'], 'partly-day': ['#13558F', '#2C74A6', '#DCE6E4'], 'cloudy-day': ['#3B5361', '#55707E', '#A9B9BD'], 'fog-day': ['#4C5F66', '#61767D', '#B9C4C3'],
  'drizzle-day': ['#304A58', '#48636F', '#93A7AC'], 'rain-day': ['#243C4B', '#3B5665', '#7F969E'], 'heavy-day': ['#192C38', '#2D4453', '#62787F'], 'storm-day': ['#171C2E', '#2C3249', '#6A6A7C'],
  'clear-night': ['#070F2B', '#152352', '#3A4A7C'], 'partly-night': ['#0B1430', '#1C2A52', '#3F4D74'], 'cloudy-night': ['#141C28', '#28333F', '#44525C'], 'fog-night': ['#1B2329', '#303B41', '#525E62'],
  'drizzle-night': ['#0F1A25', '#1F2E3A', '#374955'], 'rain-night': ['#0B151F', '#1A2833', '#2F404B'], 'heavy-night': ['#070E16', '#131F29', '#26353F'], 'storm-night': ['#0A0B18', '#191B2E', '#34354B'],
  'clear-dusk': ['#33265E', '#7C3B63', '#F2A45C'], 'partly-dusk': ['#362B5C', '#74405F', '#E59A62'],
};
export const skyOf = (s: SceneSpec) => s.kind === 'unknown' ? (['#3B5361', '#55707E', '#7F969E'] as const) : SKY[`${s.kind}-${s.phase}`] ?? SKY[`${s.kind}-day`]!;

const rnd = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const WET: Record<string, number> = { drizzle: 45, rain: 110, heavy: 230, storm: 190 };

/** A small coast that behaves like the forecast: palms lean with the wind, rain falls harder when more is expected. */
export function Scene({ spec, still }: { spec: SceneSpec; still: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { kind, phase, wind } = spec;
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext('2d'); if (!g) return;
    let W = 0, H = 0, raf = 0, last = 0, seen = true, back: HTMLCanvasElement | null = null, puffs: HTMLCanvasElement[] = [];
    const quiet = still || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sky = skyOf(spec), night = phase === 'night', wet = WET[kind] ?? 0, gust = Math.min(1, wind / 60), dim = kind === 'heavy' || kind === 'storm';
    const land = night ? '#0A1418' : dim ? '#1A2B2D' : wet || kind === 'cloudy' ? '#25403D' : phase === 'dusk' ? '#2B2233' : '#1E5148', far = night ? '#16222F' : wet || kind === 'cloudy' || kind === 'fog' ? '#4F666D' : phase === 'dusk' ? '#6A3F63' : '#3F7F92';
    const sea = night ? ['#101D2C', '#0A141F'] : wet || kind === 'cloudy' || kind === 'fog' ? ['#5B767D', '#35505A'] : phase === 'dusk' ? ['#A6586A', '#40294F'] : ['#2F93A8', '#0F5F78'];
    const layer = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
    const setup = () => {
      const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); if (!r.width || !r.height) return false; W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
      back = layer(W * d, H * d); const b = back.getContext('2d')!; b.scale(d, d); const hz = H - 62;
      const s = b.createLinearGradient(0, 0, 0, hz); s.addColorStop(0, sky[0]); s.addColorStop(0.7, sky[1]); s.addColorStop(1, sky[2]); b.fillStyle = s; b.fillRect(0, 0, W, hz + 1);
      if (night && (kind === 'clear' || kind === 'partly')) for (let i = 0; i < 70; i++) { b.fillStyle = `rgba(255,255,255,${0.25 + rnd(i) * 0.6})`; b.beginPath(); b.arc(rnd(i + 9) * W, rnd(i + 70) * hz * 0.85, 0.5 + rnd(i + 200) * 0.9, 0, 7); b.fill(); }
      if (kind !== 'unknown') { // volcano, ridge, sea
        b.fillStyle = far; b.beginPath(); const x = W * 0.72; b.moveTo(x - 150, hz); b.bezierCurveTo(x - 70, hz - 14, x - 32, hz - 62, x - 9, hz - 78); b.lineTo(x + 9, hz - 78); b.bezierCurveTo(x + 32, hz - 62, x + 74, hz - 14, x + 160, hz); b.fill();
        b.globalAlpha = 0.75; b.beginPath(); b.moveTo(0, hz); b.bezierCurveTo(W * 0.12, hz - 26, W * 0.24, hz - 20, W * 0.36, hz - 7); b.lineTo(W * 0.5, hz); b.fill(); b.globalAlpha = 1;
        const q = b.createLinearGradient(0, hz, 0, H); q.addColorStop(0, sea[0]!); q.addColorStop(1, sea[1]!); b.fillStyle = q; b.fillRect(0, hz, W, H - hz);
      }
      puffs = [0, 1, 2].map((n) => { const c = layer(240 * d, 90 * d), p = c.getContext('2d')!; p.scale(d, d); const tone = night ? '60,72,92' : dim ? '78,90,104' : wet || kind === 'cloudy' ? '176,190,197' : phase === 'dusk' ? '246,190,160' : '255,255,255'; p.fillStyle = `rgb(${tone})`; p.beginPath(); for (let i = 0; i < 7; i++) { const cx = 38 + i * 27, cy = 58 - Math.sin((i / 6) * Math.PI) * (16 + n * 5) - rnd(n * 9 + i) * 8, cr = 17 + Math.sin((i / 6) * Math.PI) * 14; p.moveTo(cx + cr, cy); p.arc(cx, cy, cr, 0, 7); } p.fill(); p.globalCompositeOperation = 'destination-out'; const f = p.createLinearGradient(0, 40, 0, 86); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,1)'); p.fillStyle = f; p.fillRect(0, 0, 240, 90); return c; });
      return true;
    };
    const palm = (x: number, y: number, h: number, t: number, k: number) => {
      const lean = 4 + gust * 26 + Math.sin(t * (1 + gust * 2.4) + k) * (2 + gust * 7), tx = x + lean, ty = y - h; g.strokeStyle = land; g.lineCap = 'round'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - 3, y - h * 0.55, tx, ty); g.stroke();
      g.lineWidth = 3; for (let i = 0; i < 8; i++) { const a = -Math.PI + (i / 7) * Math.PI + Math.sin(t * 1.7 + i + k) * 0.06 + gust * 0.5, l = h * 0.42, ex = tx + Math.cos(a) * l + gust * 8, ey = ty + Math.sin(a) * l * 0.55 + 9; g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + Math.cos(a) * l * 0.6, ty + Math.sin(a) * l * 0.8 - 5, ex, ey); g.stroke(); }
    };
    const draw = (ms: number) => {
      const t = ms / 1000, hz = H - 62; g.clearRect(0, 0, W, H); g.drawImage(back!, 0, 0, W, H); if (kind === 'unknown') return;
      if (kind === 'clear' || kind === 'partly') { // sun or moon, low on the right so it stays clear of the words
        const x = W * 0.84, y = phase === 'dusk' ? hz - 26 : 104;
        if (night) { g.fillStyle = 'rgba(214,224,255,.12)'; g.beginPath(); g.arc(x, y, 38 + Math.sin(t * 0.8) * 2, 0, 7); g.fill(); g.fillStyle = '#E9EDFA'; g.beginPath(); g.arc(x, y, 21, 0, 7); g.fill(); g.fillStyle = '#CDD5EA'; for (const [a, b, r] of [[-7, -4, 4], [6, 5, 5], [3, -9, 2.5]]) { g.beginPath(); g.arc(x + a!, y + b!, r!, 0, 7); g.fill(); } }
        else { g.save(); g.translate(x, y); g.rotate(t * 0.12); g.fillStyle = 'rgba(255,214,110,.28)'; for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); const l = 60 + Math.sin(t * 1.4 + i) * 5; g.beginPath(); g.moveTo(-5, 30); g.lineTo(0, l); g.lineTo(5, 30); g.fill(); } g.restore(); g.fillStyle = 'rgba(255,214,110,.22)'; g.beginPath(); g.arc(x, y, 37 + Math.sin(t) * 2, 0, 7); g.fill(); g.fillStyle = '#FFD25E'; g.beginPath(); g.arc(x, y, 25, 0, 7); g.fill(); }
      }
      const n = kind === 'clear' ? 1 : kind === 'partly' ? 4 : 8; for (let i = 0; i < n; i++) { const sp = (5 + rnd(i) * 7) * (0.6 + gust * 3), sz = 0.7 + rnd(i + 40) * 0.8, w = 240 * sz, x = ((rnd(i + 3) * (W + w) + t * sp) % (W + w)) - w, y = n > 4 ? -34 + rnd(i + 20) * hz * 0.34 : hz * (0.42 + rnd(i + 20) * 0.26); g.globalAlpha = n > 4 ? (kind === 'cloudy' ? 0.24 : 0.3) : 0.5; g.drawImage(puffs[i % 3]!, x, y, w, 90 * sz); } g.globalAlpha = 1;
      { const f = g.createLinearGradient(0, 0, W < 600 ? W * 0.95 : 560, 0); f.addColorStop(0, `${sky[0]}D9`); f.addColorStop(0.6, `${sky[0]}8C`); f.addColorStop(1, `${sky[0]}00`); g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = f; for (let y = 0; y < hz - 34; y += 3) { g.globalAlpha = Math.min(1, (hz - 34 - y) / 60); g.fillRect(0, y, W, 3); } g.restore(); } // keeps the words readable over moving clouds
      const flash = kind === 'storm' ? Math.max(0, 1 - ((t % 6.5) / 0.45)) : 0; // one soft flash every 6.5 s, well under the photosensitivity limit
      if (flash > 0 && t > 1) { g.fillStyle = `rgba(214,222,255,${flash * 0.22})`; g.fillRect(0, 0, W, hz); const s = Math.floor(t / 6.5); let x = W * (0.56 + rnd(s) * 0.34), y = 40; g.strokeStyle = `rgba(255,244,196,${flash})`; g.lineWidth = 2.5; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(x, y); while (y < hz - 6) { x += (rnd(s * 7 + y) - 0.5) * 34; y += 20; g.lineTo(x, y); } g.stroke(); }
      g.strokeStyle = night ? 'rgba(190,205,235,.22)' : 'rgba(255,255,255,.32)'; g.lineWidth = 1.5; for (let i = 0; i < 9; i++) { const y = hz + 7 + i * 6, x = ((rnd(i + 5) * W + t * (6 + gust * 26) * (i % 2 ? 1 : 0.6)) % (W + 80)) - 60; g.beginPath(); for (let k = 0; k <= 40; k += 8) g.lineTo(x + k, y + Math.sin(k / 7 + t * 2) * (1 + gust * 2.5)); g.stroke(); }
      const bx = W * 0.6, by = hz + 22 + Math.sin(t * 1.5) * (1.5 + gust * 5); g.save(); g.translate(bx, by); g.rotate(Math.sin(t * 1.2) * (0.02 + gust * 0.1)); g.fillStyle = land; g.beginPath(); g.moveTo(-30, -3); g.quadraticCurveTo(0, 9, 30, -5); g.lineTo(24, 4); g.quadraticCurveTo(0, 11, -24, 4); g.fill(); g.strokeStyle = land; g.lineWidth = 2; g.beginPath(); g.moveTo(-27, 11); g.lineTo(27, 11); g.moveTo(-14, 3); g.lineTo(-14, 11); g.moveTo(14, 3); g.lineTo(14, 11); g.moveTo(0, 3); g.lineTo(0, -28); g.stroke(); if (!wet && gust < 0.6) { g.fillStyle = night ? '#6B7690' : '#F6E7C8'; g.beginPath(); g.moveTo(2, -28); g.quadraticCurveTo(20, -14, 19, -3); g.lineTo(2, -3); g.fill(); } g.restore();
      g.fillStyle = land; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H - 34); g.quadraticCurveTo(W * 0.2, H - 38, W * 0.44, H); g.fill(); palm(24, H - 30, 58, t, 0); palm(58, H - 28, 44, t, 2);
      const hx = 92, hy = H - 29; g.fillRect(hx + 4, hy - 8, 3, 14); g.fillRect(hx + 33, hy - 8, 3, 14); g.fillRect(hx, hy - 24, 40, 17); g.beginPath(); g.moveTo(hx - 8, hy - 22); g.lineTo(hx + 12, hy - 44); g.lineTo(hx + 28, hy - 44); g.lineTo(hx + 48, hy - 22); g.fill(); g.fillStyle = night || dim || phase === 'dusk' ? '#FFD27A' : '#CFE3DD'; g.fillRect(hx + 14, hy - 20, 11, 9);
      if (wet) { const slant = 0.12 + gust * 0.9, len = kind === 'drizzle' ? 7 : dim ? 19 : 13, v = kind === 'drizzle' ? 260 : dim ? 720 : 520; g.strokeStyle = night ? 'rgba(170,200,225,.38)' : 'rgba(214,232,242,.42)'; g.lineWidth = dim ? 1.5 : 1.2; g.beginPath(); const count = Math.round((wet * W) / 390); for (let i = 0; i < count; i++) { const y = ((rnd(i) * (H + 40) + t * v * (0.8 + rnd(i + 90) * 0.4)) % (H + 40)) - 20, x = ((((rnd(i + 31) * (W + 160) + y * slant) % (W + 160)) + (W + 160)) % (W + 160)) - 80; g.moveTo(x, y); g.lineTo(x + len * slant, y + len); } g.stroke(); g.strokeStyle = 'rgba(214,232,242,.35)'; g.beginPath(); for (let i = 0; i < count / 9; i++) { const p = (t * 1.6 + rnd(i + 11)) % 1, k = Math.floor(t * 1.6 + rnd(i + 11)), x = rnd(i * 3 + k) * W, y = hz + 12 + rnd(i * 5 + k) * 44; g.moveTo(x + p * 8, y); g.ellipse(x, y, p * 8, p * 2.6, 0, 0, 7); } g.globalAlpha = 0.6; g.stroke(); g.globalAlpha = 1; }
      if (kind === 'fog') for (let i = 0; i < 4; i++) { const y = hz - 60 + i * 26, f = g.createLinearGradient(0, y - 20, 0, y + 20); f.addColorStop(0, 'rgba(220,228,228,0)'); f.addColorStop(0.5, `rgba(${night ? '120,134,140' : '220,228,228'},${0.3 + Math.sin(t * 0.5 + i) * 0.1})`); f.addColorStop(1, 'rgba(220,228,228,0)'); g.fillStyle = f; g.fillRect(0, y - 20, W, 40); }
    };
    const loop = (ms: number) => { raf = 0; if (ms - last > 32) { last = ms; draw(ms); } if (seen && !document.hidden && !quiet) raf = requestAnimationFrame(loop); };
    const wake = () => { if (!raf && back && !quiet && seen && !document.hidden) raf = requestAnimationFrame(loop); };
    const size = () => { if (setup()) { draw(2500); wake(); } };
    const ro = new ResizeObserver(size), io = new IntersectionObserver(([e]) => { seen = e!.isIntersecting; wake(); }); ro.observe(cv); io.observe(cv); document.addEventListener('visibilitychange', wake);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', wake); };
  }, [kind, phase, Math.round(wind / 5), still]);
  return <canvas ref={ref} className="scene" data-scene={`${kind}-${phase}`} aria-hidden="true" />;
}
