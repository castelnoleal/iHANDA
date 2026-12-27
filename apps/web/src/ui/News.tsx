import { ExternalLink } from 'lucide-react';
import { fmt, type NewsItem } from '@wx/core';
import { useNews } from '../lib/ph';
import { useApp } from '../lib/app';
const Items = ({ list, now }: { list: NewsItem[]; now: number }) => <ul className="list news">{list.map((n) => <li key={n.url}><a href={n.url} target="_blank" rel="noopener noreferrer"><span><b>{n.title}</b><small>{n.domain}, {fmt.ago(n.seen, now)}</small></span><ExternalLink size={16} aria-hidden /></a></li>)}</ul>;
export function NewsPanel() {
  const { place, now } = useApp(); const n = useNews(); const top = [...n.local, ...n.national].slice(0, 3);
  return <section aria-labelledby="nw"><h2 id="nw">Weather and disaster news</h2>
    {top.length > 0 ? <>{!n.local.length && <p>Nothing recent naming {place.name}. From around the Philippines:</p>}<Items list={top} now={now} /><a href="#/news">More news</a></> : n.loading ? <p role="status">Looking for news…</p> : <p>{n.error ? 'News couldn’t be loaded.' : 'No recent news found.'}</p>}</section>;
}
export function NewsPage() {
  const { place, now } = useApp(); const n = useNews();
  return <><p className="note">Headlines from news sites, picked automatically. They are not official warnings and may be wrong or old.</p>
    {n.error && !n.data ? <div className="note bad" role="alert"><b>News couldn’t be loaded</b><p>{n.error}</p></div> : !n.data ? <p role="status">Looking for news…</p> : <>
      <section><h2>News for {place.name}</h2>{n.local.length ? <Items list={n.local} now={now} /> : <p>No recent weather or disaster headline names this place.</p>}</section>
      <section><h2>Around the Philippines</h2>{n.national.length ? <Items list={n.national.slice(0, 40)} now={now} /> : <p>Nothing found in the past week.</p>}</section></>}
    <button className="btn" onClick={n.reload} disabled={n.loading}>{n.loading ? 'Checking…' : 'Check for new stories'}</button>
    {n.data && <p className="source">Sources that answered: {[...new Set(n.data.working)].join(', ')}. Checked {fmt.ago(n.data.fetchedAt, now)}.</p>}</>;
}
