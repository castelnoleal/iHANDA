import type { Sky } from '@wx/core';
/** Original icon set, drawn on a 48-unit grid. Decorative: the text label always sits beside it. */
const Cloud = ({ y = 0 }: { y?: number }) => <path className="i-cloud" d={`M14 ${34 + y}a7 7 0 0 1-.6-14A10.5 10.5 0 0 1 33.6 ${18.4 + y}a8 8 0 0 1 1.4 15.6z`} />;
const Drops = ({ x, len }: { x: number[]; len: number }) => <g className="i-rain">{x.map((n, i) => <path key={n} d={`M${n} ${36 + (i % 2) * 2}l${-len / 3} ${len}`} />)}</g>;
export function WeatherIcon({ sky, day = true, size = 24 }: { sky: Sky; day?: boolean; size?: number }) {
  const body = day
    ? <g className="i-sun"><circle cx="24" cy="24" r="8" />{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M24 11V6.5" transform={`rotate(${a} 24 24)`} />)}</g>
    : <path className="i-moon" d="M33.5 28.6A12.5 12.5 0 1 1 20 12a10 10 0 0 0 13.5 16.6z" />;
  return (
    <svg className="wicon" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      {sky === 'clear' && body}
      {sky === 'partly' && <><g transform="translate(9 -5) scale(.8)">{body}</g><Cloud y={4} /></>}
      {sky === 'cloudy' && <><g opacity=".5" transform="translate(9 -6) scale(.85)"><Cloud /></g><Cloud y={4} /></>}
      {sky === 'fog' && <><Cloud y={-5} /><path className="i-line" d="M10 35h28M14 41h20" /></>}
      {sky === 'drizzle' && <><Cloud y={-3} /><Drops x={[18, 30]} len={5} /></>}
      {sky === 'rain' && <><Cloud y={-3} /><Drops x={[16, 24, 32]} len={8} /></>}
      {sky === 'storm' && <><Cloud y={-3} /><path className="i-bolt" d="M26 30l-6 8h5l-2 7 7-9h-5l3-6z" /></>}
      {sky === 'unknown' && <path className="i-line" d="M16 24h16" />}
    </svg>
  );
}
