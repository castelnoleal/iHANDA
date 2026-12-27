import { ArrowLeft, ChevronDown, MapPin } from 'lucide-react';
import { useApp } from '../lib/app';
export const PlaceBar = () => { const { place } = useApp(); return <a className="place sub" href="#/places"><MapPin size={18} aria-hidden /><span><b>{place.name}</b><small>{place.area}</small></span><span className="sr">Change place</span><ChevronDown size={18} aria-hidden /></a>; };
export const Title = ({ t, back }: { t: string; back?: string }) => <header className="top">{back && <a className="icon" href={back} aria-label="Back"><ArrowLeft size={22} aria-hidden /></a>}<h1>{t}</h1></header>;
