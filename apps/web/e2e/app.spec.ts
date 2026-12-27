import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { hourNow, mock, seed } from './mock';
import { rawForecast } from '../../../packages/weather-core/test/fixture.ts';
const cebu = { id: 'c', name: 'Cebu City', area: 'Cebu', lat: 10.32, lon: 123.89 };

test('first run works without permission or an account', async ({ page }) => {
  await mock(page); await page.goto('/');
  await page.getByRole('button', { name: 'Skip and start with Manila' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Rain likely');
  await expect(page.getByRole('link', { name: /^Manila/ })).toBeVisible();
});
test('GPS place is named, rounded and marked with its accuracy', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']); await context.setGeolocation({ latitude: 7.07311, longitude: 125.61281, accuracy: 2400 });
  const m = await mock(page); await seed(page, {}); await page.goto('/#/places');
  await page.getByRole('button', { name: 'Use my location instead' }).click();
  await expect(page.getByRole('link', { name: /^Davao/ })).toContainText('within 2.4 km');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Rain likely');
  expect(m.calls.some((c) => c.includes('latitude=7.07&longitude=125.61'))).toBe(true); expect(m.calls.join()).not.toContain('7.0731');
});
test('denied location explains what to do', async ({ page }) => {
  await mock(page); await seed(page, {}); await page.goto('/#/places'); await page.getByRole('button', { name: 'Use my location instead' }).click();
  await expect(page.getByRole('alert')).toContainText('Location is blocked');
});
test('outside the Philippines is refused', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']); await context.setGeolocation({ latitude: 35.6, longitude: 139.7 });
  await mock(page); await seed(page, {}); await page.goto('/#/places'); await page.getByRole('button', { name: 'Use my location instead' }).click();
  await expect(page.getByRole('alert')).toContainText('outside the Philippines');
});
test('search, save, label, remove, and Back', async ({ page }) => {
  await mock(page); await seed(page, {}); await page.goto('/'); await page.getByRole('link', { name: /^Manila/ }).click();
  await page.getByRole('searchbox').fill('tacloban city'); await page.getByRole('button', { name: /Tacloban/ }).first().click();
  await expect(page.getByRole('link', { name: /^Tacloban/ })).toBeVisible(); await page.getByRole('link', { name: /^Tacloban/ }).click();
  await page.getByRole('button', { name: /^Save Tacloban/ }).click(); await page.getByLabel('Label for Tacloban').selectOption('home');
  await page.reload(); await expect(page.getByLabel('Label for Tacloban')).toHaveValue('home');
  await page.getByRole('button', { name: 'Remove Tacloban' }).click(); await expect(page.getByText('Save the places you check often')).toBeVisible();
  await page.goBack(); await expect(page).toHaveURL(/#\/home$/);
});
test('chart reads out with the keyboard and has a table', async ({ page }) => {
  await mock(page); await seed(page, {}); await page.goto('/'); await page.getByRole('button', { name: 'Hours' }).click();
  const r = page.getByRole('slider', { name: 'Hour to read' }); const a = await r.getAttribute('aria-valuetext'); await r.press('ArrowRight'); expect(await r.getAttribute('aria-valuetext')).not.toBe(a);
  await page.getByRole('button', { name: '48 h' }).click(); await page.getByRole('button', { name: 'Show as table' }).click(); await expect(page.getByRole('region', { name: 'Hourly forecast table' }).getByRole('row')).toHaveCount(49);
});
test('provider failure with nothing saved shows an error, not numbers', async ({ page }) => {
  await mock(page, { forecastStatus: 500, backup: false }); await seed(page, {}); await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Couldn’t load the forecast'); await expect(page.getByText('°')).toHaveCount(0);
});
test('failure keeps the saved forecast and says so', async ({ page }) => {
  const m = await mock(page); await seed(page, {}); await page.goto('/'); await expect(page.getByRole('heading', { level: 1 })).toContainText('Rain');
  m.forecastStatus = 400; m.backup = false; await page.getByRole('button', { name: 'Refresh forecast' }).click();
  await expect(page.getByRole('alert')).toContainText('Couldn’t update'); await expect(page.getByRole('heading', { level: 1 })).toContainText('Rain');
});
test('old saved data is marked, and expired data is withheld', async ({ page }) => {
  const m = await mock(page, { forecast: { days: 2, rain: undefined, chance: undefined } }); await seed(page, {}); await page.clock.install(); await page.goto('/'); await expect(page.getByRole('heading', { level: 1 })).toContainText('Mostly dry');
  m.forecastStatus = 400; m.backup = false; await page.clock.setSystemTime(Date.now() + 5 * 3_600_000); await page.reload();
  await expect(page.getByText(/saved 5 h ago/)).toBeVisible(); await expect(page.getByText(/This is old/)).toBeVisible();
  await page.clock.setSystemTime(Date.now() + 60 * 3_600_000); await page.reload();
  await expect(page.getByText('This saved forecast has run out')).toBeVisible(); await expect(page.locator('.now, .strip')).toHaveCount(0);
});
test('missing values show as dashes', async ({ page }) => {
  await mock(page, { forecast: { rain: () => null } }); await seed(page, {}); await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('No rain outlook available');
});
test('map opens with satellite clouds on, loops through times, and a tap picks a place', async ({ page }) => {
  const m = await mock(page, { sat: 'ok' }); await seed(page, { 'wx.place': cebu }); await page.goto('/#/map');
  await expect(page.locator('.pin.main')).toBeVisible({ timeout: 20_000 }); await expect(page.getByText(/Clouds at .*newest 1 h ago/)).toBeVisible();
  const t = page.getByRole('slider', { name: 'Satellite picture time' }), was = await t.inputValue(); await expect.poll(() => t.inputValue(), { timeout: 8000 }).not.toBe(was);
  await page.getByRole('button', { name: 'Pause satellite loop' }).click(); const held = await t.inputValue(); await page.waitForTimeout(1300); expect(await t.inputValue()).toBe(held);
  expect(new Set(m.calls.filter((c) => c.includes('epsg3857')).map((c) => /default\/([^/]+)/.exec(c)![1])).size).toBe(7);
  await page.locator('canvas').click({ position: { x: 190, y: 420 } }); await page.getByRole('button', { name: 'Check this spot' }).click(); await expect(page).toHaveURL(/home/);
});
test('old satellite image is flagged; a missing one is never drawn', async ({ page }) => {
  const m = await mock(page, { sat: 'old' }); await seed(page, { 'wx.place': cebu }); await page.goto('/#/map'); await expect(page.locator('.pin.main')).toBeVisible({ timeout: 20_000 }); await expect(page.getByText(/Old image/)).toBeVisible();
  m.sat = 'bad'; await page.goto('about:blank'); await page.waitForTimeout(300); m.calls.length = 0; await page.goto('/#/map'); await expect(page.getByText(/Satellite images are unavailable/)).toBeVisible({ timeout: 20_000 }); expect(m.calls.some((c) => c.endsWith('.png') || c.includes('GetMap'))).toBe(false);
});
test('Home shows a satellite loop with its time and the place marked', async ({ page }) => {
  const m = await mock(page, { sat: 'ok' }); await seed(page, { 'wx.place': cebu }); await page.goto('/'); await expect(page.getByText(/Newest picture 1 h ago/)).toBeVisible(); await expect(page.locator('.here')).toContainText('Cebu City');
  expect(m.calls.filter((c) => c.includes('GetMap') && c.includes('Himawari')).length).toBe(7); await page.getByRole('button', { name: 'Pause satellite loop' }).click(); await expect(page.getByRole('button', { name: 'Play satellite loop' })).toBeVisible();
});
test('blank newest pictures are skipped, and an all-blank set is reported', async ({ page }) => { const m = await mock(page, { sat: 'blank' }); await seed(page, {}); await page.goto('/'); await expect(page.getByText(/Newest picture/)).toBeVisible(); const at = m.calls.filter((c) => c.includes('GetMap') && c.includes('Himawari')).map((c) => Date.parse(new URL(c).searchParams.get('TIME')!)); expect(Math.max(...at)).toBe(hourNow() - 1.5 * 3_600_000); m.sat = 'empty'; await page.reload(); await expect(page.getByText('Satellite pictures can’t be loaded right now.')).toBeVisible(); });
test('low data loads one satellite picture', async ({ page }) => { const m = await mock(page, { sat: 'ok' }); await seed(page, { 'wx.settings': { lowData: true } }); await page.goto('/'); await expect(page.getByText(/Newest picture/)).toBeVisible(); expect(m.calls.filter((c) => c.includes('Himawari') && c.includes('GetMap')).length).toBe(1); });
const code = async (page: Page, now: object) => page.route(/api\.open-meteo\.com/, (r) => { const f = rawForecast({ t0: hourNow(), days: 14 }); Object.assign(f.current, now); return r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: f }); });
for (const [n, now, scene] of [['clear night', { weather_code: 0, is_day: 0 }, 'clear-night'], ['thunderstorm', { weather_code: 95, is_day: 1 }, 'storm-day'], ['heavy rain', { weather_code: 65, is_day: 1 }, 'heavy-day']] as const) test(`backdrop follows the weather: ${n}`, async ({ page }) => {
  await mock(page); await code(page, now); await page.clock.setFixedTime(hourNow()); await seed(page, {}); await page.goto('/'); await expect(page.locator('.scene')).toHaveAttribute('data-scene', new RegExp(`^${scene.split('-')[0]}-`)); if (n !== 'clear night') await expect(page.getByRole('heading', { level: 1 })).toContainText('Rain now');
});
test('backdrop stays neutral when there is no forecast', async ({ page }) => { await mock(page, { forecastStatus: 500, backup: false }); await seed(page, {}); await page.goto('/'); await expect(page.getByRole('alert')).toBeVisible(); await expect(page.locator('.scene')).toHaveAttribute('data-scene', 'unknown-day'); await expect(page.locator('.tips')).toHaveCount(0); });
test('suggestions follow the forecast', async ({ page }) => { await mock(page); await seed(page, {}); await page.goto('/'); const s = page.getByRole('region', { name: 'What to bring and do' }); await expect(s).toContainText('Wear a raincoat'); await expect(s).toContainText('Skip running shoes'); await expect(s.getByRole('listitem')).toHaveCount(4); });
test('PAGASA live map shows inside the app', async ({ page }) => { await mock(page); await page.route(/api\/frame/, (r) => r.fulfill({ json: { embed: 'yes' } })); await seed(page, {}); await page.goto('/#/map'); await page.getByRole('link', { name: 'PAGASA live' }).click(); await expect(page.frameLocator('iframe').getByText('PANaHON test page')).toBeVisible(); await expect(page.getByRole('link', { name: 'Browser' })).toHaveAttribute('href', /panahon/); });
test('if PAGASA refuses embedding, satellite pictures stand in', async ({ page }) => { await mock(page, { sat: 'ok' }); await page.route(/api\/frame/, (r) => r.fulfill({ json: { embed: 'no' } })); await seed(page, {}); await page.goto('/#/pagasa'); await expect(page.getByText(/can’t be shown inside the app/)).toBeVisible(); await expect(page.getByText(/Newest picture/)).toBeVisible(); await expect(page.locator('iframe')).toHaveCount(0); });
test('a story opens inside the app, with the full page only when its publisher allows it', async ({ page }) => {
  await mock(page); let embed = 'no'; await page.route(/api\/frame/, (r) => r.fulfill({ json: { embed } })); await seed(page, { 'wx.place': cebu }); await page.goto('/#/news'); await page.getByRole('link', { name: /Flood hits Cebu City/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Flood hits Cebu City & nearby towns'); await expect(page.getByText('Rain fell.')).toBeVisible(); await expect(page.locator('.art .topic')).toHaveAttribute('data-topic', 'flood'); await expect(page.getByText(/doesn’t let other apps show its pages/)).toBeVisible(); await expect(page.getByRole('link', { name: /Read the full article on/ })).toBeVisible();
  embed = 'yes'; await page.reload(); await page.getByRole('button', { name: 'Read the full article here' }).click(); await expect(page.locator('iframe')).toHaveAttribute('src', 'https://news.test/a'); await page.getByRole('button', { name: 'Close the full article' }).click(); await page.goBack(); await expect(page).toHaveURL(/news$/);
});
test('map failure offers a retry', async ({ page }) => {
  await mock(page, { map: false }); await seed(page, {}); await page.goto('/#/map'); await expect(page.getByText('Map unavailable')).toBeVisible({ timeout: 20_000 });
});
test('tracker labels itself as a model and moves through hours', async ({ page }) => {
  await mock(page); await seed(page, { 'wx.place': cebu }); await page.goto('/#/tracker'); await expect(page.getByText('This is a forecast model, not radar.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No rain forecast around you' })).toBeVisible(); await page.getByRole('slider', { name: 'Hour' }).fill('2'); await expect(page.getByRole('heading', { name: /Nearest forecast rain is about/ })).toBeVisible();
});
test('PAGASA alert for a typed place shows by itself, without GPS', async ({ page }) => {
  await page.addInitScript(() => { navigator.geolocation.getCurrentPosition = () => { throw new Error('GPS must not be used'); }; });
  await mock(page); await page.goto('/'); await page.getByRole('searchbox').fill('cebu city'); await page.getByRole('button', { name: /Cebu City/ }).first().click();
  await expect(page.getByRole('region', { name: 'PAGASA alerts' })).toContainText('TEST flood advisory cebu'); await page.getByRole('region', { name: 'PAGASA alerts' }).getByRole('link').first().click();
  await expect(page.getByText('Test instruction.').first()).toBeVisible(); await expect(page.getByText('severity: Moderate').first()).toBeVisible(); await expect(page.getByText('1 active elsewhere')).toBeVisible();
  await expect(page.getByText('No active tropical cyclone inside the PAR')).toBeVisible(); await expect(page.getByRole('heading', { name: /PAGASA bulletins, Visayas/ })).toBeVisible(); await expect(page.getByText('These are not official warnings.')).toBeVisible();
});
test('no alert here still shows the alert elsewhere; a cyclone reaches Home', async ({ page }) => {
  await mock(page, { tc: true }); await seed(page, {}); await page.goto('/'); await expect(page.getByRole('region', { name: 'PAGASA alerts' })).toContainText('Active tropical cyclone'); await page.goto('/#/alerts');
  await expect(page.getByText('No active alert in PAGASA’s alert feed covers this place.')).toBeVisible(); await expect(page.getByText('2 active elsewhere')).toBeVisible();
});
for (const relay of ['down', 'missing'] as const) test(`relay ${relay}: never reads as “no warnings”`, async ({ page }) => {
  await mock(page, { relay }); await seed(page, {}); await page.goto('/#/alerts'); await expect(page.getByText('PAGASA alerts can’t be checked right now')).toBeVisible({ timeout: 15_000 }); await expect(page.getByText(/No active alert/)).toHaveCount(0);
});
test('NOAH hazards read from the map archive for the place', async ({ page }) => {
  const m = await mock(page); await seed(page, { 'wx.place': cebu }); await page.goto('/'); const h = page.getByRole('region', { name: 'Hazards nearby' }); await expect(h).toContainText(/Flood\s*High/); await expect(h).toContainText('Not live.'); await page.getByRole('link', { name: 'All hazard levels' }).click(); await expect(page.getByRole('row')).toHaveCount(10); await expect(page.getByText('“None mapped” does not mean safe.')).toBeVisible(); expect(m.calls.some((c) => c.includes('huggingface'))).toBe(false);
});
test('without a relay, NOAH is read straight from its host', async ({ page }) => { const m = await mock(page, { relay: 'missing' }); await seed(page, { 'wx.place': cebu }); await page.goto('/#/hazards'); await expect(page.getByRole('row')).toHaveCount(10); expect(m.calls.some((c) => c.includes('huggingface'))).toBe(true); });
test('a busy main forecast falls back to MET Norway and says so', async ({ page }) => { await mock(page, { forecastStatus: 429 }); await seed(page, { 'wx.place': cebu }); await page.goto('/'); await expect(page.getByText(/Backup forecast by MET Norway/)).toBeVisible(); await expect(page.getByText(/rain chance and visibility are missing/)).toBeVisible(); await expect(page.locator('.now')).not.toContainText('Feels like'); await expect(page.getByRole('alert')).toHaveCount(0); });
test('notifications announce each alert once and share only a rounded place', async ({ page }) => {
  await page.addInitScript(() => { const w = window as unknown as Record<string, unknown>; w.sent = JSON.parse(sessionStorage.sent ?? '[]'); class N { static permission = 'granted'; static requestPermission = async () => 'granted'; } w.Notification = N; w.CastelApp = { notify: (t: string, b: string) => { (w.sent as string[]).push(`${t}|${b}`); sessionStorage.sent = JSON.stringify(w.sent); }, setFeedQuery: (q: string) => { w.query = q; }, feedChecksEnabled: () => false }; });
  await mock(page); await seed(page, { 'wx.place': { ...cebu, lat: 10.31571, lon: 123.88541 } }); await page.goto('/#/alerts'); await expect(page.getByText('TEST flood advisory cebu').first()).toBeVisible(); const get = (k: string) => page.evaluate((x) => (window as unknown as Record<string, unknown>)[x], k); expect(await get('sent')).toEqual([]);
  await page.getByRole('switch', { name: /Notify me/ }).check(); await expect.poll(() => get('sent')).toEqual(['PAGASA: General Flood Advisory|Cebu City. TEST flood advisory cebu']); expect(await get('query')).toBe('lat=10.32&lon=123.89'); await page.reload(); await expect(page.getByText('TEST flood advisory cebu').first()).toBeVisible(); await page.waitForTimeout(600); expect(await get('sent')).toHaveLength(1);
  await page.getByRole('switch', { name: /Notify me/ }).uncheck(); expect(await get('query')).toBe('');
});
test('with instApped background checks, the app hands over its rounded place and does not repeat alerts', async ({ page }) => {
  await page.addInitScript(() => { const w = window as unknown as Record<string, unknown>; w.sent = 0; class N { static permission = 'granted'; } w.Notification = N; w.CastelApp = { notify: () => { w.sent = 1; }, setFeedQuery: (q: string) => { w.query = q; }, feedChecksEnabled: () => true }; });
  await mock(page); await seed(page, { 'wx.place': cebu }); await page.goto('/#/alerts'); await expect(page.getByText('Checks about every hour, even when closed')).toBeVisible(); await page.getByRole('switch', { name: /Notify me/ }).check(); await page.waitForTimeout(500); expect(await page.evaluate(() => { const w = window as unknown as Record<string, unknown>; return [w.query, w.sent]; })).toEqual(['lat=10.32&lon=123.89', 0]);
});
test('Tracker falls back to MET Norway when the main service is busy', async ({ page }) => { await mock(page, { forecastStatus: 429 }); await seed(page, { 'wx.place': cebu }); await page.goto('/#/tracker'); await expect(page.getByText(/Backup forecast by MET Norway/)).toBeVisible(); await page.getByRole('slider', { name: 'Hour' }).fill('5'); await expect(page.getByRole('heading', { name: 'Moderate rain forecast where you are' })).toBeVisible(); await expect(page.getByRole('alert')).toHaveCount(0); });
test('NOAH failure offers a retry', async ({ page }) => { const m = await mock(page, { noah: false }); await seed(page, {}); await page.goto('/#/hazards'); await expect(page.getByText('Hazard maps didn’t load')).toBeVisible(); m.noah = true; await page.getByRole('button', { name: 'Try again' }).click(); await expect(page.getByRole('table')).toBeVisible(); });
test('NOAH layer draws on the map with a legend', async ({ page }) => { await mock(page); await seed(page, { 'wx.place': cebu }); await page.goto('/#/map'); await expect(page.locator('.pin.main')).toBeVisible({ timeout: 20_000 }); await expect(page.getByText('Area under a PAGASA alert')).toBeVisible(); await page.getByRole('button', { name: 'Map layers' }).click(); await page.getByRole('combobox').selectOption('flood_100yr'); await page.waitForTimeout(800); await expect(page.getByText('The hazard map did not load.')).toHaveCount(0); await page.getByRole('button', { name: 'Map layers' }).click(); await expect(page.locator('.legend')).toContainText('100-year'); });
test('news is found for the typed place, then nationally', async ({ page }) => { await mock(page); await seed(page, { 'wx.place': cebu }); await page.goto('/#/news'); await expect(page.getByText('Flood hits Cebu City & nearby towns')).toBeVisible(); await expect(page.getByText('Typhoon enters PAR')).toBeVisible(); await expect(page.getByText('Senate')).toHaveCount(0); await expect(page.getByText('They are not official warnings')).toBeVisible(); });
test('settings persist; low data asks for less', async ({ page }) => {
  const m = await mock(page); await seed(page, {}); await page.goto('/#/more'); await page.getByLabel('Theme').selectOption('amoled'); await page.getByLabel('Temperature').selectOption('F'); await page.getByRole('switch', { name: 'Air quality', exact: true }).uncheck(); await page.getByRole('switch', { name: /Low data/ }).check();
  await page.reload(); await expect(page.locator('html')).toHaveAttribute('data-theme', 'amoled'); m.calls.length = 0;
  await page.goto('/#/home'); await page.getByRole('button', { name: 'Refresh forecast' }).click(); await expect.poll(() => m.calls.some((c) => c.includes('forecast_days=7'))).toBe(true); expect(m.calls.some((c) => c.includes('air-quality'))).toBe(false);
});
test('status page reports each source', async ({ page }) => {
  await mock(page, { sat: 'bad' }); await seed(page, {}); await page.goto('/#/status'); await page.getByRole('button', { name: 'Check now' }).nth(6).click(); await expect(page.getByText('Not working')).toBeVisible(); await expect(page.getByText('Working', { exact: true }).first()).toBeVisible();
});
for (const theme of ['light', 'dark', 'amoled', 'contrast']) test(`accessibility and no sideways scroll: ${theme}`, async ({ page }) => {
  await mock(page); await seed(page, { 'wx.settings': { theme } });
  for (const r of ['home', 'places', 'hazards', 'news', 'read/https%3A%2F%2Fnews.test%2Fa', 'pagasa', 'tracker', 'alerts', 'more', 'status', 'about']) {
    await page.goto(`/#/${r}`); await page.waitForTimeout(500);
    const x = await new AxeBuilder({ page }).analyze(); expect(x.violations.map((v) => `${r}: ${v.id} ${v.nodes.map((n) => n.target).join()}`)).toEqual([]);
    for (const width of [320, 390]) { await page.setViewportSize({ width, height: 800 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${r} at ${width}`).toBeLessThanOrEqual(0); }
  }
});
test.describe('installed', () => {
  test.use({ serviceWorkers: 'allow' });
  test('opens offline with the last forecast', async ({ page, context }) => {
    await mock(page); await seed(page, {}); await page.goto('/'); await expect(page.getByRole('heading', { level: 1 })).toContainText('Rain');
    await page.evaluate(async () => { await navigator.serviceWorker.ready; }); await page.waitForTimeout(1500);
    await context.setOffline(true); await page.reload();
    await expect(page.getByText('You’re offline')).toBeVisible(); await expect(page.getByRole('heading', { level: 1 })).toContainText('Rain'); await page.goto('/#/places'); await page.getByRole('searchbox').fill('legazpi'); await expect(page.getByRole('button', { name: /Albay/ }).first()).toBeVisible();
  });
});
void hourNow;
