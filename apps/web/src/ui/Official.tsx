import { OFFICES, fmt, type Bulletin, type OfficialAlert } from '@wx/core';
import { useAlerts, useBulletins } from '../lib/ph';
import { useApp } from '../lib/app';

const stamp = (t: number, now: number) => `${fmt.sameDay(t, now) ? '' : `${fmt.date(t)}, `}${fmt.clock(t)}`;
export function AlertCard({ a, open }: { a: OfficialAlert; open?: boolean }) {
  const { now } = useApp();
  return (
    <details className="alert" data-sev={a.severity.toLowerCase()} open={open}>
      <summary><b>{a.headline || a.title}</b><span>{a.event}{a.severity && `, severity: ${a.severity}`}</span></summary>
      <dl><div><dt>Issued</dt><dd>{stamp(a.sent, now)}</dd></div>{a.expires && <div><dt>Until</dt><dd>{stamp(a.expires, now)}</dd></div>}</dl>
      {a.areas.length > 0 && <p><b>Areas</b> {a.areas.map((x) => x.name).join(', ')}</p>}
      {a.description && <p className="pre">{a.description}</p>}
      {a.instruction && <p className="pre"><b>What to do</b> {a.instruction}</p>}
      <p>Source: DOST-PAGASA. <a href={a.link} target="_blank" rel="noreferrer">Original alert</a></p>
    </details>
  );
}
const NAMES: Record<Bulletin['id'], [string, string]> = { cyclone: ['Tropical cyclone', 'No active tropical cyclone inside the PAR'], advisory: ['Weather advisory', 'None issued'], rainfall: ['Rainfall warning or advisory', 'None issued'], thunderstorm: ['Thunderstorm', 'None issued'], synopsis: ['Weather today', ''] };
function BulletinRow({ b }: { b: Bulletin }) {
  const [name, none] = NAMES[b.id];
  return (
    <li className={b.state}>
      <h3>{name}</h3>
      {b.state === 'none' ? <p>{none}</p> : b.state === 'unknown' ? <p>Couldn’t read this one. <a href={b.url} target="_blank" rel="noreferrer">Check it on PAGASA</a></p> :
        <>{b.issued && <p className="mute">Issued {b.issued}</p>}{b.text.length > 220 ? <details><summary>{b.text.slice(0, 200).replace(/\s+\S*$/, '')} …<span className="more"> Read more</span></summary><p className="pre">{b.text}</p></details> : <p className="pre">{b.text}</p>}<a href={b.url} target="_blank" rel="noreferrer">Full bulletin on PAGASA</a></>}
    </li>
  );
}
export function Official() {
  const { place, now, online } = useApp();
  const a = useAlerts(), b = useBulletins();
  const broken = a.error && !a.data;
  return (
    <>
      <section className="official" aria-labelledby="off"><h2 id="off">PAGASA alerts for {place.name}</h2>
        {broken && <div className="note bad" role="alert"><b>PAGASA alerts can’t be checked right now</b><p>{online ? 'There may be active warnings that are not shown here. Check PAGASA directly below.' : 'You’re offline. There may be active warnings that are not shown here.'}</p><button className="btn" onClick={a.reload}>Try again</button></div>}
        {!a.data && a.loading && <p role="status">Checking PAGASA…</p>}
        {a.here.map((x) => <AlertCard key={x.id} a={x} open />)}
        {a.data && a.here.length === 0 && !a.old && <p>No active alert in PAGASA’s alert feed covers this place.</p>}
        {a.data && a.old && <div className="note bad"><b>Last checked {fmt.ago(a.data.fetchedAt, now)}</b><p>Newer warnings may exist. {a.here.length === 0 ? 'None covered this place at that time.' : ''}</p><button className="btn" onClick={a.reload}>Check now</button></div>}
        {a.data && a.data.unreadable > 0 && <p className="badtext">{a.data.unreadable} recent {a.data.unreadable === 1 ? 'alert' : 'alerts'} could not be read. Check PAGASA below.</p>}
        {a.data && !a.old && <p className="mute">Checked {fmt.ago(a.data.fetchedAt, now)}. Updates by itself. This feed has mainly carried flood advisories.</p>}
        {a.elsewhere.length > 0 && <details className="others"><summary>{a.elsewhere.length} active elsewhere in the Philippines</summary>{a.elsewhere.map((x) => <AlertCard key={x.id} a={x} />)}</details>}
      </section>
      <section aria-labelledby="bul"><h2 id="bul">PAGASA bulletins{b.data ? `, ${OFFICES[b.data.office]}` : ''}</h2>
        {!b.data && b.loading && <p role="status">Checking PAGASA…</p>}
        {!b.data && b.error && <p>Bulletins can’t be read right now. Use the links below.</p>}
        {b.data && <><ul className="bul">{b.data.items.map((x) => <BulletinRow key={x.id} b={x} />)}</ul><p className="mute">Read from PAGASA’s website {fmt.ago(b.data.fetchedAt, now)}{now - b.data.fetchedAt > 60 * 60_000 ? '. This is old, so check PAGASA.' : '.'}</p></>}
      </section>
    </>
  );
}
/** Shown at the top of Home only when something official applies. */
export function OfficialBanner() {
  const a = useAlerts(), b = useBulletins(); const { now } = useApp();
  const tc = b.data?.items.find((x) => x.id === 'cyclone' && x.state === 'issued'), rain = b.data?.items.find((x) => x.id === 'rainfall' && x.state === 'issued' && /^heavy rainfall warning/i.test(x.text));
  const fresh = b.data && now - b.data.fetchedAt < 6 * 3_600_000;
  const rows = [...a.here.map((x) => [x.id, x.headline || x.title, x.expires ? `Until ${stamp(x.expires, now)}` : `Issued ${stamp(x.sent, now)}`]), ...(tc && fresh ? [['tc', 'Active tropical cyclone', tc.issued ? `Issued ${tc.issued}` : 'See the bulletin']] : []), ...(rain && fresh ? [['rain', `Heavy rainfall warning, ${OFFICES[b.data!.office]}`, rain.issued ? `Issued ${rain.issued}` : 'See the bulletin']] : [])];
  if (!rows.length) return null;
  return <div className="banner" role="region" aria-label="PAGASA alerts">{rows.map(([k, t, d]) => <a key={k} href="#/alerts"><b>{t}</b><span>PAGASA. {d}</span></a>)}{a.old && <p>Last checked {fmt.ago(a.data!.fetchedAt, now)}. There may be newer warnings.</p>}</div>;
}
