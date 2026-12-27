// Renders the app icons from icon.svg using a local Chromium (set CHROME to its path if needed).
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
const dir = new URL('../apps/web/public/', import.meta.url).pathname;
const svg = readFileSync(`${dir}icon.svg`, 'utf8');
const b = await chromium.launch({ executablePath: process.env.CHROME });
for (const [name, size, mask] of [['icon-192', 192], ['icon-512', 512], ['icon-maskable-512', 512, true]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  // Maskable: full-bleed square with the drawing inside the safe zone.
  const s = mask ? svg.replace('rx="104"', '').replace('viewBox="0 0 512 512"', 'viewBox="-40 -40 592 592" style="background:#0A6576"') : svg;
  await p.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${s}`);
  await p.screenshot({ path: `${dir}${name}.png`, omitBackground: true });
}
await b.close();
