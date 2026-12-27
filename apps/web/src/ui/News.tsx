import { ExternalLink } from 'lucide-react';
import { fmt, type NewsItem } from '@wx/core';
import { useNews } from '../lib/ph';
import { useApp } from '../lib/app';
const Items = ({ list, now }: { list: NewsItem[]; now: number }) => <ul className="list news">{list.map((n) => <li key={n.url}><a href={n.url} target="_blank" rel="noopener noreferrer"><span><b>{n.title}</b><small>{n.domain}, {fmt.ago(n.seen, now)}</small></span><ExternalLink size={16} aria-hidden /></a></li>)}</ul>;
export function NewsPanel() {
  const { place, now } = useApp(); const n = useNews(); const top = n.all.slice(0, 3);
  return <section aria-labelledby="nw"><h2 id="nw">Weather and disaster news</h2>
    {top.length > 0 ? <>{!n.local?.length && <p>Nothing recent naming {place.name}. From around the Philippines:</p>}<Items list={top} now={now} /><a href="#/news">More news</a></> : n.loading || n.more ? <p role="status">Looking for news…</p> : <p>{n.error ?? 'No recent news found.'}</p>}</section>;
}
export function NewsPage() {
  const { place, now } = useApp(); const n = useNews(); const local = n.all.filter((x) => x.local), nat = n.all.filter((x) => !x.local);
  return <><p className="note">Headlines from news sites, found automatically. They are not official warnings and may be wrong or old.</p>
    <section><h2>News for {place.name}</h2>{local.length ? <Items list={local} now={now} /> : <p role="status">{n.loading ? 'Looking for news…' : n.error ? `Couldn’t get local news. ${n.error}` : 'No weather or disaster news in the past week.'}</p>}</section>
    <section><h2>Around the Philippines</h2>{nat.length ? <Items list={nat} now={now} /> : <p role="status">{n.more ? 'Looking for news…' : 'Nothing found.'}</p>}</section>
    <button className="btn" onClick={n.reload} disabled={n.loading}>Check for new stories</button>
    <p className="source">Headlines found by the <a href="https://www.gdeltproject.org/" target="_blank" rel="noreferrer">GDELT Project</a>{n.checked ? `. Checked ${fmt.ago(n.checked, now)}` : ''}.</p></>;
}
