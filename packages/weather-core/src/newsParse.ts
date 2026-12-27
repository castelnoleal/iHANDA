/** Server-side readers for public RSS feeds and the GDELT news index. */
import { XMLParser } from 'fast-xml-parser';
import { isHazardNews, type NewsItem } from './news';
const xml = new XMLParser({ ignoreAttributes: true, parseTagValue: false, trimValues: true, htmlEntities: true });
const text = (v: unknown): string => (typeof v === 'string' ? v : v && typeof v === 'object' ? text((v as Record<string, unknown>)['#text']) : '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
/** Some feeds escape twice, so character codes survive the first pass. */
const decode = (s: string) => s.replace(/&#(x?)([0-9a-f]{1,6});/gi, (m, x, n) => { const c = parseInt(n, x ? 16 : 10); return c > 31 && c < 0x110000 ? String.fromCodePoint(c) : m; }).replace(/&(amp|quot|apos|hellip|[lr]squo|[lr]dquo|[nm]dash);/g, (_, k: string) => ({ amp: '&', quot: '"', apos: '’', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—' })[k]!).replace(/\\"/g, '"');
/** Cuts at a sentence or word, never mid-word. */
const trim = (s: string, n: number) => { if (s.length <= n) return s; const c = s.slice(0, n), e = Math.max(c.lastIndexOf('. '), c.lastIndexOf('? ')); return e > n * 0.5 ? c.slice(0, e + 1) : `${c.replace(/\s+\S*$/, '')}…`; };
const host = (u: string) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.hostname.replace(/^www\./, '') : null; } catch { return null; } };
export function parseRss(body: string): NewsItem[] {
  const j = xml.parse(body) as { rss?: { channel?: { item?: unknown } } };
  if (!j.rss?.channel) throw new Error('Not an RSS feed');
  const items = j.rss.channel.item; const list = (Array.isArray(items) ? items : items ? [items] : []) as Record<string, unknown>[];
  return list.flatMap((i) => {
    const title = decode(text(i.title)), url = text(i.link), seen = Date.parse(text(i.pubDate)), about = trim(decode(text(i.description)), 420), domain = host(url);
    return title && domain && Number.isFinite(seen) && isHazardNews(title, about) ? [{ title, url, domain, seen, about }] : [];
  });
}
export function parseGdelt(body: string): NewsItem[] {
  const j = JSON.parse(body) as { articles?: Record<string, unknown>[] }; // rate limits arrive as plain text and throw here
  return (j.articles ?? []).flatMap((a) => {
    const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/.exec(String(a.seendate ?? '')), title = text(a.title), url = String(a.url ?? ''), domain = host(url);
    return m && title && domain && isHazardNews(title) ? [{ title, url, domain, seen: Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!, +m[6]!), about: '' }] : [];
  });
}
