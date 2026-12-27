// Preview screenshots using TEST DATA (see apps/web/e2e/mock.ts). Never use these as evidence of live weather.
// Run with: npm run preview:shots -- <folder>
import { chromium } from '@playwright/test';
import { mock, seed } from '../apps/web/e2e/mock.ts';
const out = process.argv[2]; const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const go = async (name, route, o = {}) => {
  const c = await b.newContext({ viewport: o.vp ?? { width: 390, height: 844 }, deviceScaleFactor: o.vp ? 1 : 1.5, timezoneId: 'Asia/Manila', serviceWorkers: 'block' });
  const p = await c.newPage(); p.on('pageerror', (e) => console.log(name, 'ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(name, m.text()));
  await mock(p, { sat: 'ok', ...(o.mock ?? {}) }); if (!o.fresh) await seed(p, { 'wx.place': { id: 'c', name: 'Cebu City', area: 'Cebu', lat: 10.32, lon: 123.89 }, 'wx.settings': { theme: o.theme ?? 'light' } });
  await p.goto(`http://localhost:4173/#/${route}`); await p.waitForTimeout(o.wait ?? 900); if (o.act) await o.act(p);
  await p.screenshot({ path: `${out}/${name}.png`, fullPage: !!o.full }); await c.close();
};
await go('home', 'home'); await go('home-full', 'home', { full: true }); await go('home-dark', 'home', { theme: 'dark' }); await go('desktop', 'home', { vp: { width: 1280, height: 900 } });
await go('tracker', 'tracker', { act: (p) => p.getByRole('slider', { name: 'Hour' }).fill('2') }); await go('alerts', 'alerts'); await go('hazards', 'hazards'); await go('news', 'news', { wait: 7500 }); await go('first', 'home', { fresh: true }); await go('more', 'more');
await go('noahmap', 'map', { wait: 2500, act: async (p) => { await p.getByRole('button', { name: 'Map layers' }).click(); await p.getByRole('combobox').selectOption('flood_100yr'); await p.getByRole('button', { name: 'Map layers' }).click(); await p.waitForTimeout(1200); } });
await go('map', 'map', { wait: 4000, act: async (p) => { await p.getByRole('button', { name: 'Map layers' }).click(); await p.getByRole('switch', { name: /Satellite/ }).check(); await p.waitForTimeout(800); } });
await b.close();
