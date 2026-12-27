import app from '../app.config.json';
const e = import.meta.env;
export const APP = app;
export const URLS = {
  forecast: e.VITE_FORECAST_URL || 'https://api.open-meteo.com/v1/forecast',
  air: e.VITE_AIR_QUALITY_URL || 'https://air-quality-api.open-meteo.com/v1/air-quality',
  gibs: e.VITE_GIBS_URL || 'https://gibs.earthdata.nasa.gov/wmts',
  wms: e.VITE_GIBS_WMS || 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi',
  noah: 'https://huggingface.co/datasets/bettergovph/project-noah-hazard-maps/resolve/main/PMTiles/noah_hazard_maps.pmtiles',
  mapLight: e.VITE_MAP_STYLE_LIGHT || 'https://tiles.openfreemap.org/styles/positron',
  mapDark: e.VITE_MAP_STYLE_DARK || 'https://tiles.openfreemap.org/styles/dark',
};
/** Address of the PAGASA relay, from config.json. Empty means the same address as the app. */
let relayP: Promise<string> | null = null;
export const relay = () => (relayP ??= fetch('./config.json').then((r) => r.json()).then((c: { relay?: string }) => (c.relay ? c.relay.replace(/\/+$/, '') : '.'), () => { relayP = null; return '.'; }));

export const OFFICIAL = [
  { name: 'PAGASA', what: 'Weather bulletins, tropical cyclones, rainfall and flood warnings', url: 'https://www.pagasa.dost.gov.ph' },
  { name: 'PANaHON', what: 'PAGASA’s live map: stations, radar, satellite and lightning', url: 'https://www.panahon.gov.ph' },
  { name: 'Project NOAH', what: 'Full hazard maps from the UP Resilience Institute', url: 'https://noah.up.edu.ph' },
  { name: 'HazardHunterPH', what: 'Flood, landslide, storm surge and earthquake hazard at an address', url: 'https://hazardhunter.georisk.gov.ph/map' },
];
