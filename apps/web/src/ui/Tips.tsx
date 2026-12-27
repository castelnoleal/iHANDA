import type { ReactNode } from 'react';
import type { Tip, TipId } from '@wx/core';
/** Small moving pictures, one per suggestion. Decorative: the words beside them carry the meaning. */
const D = ({ x }: { x: number[] }) => <g className="t-drops">{x.map((n) => <path key={n} d={`M${n} 4l-1.5 5`} />)}</g>;
const ART: Record<TipId, ReactNode> = {
  umbrella: <><D x={[10, 24, 38]} /><g className="t-sway"><path className="f1" d="M6 27a18 16 0 0 1 36 0q-4.5-4-9 0-4.500-4-9 0-4.500-4-9 0-4.500-4-9 0z" /><path d="M24 25v13a4 4 0 0 0 8 0" /></g></>,
  raincoat: <><D x={[8, 40]} /><path className="f1" d="M17 14a7 7 0 0 1 14 0l3 4 6 14-5 2-2-5v13H15V29l-2 5-5-2 6-14z" /><path className="f2" d="M20 14a4 4 0 0 1 8 0v3h-8z" /><path d="M24 20v22" /></>,
  shoes: <><g className="t-hop"><path className="f1" d="M15 8h10v20l13 5q3 2 3 6H15z" /><path d="M15 13h10M15 39h26" /></g><path className="t-wave" d="M4 44q5-4 10 0t10 0 10 0 10 0" /></>,
  fan: <><path d="M24 30v12M18 42h12" /><circle cx="24" cy="18" r="14" className="f2" /><g className="t-spin"><path className="f1" d="M24 18q-2-10 4-11 5 3-4 11zM24 18q10-2 11 4-3 5-11-4zM24 18q2 10-4 11-5-3 4-11zM24 18q-10 2-11-4 3-5 11 4z" /></g><circle cx="24" cy="18" r="2.500" /></>,
  cool: <><path className="f1" d="M6 10h36v14H6z" /><path d="M11 19h26" /><path className="t-blow" d="M13 29q3 4 0 8M24 29q3 5 0 10M35 29q3 4 0 8" /></>,
  water: <><path className="f2" d="M19 6h10v6l4 6v24H15V18l4-6z" /><path className="f1 t-level" d="M15 26q4.500-3 9 0t9 0v16H15z" /><path d="M19 6h10v6l4 6v24H15V18l4-6zM19 12h10" /></>,
  sun: <><g className="t-spin slow t-ray"><path d="M24 3v5M24 40v5M3 24h5M40 24h5M9 9l3.500 3.500M35.500 35.500L39 39M39 9l-3.500 3.500M12.500 35.500L9 39" /></g><path className="f1" d="M15 27q0-13 9-13t9 13z" /><path className="f1" d="M7 27h34q-3 6-17 6T7 27z" /></>,
  jacket: <g className="t-breathe"><path className="f1" d="M17 8l7 5 7-5 9 7-2 25h-7V24v18H17V24v16h-7L8 15z" /><path d="M24 13v29M20 30h-3M31 30h-3" /></g>,
  laundry: <><path d="M3 12q21 5 42 0" /><g className="t-flap"><path className="f1" d="M10 13l7 .800v16H10zM21 14h11l-1 20H22z" /><path className="f2" d="M35 13.600l6-.600v12h-6z" /></g></>,
  storm: <><path className="f2" d="M14 26a8 8 0 0 1 0-16 11 11 0 0 1 20-1 8.500 8.500 0 0 1 1 17z" /><path className="t-bolt" d="M26 22l-8 12h6l-3 10 11-14h-7l4-8z" /></>,
  route: <><path className="f2" d="M10 6h28v16H10z" /><path d="M24 22v18M17 10l14 8M31 10l-14 8" /><path className="t-wave" d="M3 38q5-4 10 0t10 0 10 0 12 0M3 44q5-4 10 0t10 0 10 0 12 0" /></>,
  wind: <path className="t-blow" d="M4 17h24a6 6 0 1 0-6-6M4 25h33a6 6 0 1 1-6 6M4 33h17a5 5 0 1 1-5 5" />,
  mask: <g className="t-breathe"><path className="f1" d="M10 17q14-8 28 0v10q-4 12-14 12T10 27z" /><path d="M10 19q-7 1-5 8t7 5M38 19q7 1 5 8t-7 5M16 23h16M16 29h16" /></g>,
  fog: <><path className="f1" d="M20 14v20q-13-1-13-10t13-10z" /><path className="t-blow" d="M26 16l17 3M26 24h17M26 32l17-3" /></>,
  easy: <><circle className="f1 t-breathe" cx="24" cy="24" r="16" /><path d="M16 25l6 6 11-13" /></>,
};
export const TipArt = ({ id }: { id: TipId }) => <svg className={`tip-art a-${id}`} viewBox="0 0 48 48" width="44" height="44" aria-hidden="true">{ART[id]}</svg>;
export const Tips = ({ list }: { list: Tip[] }) => <ul className="tips">{list.map((t) => <li key={t.id}><TipArt id={t.id} /><span><b>{t.title}</b><small>{t.why}</small></span></li>)}</ul>;
