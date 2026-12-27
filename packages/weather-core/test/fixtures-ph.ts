/** TEST DATA ONLY: invented alerts, pages and hazard shapes in the formats PAGASA, NOAH and GDELT use. */
import GeoJSONVT from 'geojson-vt';
import vtpbf from 'vt-pbf';
const iso = (t: number) => new Date(t + 8 * 3_600_000).toISOString().replace(/\.\d+Z/, '+08:00');
export const box = (lat: number, lon: number, d: number) => `${lat - d},${lon - d} ${lat - d},${lon + d} ${lat + d},${lon + d} ${lat + d},${lon - d} ${lat - d},${lon - d}`;
export interface C { id: string; sent: number; expires: number; type?: string; refs?: string; status?: string; area?: string; poly?: string; resp?: string; urgency?: string }
export const cap = (c: C) => `<?xml version="1.0"?><alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><identifier>${c.id}</identifier><sender>pagasa</sender><sent>${iso(c.sent)}</sent><status>${c.status ?? 'Actual'}</status><msgType>${c.type ?? 'Alert'}</msgType>${c.refs ? `<references>pagasa,${c.refs},${iso(c.sent)}</references>` : ''}<info><category>Met</category><event>General Flood Advisory</event><responseType>${c.resp ?? 'Monitor'}</responseType><urgency>${c.urgency ?? 'Expected'}</urgency><severity>Moderate</severity><certainty>Likely</certainty><expires>${iso(c.expires)}</expires><headline>TEST flood advisory ${c.id}</headline><description>Test description &amp; rivers.</description><instruction>Test instruction.</instruction><area><areaDesc>${c.area ?? 'Cebu'}</areaDesc>${c.poly ? `<polygon>${c.poly}</polygon>` : ''}<geocode><valueName>SAME</valueName><value>072200000</value></geocode></area></info></alert>`;
export const feed = (cs: C[]) => `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>PAGASA CAP FEED</title>${cs.map((c) => `<entry><id>urn:uuid:${c.id}</id><title>GFA #1 - Region ${c.id}</title><updated>${iso(c.sent)}</updated><author><name>PAGASA DOST</name></author><link type="application/cap+xml" href="https://src.panahon.gov.ph/cap-tool/output/gfa/${c.id}.cap"/></entry>`).join('')}</feed>`;
export const PAGES = {
  tcNone: '<html><script>var a="Typhoon \'X\'"</script><h2>Tropical Cyclone Bulletin</h2><div>No Active Tropical Cyclone within the Philippine Area of Responsibility</div></html>',
  tcOn: '<h2>Tropical Cyclone Bulletin</h2><div><h3>Tropical Cyclone Bulletin No. 4</h3><h3>Typhoon "TEST"</h3><p>Issued at 05:00 PM, 27 December 2026</p><p>Test text.</p></div><p>We always find ways to improve</p>',
  advNone: '<h2>Weather Advisory</h2><p>As of today, there is no Weather Advisory issued.</p>',
  region: '<h4>Rainfall Warning</h4><p>As of today, there is no Heavy Rainfall Warning Issued.</p><h4>Thunderstorm Warning 1</h4><h5>Thunderstorm Information #VISPRSD</h5><p>Issued at 10:00 PM 26 December 2026</p><p>Thunderstorm is LESS LIKELY to develop over Cebu, Bohol within 12 hours.</p><h4>Special Forecasts</h4><p>As of today, there is no Special Forecast Issued.</p>',
  rain: '<h4>Rainfall Warning</h4><h5>Heavy Rainfall Warning No. 3 #VISPRSD</h5><p>Issued at 2:00 PM 27 December 2026</p><p>ORANGE WARNING LEVEL: Cebu</p><h4>Special Forecasts</h4>',
  weather: '<h3>Daily Weather</h3><p>Issued at: 4:00 AM, 27 December 2026</p><h4>Synopsis</h4><p>Test Northeast Monsoon affecting Luzon.</p>',
};
/** A z14 tile whose left half is one level and right half another, for each named layer. */
export function hazardTile(z: number, x: number, y: number, layers: Record<string, [number, number]>) {
  const n = 2 ** z, lon = (v: number) => (v / n) * 360 - 180, lat = (v: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * v) / n))) * 180) / Math.PI;
  const half = (a: number, b: number, v: number, k: string) => ({ type: 'Feature' as const, properties: { [k]: v }, geometry: { type: 'Polygon' as const, coordinates: [[[lon(x + a), lat(y)], [lon(x + b), lat(y)], [lon(x + b), lat(y + 1)], [lon(x + a), lat(y + 1)], [lon(x + a), lat(y)]]] } });
  const t = Object.fromEntries(Object.entries(layers).map(([id, [l, r]]) => { const k = id.startsWith('flood') ? 'Var' : 'HAZ'; const f = [l && half(0, 0.5, l, k), r && half(0.5, 1, r, k)].filter(Boolean); return [id, new GeoJSONVT({ type: 'FeatureCollection', features: f } as never, { maxZoom: 14, indexMaxZoom: 14, buffer: 0 }).getTile(z, x, y)]; }).filter((e) => e[1]));
  return new Uint8Array(vtpbf.fromGeojsonVt(t as never, { version: 2 }));
}
export const RSS = (t: number) => `<?xml version="1.0"?><rss version="2.0"><channel><title>T</title>${([['Flood hits Cebu City &amp; nearby towns', 'https://news.test/a', 1, '<p>Rain fell.</p>'], ['Typhoon enters PAR', 'https://news.test/b', 2, 'x'], ['Senate passes budget', 'https://news.test/c', 1, 'x'], ['Flood control scam probe widens', 'https://news.test/d', 1, 'x'], ['Flood hits Cebu City &amp; nearby towns', 'https://other.test/a', 3, 'x'], ['Old typhoon story', 'https://news.test/o', 400, 'x'], ['Rain link', 'javascript:alert(1)', 1, 'x']] as const).map(([a, u, h, d]) => `<item><title>${a}</title><link>${u}</link><pubDate>${new Date(t - h * 3_600_000).toUTCString()}</pubDate><description><![CDATA[${d}]]></description></item>`).join('')}</channel></rss>`;
/** Shaped like MET Norway Locationforecast: 60 hourly steps, then 6-hourly. */
export function metNo(t0: number) {
  const steps = [...Array.from({ length: 60 }, (_, i) => [i, 1]), ...Array.from({ length: 24 }, (_, i) => [60 + i * 6, 6])] as [number, number][];
  return { properties: { meta: { updated_at: new Date(t0 - 3_600_000).toISOString() }, timeseries: steps.map(([h, n]) => ({ time: new Date(t0 + h * 3_600_000).toISOString(), data: {
    instant: { details: { air_temperature: 26 + (h % 6), relative_humidity: 80, wind_speed: 5, wind_from_direction: 45, air_pressure_at_sea_level: 1010, cloud_area_fraction: 60, dew_point_temperature: 23, ultraviolet_index_clear_sky: 3 } },
    ...(n === 1 ? { next_1_hours: { summary: { symbol_code: h === 5 ? 'heavyrainshowers_day' : 'partlycloudy_day' }, details: { precipitation_amount: h === 5 ? 4 : 0 } } } : {}), next_6_hours: { summary: { symbol_code: 'lightrain' }, details: { precipitation_amount: 1.5, air_temperature_max: 33, air_temperature_min: 24 } } } })) } };
}
