import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useApp, type Place } from '../lib/app';
import { PlaceSearch } from '../ui/PlaceSearch';
export function Places() {
  const { place, saved, choose, save, remove, label } = useApp();
  const isSaved = saved.some((p) => p.lat === place.lat && p.lon === place.lon);
  return (
    <div className="page">
      <header className="top"><a className="icon" href="#/home" aria-label="Back to forecast"><ArrowLeft size={22} aria-hidden /></a><h1>Places</h1></header>
      <PlaceSearch><section aria-labelledby="sv"><div className="head"><h2 id="sv">Saved</h2>{!isSaved && <button className="btn" onClick={() => save(place)}><Plus size={16} aria-hidden />Save {place.name}</button>}</div>
        {saved.length === 0 ? <p>Save the places you check often to switch between them here.</p> : <ul className="list">{saved.map((p) => (
          <li key={p.id} className="two"><button onClick={() => { choose(p); location.hash = '#/home'; }}><b>{p.name}</b><small>{p.area}</small></button>
            <select value={p.label ?? ''} onChange={(e) => label(p.id, (e.target.value || undefined) as Place['label'])} aria-label={`Label for ${p.name}`}><option value="">No label</option><option value="home">Home</option><option value="work">Work</option></select>
            <button className="icon" onClick={() => remove(p.id)} aria-label={`Remove ${p.name}`}><Trash2 size={18} aria-hidden /></button></li>))}</ul>}</section></PlaceSearch>
    </div>
  );
}
