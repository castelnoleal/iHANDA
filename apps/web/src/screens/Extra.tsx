import { HazardDetail } from '../ui/Hazards';
import { NewsPage } from '../ui/News';
import { PlaceBar, Title } from '../ui/PlaceBar';
export const HazardsScreen = () => <div className="page"><Title t="Hazard levels" back="#/home" /><PlaceBar /><HazardDetail /></div>;
export const NewsScreen = () => <div className="page"><Title t="News" back="#/home" /><PlaceBar /><NewsPage /></div>;
