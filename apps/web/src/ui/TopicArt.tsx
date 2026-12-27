import type { ReactNode } from 'react';
import type { NewsTopic } from '@wx/core';
/** Moving illustrations for news stories, drawn for this app. They show the topic, never the actual event. */
const Hills = () => <path className="n-land" d="M0 74L28 46l18 16 22-26 52 38z" />;
const House = ({ x = 0, y = 0 }: { x?: number; y?: number }) => <g transform={`translate(${x} ${y})`}><path className="n-wall" d="M0 16h26v20H0z" /><path className="n-roof" d="M-4 17L13 3l17 14z" /><path className="n-glow" d="M9 22h8v7H9z" /></g>;
const Rain = () => <g className="n-rain">{[8, 26, 44, 62, 80, 98, 114].map((x, i) => <path key={x} d={`M${x} ${i % 2 ? -6 : 4}l-4 14`} />)}</g>;
const Cloud = () => <path className="n-cloud" d="M34 34a11 11 0 0 1 1-22 16 16 0 0 1 30-3 12 12 0 0 1 19 25z" />;
const ART: Record<NewsTopic, ReactNode> = {
  flood: <><Rain /><House x={22} y={26} /><House x={70} y={30} /><path className="n-water back" d="M-40 56q10-6 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0v40H-40z" /><path className="n-water" d="M-40 63q10-6 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0v40H-40z" /></>,
  typhoon: <><g className="n-swirl"><path d="M60 40m-6 0a6 6 0 1 0 12 0 6 6 0 1 0-12 0" /><path d="M60 26q22 0 20 20-3 20-26 20M60 54q-22 0-20-20 3-20 26-20M46 40q0-24 26-28M74 40q0 24-26 28" /></g></>,
  quake: <g className="n-shake"><path className="n-land" d="M0 60h120v20H0z" /><House x={46} y={24} /><path className="n-crack" d="M58 60l-5 6 8 4-5 10" /><path className="n-wave" d="M36 50q-8-10 0-20M26 54q-12-14 0-28M84 50q8-10 0-20M94 54q12-14 0-28" /></g>,
  landslide: <><Rain /><path className="n-land" d="M0 80V20q30 2 52 30t68 26v4z" /><g className="n-rocks"><circle cx="34" cy="28" r="5" /><circle cx="48" cy="40" r="7" /><circle cx="60" cy="50" r="4" /></g><House x={88} y={38} /></>,
  volcano: <><g className="n-smoke"><circle cx="60" cy="24" r="8" /><circle cx="68" cy="16" r="10" /><circle cx="56" cy="10" r="9" /></g><path className="n-land" d="M8 80Q42 66 53 32h14q11 34 45 48z" /><path className="n-lava" d="M56 32h8l3 14-6 8-3-9-4 4z" /></>,
  heat: <><g className="n-spin"><g className="n-ray">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M60 12V3" transform={`rotate(${a} 60 34)`} />)}</g></g><circle className="n-sun" cx="60" cy="34" r="15" /><path className="n-haze" d="M10 62q10-6 20 0t20 0 20 0 20 0 20 0M10 71q10-6 20 0t20 0 20 0 20 0 20 0" /></>,
  relief: <><Hills /><g className="n-bob"><path className="n-box" d="M44 36h32v26H44z" /><path className="n-tape" d="M44 45h32M60 36v26" /><path className="n-heart" d="M60 30q-12-8-7-14 5-3 7 3 2-6 7-3 5 6-7 14z" /></g></>,
  rain: <><Rain /><Cloud /><g className="n-rain late">{[40, 56, 72].map((x) => <path key={x} d={`M${x} 38l-4 14`} />)}</g><Hills /></>,
  news: <><Hills /><g className="n-bob"><path className="n-paper" d="M38 18h44v44H38z" /><path className="n-lines" d="M44 26h32M44 34h14M44 41h14M44 48h32M44 55h22" /><path className="n-pic" d="M63 33h13v9H63z" /></g></>,
};
export const TopicArt = ({ t }: { t: NewsTopic }) => <svg className="topic" data-topic={t} viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{ART[t]}</svg>;
