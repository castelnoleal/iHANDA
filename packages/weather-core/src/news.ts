import { ProviderError, type ResilientClient } from './resilience';
export interface NewsItem { title: string; url: string; domain: string; seen: number; local: boolean }
const TERMS = '(flood OR baha OR typhoon OR bagyo OR landslide OR storm OR rain OR PAGASA OR evacuation OR earthquake OR NDRRMC)';
const clean = (s: string) => s.replace(/["()]/g, ' ').replace(/^(near|city of) /i, '').replace(/ city$/i, '').trim();

/** Local query names both town and province, since many Philippine towns share a name. */
export function newsQuery(place: { name: string; area: string } | null): string {
  if (!place) return `${TERMS} sourcecountry:philippines`;
  const n = clean(place.name), a = clean(place.area);
  const where = a === 'Metro Manila' ? (n === 'Manila' ? '"Metro Manila"' : `"${n}" Manila`) : n.toLowerCase() === a.toLowerCase() || n.length < 3 || /^-?\d/.test(n) ? `"${a}"` : `"${n}" "${a}"`;
  return `${where} ${TERMS} sourcecountry:philippines`;
}
export function parseNews(text: string, local: boolean): NewsItem[] {
  let j: { articles?: Record<string, unknown>[] };
  // GDELT reports rate limits and bad queries as plain text with a success code.
  try { j = JSON.parse(text); } catch { throw new ProviderError(/limit/i.test(text) ? 'rate-limited' : 'bad-data', /limit/i.test(text) ? 'The news index asked us to slow down.' : 'The news index could not answer.'); }
  const seen = new Set<string>();
  return (j.articles ?? []).flatMap((a) => {
    const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/.exec(String(a.seendate ?? '')); const url = String(a.url ?? ''), title = String(a.title ?? '').replace(/\s+/g, ' ').trim();
    const k = title.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!m || !/^https?:\/\//.test(url) || !title || seen.has(k)) return [];
    seen.add(k);
    return [{ title, url, domain: String(a.domain ?? new URL(url).hostname), seen: Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!, +m[6]!), local }];
  }).sort((x, y) => y.seen - x.seen);
}
export const fetchNews = (c: ResilientClient, base: string, place: { name: string; area: string } | null) =>
  c.request(`${base}?query=${encodeURIComponent(newsQuery(place))}&mode=artlist&format=json&maxrecords=30&timespan=${place ? '1week' : '2d'}&sort=datedesc`, async (r) => parseNews(await r.text(), !!place));
export function mergeNews(a: NewsItem[], b: NewsItem[]) { const u = new Set(a.map((x) => x.url)); return [...a, ...b.filter((x) => !u.has(x.url))]; }
