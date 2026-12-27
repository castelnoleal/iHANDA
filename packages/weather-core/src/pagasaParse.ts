/** Server-side readers for PAGASA's public alert feed (Atom + CAP 1.2) and bulletin pages. */
import { XMLParser } from 'fast-xml-parser';
import type { Bulletin, OfficialAlert } from './pagasa';

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', removeNSPrefix: true, parseTagValue: false, trimValues: true });
type N = Record<string, unknown>;
const list = (v: unknown): N[] => (v === undefined || v === null || v === '' ? [] : Array.isArray(v) ? v : [v]) as N[];
const str = (v: unknown): string => (typeof v === 'string' ? v : v && typeof v === 'object' ? str((v as N)['#text']) : '').trim();
const when = (v: unknown) => { const t = Date.parse(str(v)); return Number.isFinite(t) ? t : null; };

export interface FeedEntry { id: string; title: string; updated: number; link: string }
export function parseFeed(text: string): FeedEntry[] {
  const feed = (xml.parse(text) as N).feed as N | undefined;
  if (!feed) throw new Error('Not an Atom feed');
  return list(feed.entry).flatMap((e) => {
    const link = list(e.link).map((l) => str(l['@href'])).find((h) => h.endsWith('.cap')) ?? '';
    const updated = when(e.updated);
    return link && updated !== null ? [{ id: str(e.id), title: str(e.title), updated, link }] : [];
  }).sort((a, b) => b.updated - a.updated);
}

export function parseCap(text: string, entry: FeedEntry): OfficialAlert & { status: string; references: string[] } {
  const a = (xml.parse(text) as N).alert as N | undefined;
  if (!a) throw new Error('Not a CAP alert');
  const infos = list(a.info);
  const i = infos.find((x) => /^en/i.test(str(x.language))) ?? infos[0] ?? {};
  const sent = when(a.sent);
  if (sent === null) throw new Error('CAP alert has no sent time');
  return {
    id: str(a.identifier) || entry.id, title: entry.title, event: str(i.event), headline: str(i.headline), description: str(i.description), instruction: str(i.instruction),
    severity: str(i.severity), urgency: str(i.urgency), certainty: str(i.certainty), msgType: str(a.msgType), status: str(a.status),
    allClear: list(i.responseType).some((r) => str(r) === 'AllClear') || /^past$/i.test(str(i.urgency)),
    sent, expires: when(i.expires), link: entry.link,
    // References are "sender,identifier,sent" groups separated by spaces.
    references: str(a.references).split(/\s+/).map((r) => r.split(',')[1] ?? '').filter(Boolean),
    areas: list(i.area).map((x) => ({
      name: str(x.areaDesc),
      polygons: list(x.polygon).map((p) => str(p).split(/\s+/).map((c) => c.split(',').map(Number) as [number, number]).filter((c) => c.length === 2 && c.every(Number.isFinite))).filter((r) => r.length >= 4),
    })),
  };
}

/** Drops tests, cancellations and anything a later message replaced. */
export function currentAlerts(all: ReturnType<typeof parseCap>[]): OfficialAlert[] {
  const real = all.filter((a) => a.status === 'Actual');
  const gone = new Set(real.filter((a) => a.msgType === 'Update' || a.msgType === 'Cancel').flatMap((a) => a.references));
  return real.filter((a) => a.msgType !== 'Cancel' && !gone.has(a.id)).map(({ status: _s, references: _r, ...a }) => a);
}

export function pageText(html: string): string {
  return html.replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|li|tr|h\d|td|th|section|ul|ol|table)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(+n))
    .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}
const ISSUED = /Issued at:?\s*([^\n]{6,60})/i;
const END = /\n(?:Special Forecasts?|Impact Based Forecasts?|GMMA Forecasts?|Thunderstorm (?:Advisory|Information|Watch|Warning) (?:No|Nr|#)|Active Warnings|No Active Warnings|We always find ways|Follow Us|Republic of the Philippines|Thunderstorm Warning \d|As of today, there is no)/i;
function excerpt(t: string, from: number, max = 3000) {
  let s = t.slice(from, from + 6000);
  const e = END.exec(s.slice(1)); if (e) s = s.slice(0, e.index + 1);
  return s.length > max ? `${s.slice(0, max).replace(/\s+\S*$/, '')} …` : s.trim();
}
/** Page layout can change without notice, so anything not clearly recognised is reported as unknown, never as "none". */
function read(id: Bulletin['id'], t: string, url: string, none: RegExp | null, start: RegExp): Bulletin {
  const m = start.exec(t);
  if (none?.test(t)) return { id, state: 'none', issued: null, text: '', url };
  if (!m) return { id, state: 'unknown', issued: null, text: '', url };
  const text = excerpt(t, m.index);
  return { id, state: 'issued', issued: ISSUED.exec(text)?.[1]?.trim() ?? null, text, url };
}
export const readCyclone = (html: string, url: string) => read('cyclone', pageText(html), url, /No Active Tropical Cyclone within the Philippine Area of Responsibility/i, /Tropical Cyclone Bulletin (?:No|Nr|#)[^\n]*|(?:Super Typhoon|Severe Tropical Storm|Tropical Storm|Tropical Depression|Typhoon) ["“'][^\n]+/i);
export const readAdvisory = (html: string, url: string) => read('advisory', pageText(html), url, /there is no Weather Advisory issued/i, /Weather Advisory (?:No|Nr|#)[^\n]*/i);
export const readRainfall = (html: string, url: string) => read('rainfall', pageText(html), url, /there is no Heavy Rainfall Warning issued/i, /(?:Heavy )?Rainfall (?:Warning|Advisory) ?(?:No\b|Nr\b|#)[^\n]*/i);
export const readThunderstorm = (html: string, url: string) => read('thunderstorm', pageText(html), url, /there is no Thunderstorm (?:Advisory|Warning|Information) issued/i, /Thunderstorm (?:Advisory|Information|Watch|Warning) (?:No|Nr|#)[^\n]*/i);
export function readSynopsis(html: string, url: string): Bulletin {
  const t = pageText(html), m = /\nSynopsis:?\s*\n?([^\n]{10,600})/i.exec(`\n${t}`);
  return m ? { id: 'synopsis', state: 'issued', issued: ISSUED.exec(t)?.[1]?.trim() ?? null, text: m[1]!.trim(), url } : { id: 'synopsis', state: 'unknown', issued: null, text: '', url };
}
