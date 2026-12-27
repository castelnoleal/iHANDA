const T = [['map', 'Satellite'], ['pagasa', 'PAGASA live'], ['tracker', 'Rain ahead']] as const;
export const MapTabs = ({ on }: { on: (typeof T)[number][0] }) => <div className="maptabs" role="navigation" aria-label="Map views">{T.map(([id, n]) => <a key={id} href={`#/${id}`} aria-current={on === id ? 'page' : undefined}>{n}</a>)}</div>;
