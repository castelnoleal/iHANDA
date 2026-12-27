/** What kind of evidence a dataset is. Never relabel one as another. */
export type DataKind = 'observation' | 'satellite-imagery' | 'forecast-model' | 'official-advisory';

export interface DatasetMeta {
  source: string;
  kind: DataKind;
  /** When this device received the data (ms). */
  retrievedAt: number;
  /** Model run time. null when the provider does not publish it in the response. */
  issuedAt: number | null;
  validFrom: number;
  validTo: number;
  resolution: string;
  attribution: string;
  licence: string;
}

export interface Coordinates { lat: number; lon: number }

export interface Current {
  time: number;
  temperature: number | null;
  apparent: number | null;
  humidity: number | null;
  rain: number | null;
  code: number | null;
  cloud: number | null;
  pressure: number | null;
  windSpeed: number | null;
  windDirection: number | null;
  windGust: number | null;
  isDay: boolean;
}

export interface Hour {
  /** Start of the hour (ms). `rain` and `rainChance` cover this hour, i.e. time to time + 1 h. */
  time: number;
  temperature: number | null;
  apparent: number | null;
  humidity: number | null;
  dewPoint: number | null;
  rain: number | null;
  rainChance: number | null;
  code: number | null;
  cloud: number | null;
  pressure: number | null;
  visibility: number | null;
  uv: number | null;
  windSpeed: number | null;
  windDirection: number | null;
  windGust: number | null;
  isDay: boolean;
}

export interface Day {
  time: number;
  code: number | null;
  max: number | null;
  min: number | null;
  rain: number | null;
  rainChance: number | null;
  windMax: number | null;
  gustMax: number | null;
  uvMax: number | null;
  sunrise: number | null;
  sunset: number | null;
}

export interface Forecast { meta: DatasetMeta; at: Coordinates; current: Current; hours: Hour[]; days: Day[] }
export interface AirQuality { meta: DatasetMeta; time: number; usAqi: number | null; pm25: number | null; pm10: number | null }

export interface ForecastProvider {
  id: string;
  name: string;
  fetchForecast(at: Coordinates, opts: { days: number; signal?: AbortSignal }): Promise<Forecast>;
}
