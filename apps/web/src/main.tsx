import { StrictMode, lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { House, Map as MapIcon, Radar, TriangleAlert, Menu } from 'lucide-react';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import './styles.css';
import { AppProvider, useApp } from './lib/app';
import { APP } from './config';
import { Home } from './screens/Home';
import { Tracker } from './screens/Tracker';
import { Alerts } from './screens/Alerts';
import { More } from './screens/More';
import { Places } from './screens/Places';
import { HazardsScreen, NewsScreen } from './screens/Extra';
import { useNotifier } from './lib/notify';
import { PlaceSearch } from './ui/PlaceSearch';
const MapScreen = lazy(() => import('./screens/MapScreen'));

const TABS = [['home', 'Home', House], ['map', 'Map', MapIcon], ['tracker', 'Tracker', Radar], ['alerts', 'Alerts', TriangleAlert], ['more', 'More', Menu]] as const;
const read = () => location.hash.replace(/^#\/?/, '') || 'home';

function Shell() {
  // The address hash drives navigation, so the browser and Android Back buttons work.
  const [route, setRoute] = useState(read);
  const { online, firstRun, dismissIntro } = useApp();
  useNotifier();
  useEffect(() => { const f = () => { setRoute(read()); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const tab = TABS.find((t) => t[0] === route)?.[0] ?? (['places', 'hazards', 'news'].includes(route) ? 'home' : 'more');
  useEffect(() => { document.title = `${route === 'places' ? 'Places' : route === 'hazards' ? 'Hazard levels' : route === 'news' ? 'News' : TABS.find((t) => t[0] === tab)![1]}, ${APP.name}`; }, [route, tab]);
  return (
    <div className="shell">
      <nav aria-label="Main">{TABS.map(([id, name, Icon]) => <a key={id} href={`#/${id}`} aria-current={tab === id ? 'page' : undefined}><Icon size={22} strokeWidth={1.75} aria-hidden /><span>{name}</span></a>)}</nav>
      <main id="main" data-route={route}>
        {!online && <p className="offline" role="status">You’re offline. Showing the last saved forecast.</p>}
        {firstRun && route === 'home' && (
          <section className="intro" aria-label="Welcome">
            <h2>Where do you want to check?</h2>
            <p>Type a place to see its PAGASA alerts, hazards, forecast and news. GPS is optional and there is no account.</p>
            <PlaceSearch onPick={dismissIntro}><button className="link" onClick={dismissIntro}>Skip and start with Manila</button></PlaceSearch>
          </section>
        )}
        {route === 'places' ? <Places /> : route === 'hazards' ? <HazardsScreen /> : route === 'news' ? <NewsScreen /> : tab === 'home' ? <Home /> : tab === 'map' ? <Suspense fallback={<p className="pad">Loading the map…</p>}><MapScreen /></Suspense> : tab === 'tracker' ? <Tracker /> : tab === 'alerts' ? <Alerts /> : <More section={route} />}
      </main>
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<StrictMode><AppProvider><Shell /></AppProvider></StrictMode>);
registerSW({ immediate: true });
