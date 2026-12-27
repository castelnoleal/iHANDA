import { ProviderError } from './resilience';
import { fold } from './places';
/** `about` is the publisher's own short feed summary. */
export interface NewsItem { title: string; url: string; domain: string; seen: number; about: string }
export interface NewsFeed { fetchedAt: number; items: NewsItem[]; working: string[]; failed: string[] }

const TOPIC = /\b(floods?|flooding|flooded|flash ?floods?|baha|binaha|typhoons?|bagyo|storms?|landslides?|rains?|rainfall|rainy|ulan|habagat|amihan|monsoon|shear line|low[- ]pressure|lpa|pagasa|weather|panahon|signal no|storm surge|heat index|el ni[nñ]o|la ni[nñ]a|drought|earthquakes?|quakes?|lindol|aftershocks?|tsunami|volcano|volcanic|phivolcs|evacuat\w*|evacuees|ndrrmc|state of calamity|calamity|disasters?)\b/i;
const NOT = /\b(political storm|by storm|brainstorm\w*|perfect storm|golden state|landslide (win|victory)|flood control (scam|mess|scandal|corruption|probe))\b/i;
export const isHazardNews = (title: string, about = '') => (TOPIC.test(title) || TOPIC.test(about.slice(0, 160))) && !NOT.test(title);

const bare = (s: string) => fold(s).replace(/^(near|city of) /, '').replace(/ city$/, '');
const has = (hay: string, w: string) => w.length > 2 && ` ${hay} `.includes(` ${w} `);
/** Many towns share a name, so a town counts only with its province, unless it is a city or is the province's own name. */
export function mentions(n: NewsItem, place: { name: string; area: string }): boolean {
  const hay = fold(`${n.title} ${n.about}`), town = bare(place.name), area = bare(place.area);
  if (area === 'metro manila') return has(hay, 'metro manila') || has(hay, 'ncr') || (town !== 'manila' ? has(hay, `${town} city`) || (has(hay, town) && has(hay, 'manila')) : has(hay, 'manila') && !/manila (times|bulletin|standard)/.test(hay));
  return has(hay, area) || (/city/i.test(place.name) && has(hay, `${town} city`));
}
export function splitNews(f: NewsFeed, place: { name: string; area: string }) {
  const local = f.items.filter((n) => mentions(n, place));
  return { local, national: f.items.filter((n) => !local.includes(n)) };
}
export function tidyNews(items: NewsItem[], now: number): NewsItem[] {
  const seen = new Set<string>();
  return items.filter((n) => now - n.seen < 7 * 86_400_000 && n.seen < now + 3_600_000).sort((a, b) => b.seen - a.seen).filter((n) => { const k = fold(n.title); if (!k || seen.has(k)) return false; seen.add(k); return true; });
}
export function checkNews(j: unknown): NewsFeed {
  const f = j as NewsFeed;
  if (!f || typeof f.fetchedAt !== 'number' || !Array.isArray(f.items)) throw new ProviderError('bad-data', 'The news relay gave an unexpected reply.');
  return f;
}

export type NewsTopic = 'volcano' | 'quake' | 'landslide' | 'typhoon' | 'flood' | 'heat' | 'relief' | 'rain' | 'news';
const TOPICS: [NewsTopic, RegExp][] = [['volcano', /volcan|kanlaon|mayon|taal|bulusan|\bash ?fall/i], ['quake', /quake|lindol|aftershock|tsunami|magnitude|phivolcs/i], ['landslide', /landslide|mudslide/i], ['typhoon', /typhoon|bagyo|storm|cyclone|signal no|low[- ]pressure|\blpa\b/i], ['flood', /flood|baha/i], ['heat', /heat|drought|el ni/i], ['relief', /evacu|relief|displaced|calamity|ndrrmc|donat/i], ['rain', /rain|ulan|habagat|amihan|monsoon|shear line|weather|pagasa|panahon/i]];
/** What a story is mostly about, to choose its picture. The headline counts before the summary. */
export const newsTopic = (n: Pick<NewsItem, 'title' | 'about'>): NewsTopic => (TOPICS.find(([, r]) => r.test(n.title)) ?? TOPICS.find(([, r]) => r.test(n.about)))?.[0] ?? 'news';
