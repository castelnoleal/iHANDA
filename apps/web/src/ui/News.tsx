import { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { fmt, newsTopic, type NewsItem } from '@wx/core';
import { useEmbed, useNews } from '../lib/ph';
import { useApp } from '../lib/app';
import { TopicArt } from './TopicArt';
const OUTLET: Record<string, string> = { 'gmanetwork.com': 'GMA News', 'philstar.com': 'Philstar', 'rappler.com': 'Rappler', 'inquirer.net': 'Inquirer', 'mindanews.com': 'MindaNews', 'pia.gov.ph': 'PIA' };
export const outlet = (d: string) => Object.entries(OUTLET).find(([k]) => d === k || d.endsWith(`.${k}`))?.[1] ?? d;
const to = (n: NewsItem) => `#/read/${encodeURIComponent(n.url)}`;
const Cards = ({ list, now }: { list: NewsItem[]; now: number }) => <ul className="cards">{list.map((n) => <li key={n.url}><a href={to(n)}><TopicArt t={newsTopic(n)} /><span><b>{n.title}</b><small>{outlet(n.domain)}, {fmt.ago(n.seen, now)}</small></span></a></li>)}</ul>;
export function NewsPanel() {
  const { place, now } = useApp(); const n = useNews(); const top = [...n.local, ...n.national].slice(0, 2);
  return <section aria-labelledby="nw"><div className="head"><h2 id="nw">News</h2><a href="#/news">All news</a></div>
    {top.length > 0 ? <>{!n.local.length && <p className="mute">Nothing recent names {place.name}, so these are from around the Philippines.</p>}<Cards list={top} now={now} /></> : n.loading ? <p role="status">Looking for news…</p> : <p>{n.error ? 'News couldn’t be loaded.' : 'No recent news found.'}</p>}</section>;
}
export function NewsPage() {
  const { place, now } = useApp(); const n = useNews();
  return <>
    {n.error && !n.data ? <div className="note bad" role="alert"><b>News couldn’t be loaded</b><p>{n.error}</p></div> : !n.data ? <p role="status">Looking for news…</p> : <>
      <section className="first"><h2>{place.name}</h2>{n.local.length ? <Cards list={n.local} now={now} /> : <p>No recent weather or disaster headline names this place.</p>}</section>
      <section><h2>Around the Philippines</h2>{n.national.length ? <Cards list={n.national.slice(0, 40)} now={now} /> : <p>Nothing found in the past week.</p>}</section></>}
    <button className="btn" onClick={n.reload} disabled={n.loading}>{n.loading ? 'Checking…' : 'Check for new stories'}</button>
    <p className="source">Stories are picked automatically. They are not official warnings and may be wrong or old. The moving pictures show the topic, not the event.{n.data && ` Sources that answered: ${[...new Set(n.data.working.map((d) => outlet(d.replace(/^data\./, ''))))].join(', ')}. Checked ${fmt.ago(n.data.fetchedAt, now)}.`}</p></>;
}
/** A story inside the app: the publisher's own summary, then their real page when they allow it to be shown here. */
export function Reader({ url }: { url: string }) {
  const { now, online } = useApp(); const n = useNews(); const item = n.data?.items.find((x) => x.url === url);
  const embed = useEmbed(item ? url : null); const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [url]);
  const Back = <a className="icon" href="#/news" aria-label="Back to news"><ArrowLeft size={22} aria-hidden /></a>;
  if (!item) return <div className="page"><header className="top">{Back}<h1>Story</h1></header><p role="status">{n.loading ? 'Opening the story…' : 'This story is no longer in the list. Go back to see the latest ones.'}</p></div>;
  const who = outlet(item.domain);
  if (open) return <div className="framed"><header><button className="icon" onClick={() => setOpen(false)} aria-label="Close the full article"><ArrowLeft size={22} aria-hidden /></button><b>{who}</b><a href={url} target="_blank" rel="noopener noreferrer">Browser<ExternalLink size={16} aria-hidden /></a></header><iframe src={url} title={`${item.title}, ${who}`} sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms" referrerPolicy="strict-origin-when-cross-origin" /></div>;
  const others = n.data!.items.filter((x) => x.url !== url && newsTopic(x) === newsTopic(item)).slice(0, 3);
  return <article className="page read"><div className="art">{Back}<TopicArt t={newsTopic(item)} /></div>
    <h1>{item.title}</h1><p className="mute">{who}, {fmt.date(item.seen)}, {fmt.clock(item.seen)} ({fmt.ago(item.seen, now)})</p>
    {item.about ? <p className="lead">{item.about}</p> : <p>{who} did not include a summary.</p>}
    {embed === 'yes' ? <button className="btn primary block" onClick={() => setOpen(true)} disabled={!online}>Read the full article here</button> : <a className="btn primary block" href={url} target="_blank" rel="noopener noreferrer">Read the full article on {who}<ExternalLink size={18} aria-hidden /></a>}
    {embed === 'no' && <p className="mute">{who} doesn’t let other apps show its pages, so the full article opens separately.</p>}
    {others.length > 0 && <section><h2>More on this topic</h2><Cards list={others} now={now} /></section>}
    <p className="source">Summary written by {who}. The moving picture shows the topic, not the event.</p></article>;
}
