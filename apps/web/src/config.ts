import app from '../app.config.json';
const e = import.meta.env;
export const APP = app;
export const URLS = {
  forecast: e.VITE_FORECAST_URL || 'https://api.open-meteo.com/v1/forecast',
  air: e.VITE_AIR_QUALITY_URL || 'https://air-quality-api.open-meteo.com/v1/air-quality',
  gibs: e.VITE_GIBS_URL || 'https://gibs.earthdata.nasa.gov/wmts',
  mapLight: e.VITE_MAP_STYLE_LIGHT || 'https://tiles.openfreemap.org/styles/positron',
  mapDark: e.VITE_MAP_STYLE_DARK || 'https://tiles.openfreemap.org/styles/dark',
};
export const OFFICIAL = [
  { name: 'PAGASA', what: 'Weather bulletins, tropical cyclones, rainfall and flood warnings', url: 'https://www.pagasa.dost.gov.ph' },
  { name: 'PANaHON', what: 'PAGASA’s live map: stations, radar, satellite and lightning', url: 'https://www.panahon.gov.ph' },
  { name: 'HazardHunterPH', what: 'Flood, landslide, storm surge and earthquake hazard at an address', url: 'https://hazardhunter.georisk.gov.ph/map' },
];
