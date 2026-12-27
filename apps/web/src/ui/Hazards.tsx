import { DEPTH_TEXT, LEVEL_TEXT, NOAH_LAYERS, type HazardLevel, type HazardReport, type NoahLayer } from '@wx/core';
import { useHazards } from '../lib/ph';
import { useApp } from '../lib/app';
const Level = ({ v }: { v: HazardLevel }) => <span className={`lvl h${v}`}>{LEVEL_TEXT[v]}</span>;
const max = (r: HazardReport, ids: NoahLayer[], k: 'pin' | 'near') => Math.max(...ids.map((i) => r[i][k])) as HazardLevel;
const GROUPS: [string, string, NoahLayer[]][] = [['Flood', '100-year rain', ['flood_100yr']], ['Landslide', 'Slopes and debris flow', ['landslide', 'debris_flow']], ['Storm surge', 'Strongest scenario', ['storm_surge_ssa4']]];
export const HAZARD_NOTE = 'These maps show what could happen in a severe event. They are not live conditions.';
function Status({ children }: { children: (r: HazardReport) => React.ReactNode }) {
  const h = useHazards();
  return h.data ? <>{children(h.data)}</> : h.error ? <div className="note bad"><b>Hazard maps didn’t load</b><p>{h.error}</p><button className="btn" onClick={h.reload}>Try again</button></div> : <p role="status">Checking Project NOAH maps…</p>;
}
export function HazardPanel() {
  const { place } = useApp();
  return <section aria-labelledby="hz"><h2 id="hz">Hazards at this spot</h2>
    <Status>{(r) => <><table className="haz"><thead><tr><th scope="col">Hazard</th><th scope="col">At the pin</th><th scope="col">Within 1 km</th></tr></thead><tbody>{GROUPS.map(([n, d, ids]) => <tr key={n}><th scope="row">{n}<small>{d}</small></th><td><Level v={max(r, ids, 'pin')} /></td><td><Level v={max(r, ids, 'near')} /></td></tr>)}</tbody></table>
      <p>Project NOAH. {HAZARD_NOTE} {place.gps ? '' : `The pin is the centre of ${place.name}, not your address.`} <a href="#/hazards">All hazard levels</a></p></>}</Status></section>;
}
export function HazardDetail() {
  const { place } = useApp();
  const tawi = /tawi/i.test(place.area);
  return <>
    <p className="note">{HAZARD_NOTE} {place.gps && (place.accuracy ?? 0) > 200 ? `Your location is only accurate to about ${Math.round(place.accuracy!)} m, so the pin may be off. ` : ''}For the most useful answer, <a href="#/map">put the pin on your own street on the map</a>.</p>
    <Status>{(r) => <><table className="haz"><thead><tr><th scope="col">Hazard</th><th scope="col">At the pin</th><th scope="col">Within 1 km</th></tr></thead><tbody>{(Object.keys(NOAH_LAYERS) as NoahLayer[]).map((id) => <tr key={id}><th scope="row">{NOAH_LAYERS[id].name}{id.startsWith('flood') && r[id].pin > 0 && <small>{DEPTH_TEXT[r[id].pin]}</small>}</th><td><Level v={r[id].pin} /></td><td><Level v={r[id].near} /></td></tr>)}</tbody></table>
      {tawi && <p className="note bad">Project NOAH has no 100-year flood map for Tawi-Tawi. “None mapped” there means no data.</p>}</>}</Status>
    <section><h2>What this means</h2><p>“None mapped” does not mean safe. It can also mean the area was not studied. “100-year rain” is rain so heavy that it has about a 1 in 100 chance of happening in any year.</p><p>Storm surge advisories rise with surge height: 1 is the lowest and 4 is the highest.</p><p>For building or legal decisions, ask your local government or the Mines and Geosciences Bureau for a site assessment.</p></section>
    <p className="source">Hazard maps by Project NOAH, UP Resilience Institute, under the Open Database License. Map tiles prepared by BetterGov.ph.</p>
  </>;
}
