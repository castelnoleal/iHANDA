/** TEST DATA ONLY. Shaped like an Open-Meteo reply; the values are invented. */
export const T0 = Date.UTC(2026, 6, 15, 0) ; // 8 AM in Manila
export function rawForecast(o: { days?: number; t0?: number; rain?: (h: number) => number | null; chance?: (h: number) => number | null; temp?: (h: number) => number } = {}) {
  const t0 = (o.t0 ?? T0) / 1000, days = o.days ?? 3, n = days * 24;
  const midnight = t0 - ((t0 + 8 * 3600) % 86400);
  const time = Array.from({ length: n }, (_, i) => midnight + i * 3600);
  const rel = time.map((t) => Math.round((t - t0) / 3600));
  const local = time.map((_, i) => i % 24);
  const temp = local.map((h, i) => (o.temp ? o.temp(rel[i]!) : 26 + 6 * Math.max(0, Math.sin(((h - 6) / 12) * Math.PI))));
  const day = Array.from({ length: days }, (_, i) => midnight + i * 86400);
  // Provider convention: value at T is the total for T-1h..T.
  const rain = rel.map((h) => (o.rain ? o.rain(h - 1) : 0)), chance = rel.map((h) => (o.chance ? o.chance(h - 1) : 10));
  return {
    latitude: 10.3, longitude: 123.9, utc_offset_seconds: 28800,
    current: { time: t0, interval: 900, temperature_2m: 29.4, apparent_temperature: 34.1, relative_humidity_2m: 78, precipitation: 0, weather_code: 2, cloud_cover: 55, pressure_msl: 1008.6, wind_speed_10m: 13, wind_direction_10m: 225, wind_gusts_10m: 28, is_day: 1 },
    hourly: { time, temperature_2m: temp, apparent_temperature: temp.map((t) => t + 4), relative_humidity_2m: time.map(() => 78), dew_point_2m: time.map(() => 24.5), precipitation: rain, precipitation_probability: chance, weather_code: rain.map((r) => ((r ?? 0) > 6 ? 95 : (r ?? 0) > 0 ? 61 : 2)), cloud_cover: time.map(() => 55), pressure_msl: time.map(() => 1008.6), visibility: time.map(() => 18000), uv_index: local.map((h) => Math.max(0, 9 * Math.sin(((h - 6) / 12) * Math.PI))), wind_speed_10m: local.map((h) => 8 + (h % 12)), wind_direction_10m: local.map((h) => 200 + h * 3), wind_gusts_10m: local.map((h) => 16 + (h % 12) * 2), is_day: local.map((h) => (h >= 6 && h < 18 ? 1 : 0)) },
    daily: { time: day, weather_code: day.map((_, i) => [95, 61, 2, 3][i % 4]), temperature_2m_max: day.map((_, i) => 32 - (i % 3)), temperature_2m_min: day.map((_, i) => 25 + (i % 2)), precipitation_sum: day.map((_, i) => [14, 5, 0, 1][i % 4]), precipitation_probability_max: day.map((_, i) => [85, 60, 15, 30][i % 4]), wind_speed_10m_max: day.map(() => 19), wind_gusts_10m_max: day.map(() => 38), uv_index_max: day.map(() => 9), sunrise: day.map((d) => d + 5.5 * 3600), sunset: day.map((d) => d + 18.4 * 3600) },
  };
}
