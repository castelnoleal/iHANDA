import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { useApp } from '../lib/app';
import { useEmbed } from '../lib/ph';
import { SatLoop } from '../ui/SatLoop';
import { MapTabs } from './MapTabs';
const URL = 'https://www.panahon.gov.ph/';
/** PAGASA's own live map, shown as they publish it. */
export function Pagasa() {
  const { online } = useApp(); const embed = useEmbed(URL); const [up, setUp] = useState(false);
  const show = online && embed !== 'no' && embed !== null;
  return <div className="map live"><h1 className="sr">PAGASA live map</h1><MapTabs on="pagasa" />
    {show ? <>{!up && <p className="wait" role="status">Loading PAGASA’s live map…</p>}<iframe src={URL} title="PANaHON, PAGASA’s live weather map" onLoad={() => setUp(true)} sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms" allow="fullscreen" /></>
      : embed === null && online ? <p className="wait" role="status">Connecting to PAGASA…</p>
      : <div className="fallback"><p>{online ? 'PAGASA’s live map can’t be shown inside the app right now. Here are the latest satellite pictures instead.' : 'PAGASA’s live map needs an internet connection.'}</p>{online && <SatLoop span={14} />}</div>}
    <p className="livebar"><span>PANaHON by DOST-PAGASA: radar, satellite, stations, lightning</span><a href={URL} target="_blank" rel="noopener noreferrer">Browser<ExternalLink size={16} aria-hidden /></a></p></div>;
}
