// Extracts Philippine places from the GeoNames-derived "cities.json" package (CC BY 4.0).
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const req = createRequire(import.meta.url);
const a1 = new Map(req('cities.json/admin1.json').map((x) => [x.code, x.name]));
const a2 = new Map(req('cities.json/admin2.json').map((x) => [x.code, x.name.replace(/^Province of /, '')]));
const seen = new Set();
const rows = req('cities.json/cities.json').filter((c) => c.country === 'PH').map((c) => {
  const region = a1.get(`PH.${c.admin1}`) ?? '';
  const prov = c.admin1 === 'NCR' ? 'Metro Manila' : (a2.get(`PH.${c.admin1}.${c.admin2}`) ?? '');
  return [c.name, prov, region, +(+c.lat).toFixed(4), +(+c.lng).toFixed(4)];
}).filter((r) => { const k = r.join(); return seen.has(k) ? false : seen.add(k); }).sort((a, b) => a[0].localeCompare(b[0]));
writeFileSync(new URL('../apps/web/public/data/places-ph.json', import.meta.url), JSON.stringify(rows));
console.log(rows.length, 'places;', rows.filter((r) => !r[1]).length, 'without a province');
