// The forecast: Open-Meteo's hourly weather for the next seven days (https://open-meteo.com/en/docs,
// free for non-commercial use, no key). Clouds decide the sights over the first three, when cloud
// forecasts are worth something; the weather events cover all seven. Fetched by the server at most
// once an hour per place, a stale forecast served while a fresh one comes; a failed fetch means no
// forecast, and everything shows as if the sky were clear.
import { placeKey, type Place } from "../sky/place.ts";
import { clearFor, type CloudHour, type SightClass } from "../sky/visibility.ts";

export interface Forecast {
  /** When it was fetched, Unix seconds. */
  issued: number;
  hours: CloudHour[];
}

export const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const DAYS = 7;
/** How far ahead clouds decide the sights: cloud forecasts lose their worth after about three days. */
const SIGHT_HORIZON = 3 * 86400;
const FRESH = 3600;
const STALE = 6 * 3600;
const RETRY = 600;
const TIMEOUT = 4000;

/** Open-Meteo's answer as a forecast. */
export function parseForecast(json: unknown, issued: number): Forecast {
  const h = (json as { hourly: Record<string, (number | null)[]> }).hourly;
  const hours: CloudHour[] = (h.time ?? []).map((at, i) => ({
    at: at!,
    total: h.cloud_cover?.[i] ?? 0,
    low: h.cloud_cover_low?.[i] ?? 0,
    mid: h.cloud_cover_mid?.[i] ?? 0,
    high: h.cloud_cover_high?.[i] ?? 0,
    visibility: h.visibility?.[i] ?? 100_000,
    ...(h.temperature_2m?.[i] == null
      ? {}
      : {
          temperature: h.temperature_2m[i]!,
          rainChance: h.precipitation_probability?.[i] ?? 0,
          rain: h.precipitation?.[i] ?? 0,
          code: h.weather_code?.[i] ?? 0,
          gusts: h.wind_gusts_10m?.[i] ?? 0,
        }),
  }));
  return { issued, hours };
}

export async function fetchForecast(place: Place, now: number, get: typeof fetch = fetch): Promise<Forecast> {
  const query = new URLSearchParams({
    latitude: place.lat.toFixed(4),
    longitude: place.lon.toFixed(4),
    hourly:
      "cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility," +
      "temperature_2m,precipitation_probability,precipitation,weather_code,wind_gusts_10m",
    forecast_days: String(DAYS),
    past_days: "1",
    timezone: "GMT",
    timeformat: "unixtime",
  });
  const response = await get(`${FORECAST_URL}?${query}`, { signal: AbortSignal.timeout(TIMEOUT) });
  if (!response.ok) throw new Error(`Open-Meteo answered ${response.status}`);
  return parseForecast(await response.json(), now);
}

export interface WeatherSource {
  /** The latest forecast for a place, or null when there is none to be had. */
  forecast(place: Place): Promise<Forecast | null>;
}

/** Forecasts per place, fetched at most hourly; a stale one serves while the next arrives. */
export function weatherSource(
  options: { now?: () => number; get?: typeof fetch; log?: (line: string) => void } = {},
): WeatherSource {
  const now = options.now ?? (() => Date.now() / 1000);
  const log = options.log ?? ((line: string) => console.log(line));
  const cache = new Map<string, { forecast: Forecast | null; tried: number; pending?: Promise<void> }>();
  const refresh = (place: Place, key: string) => {
    const entry = cache.get(key) ?? { forecast: null, tried: 0 };
    entry.tried = now();
    entry.pending = fetchForecast(place, now(), options.get)
      .then((f) => void (entry.forecast = f))
      .catch((e: Error) => log(`weather: no forecast (${e.message}); assuming clear skies`))
      .finally(() => delete entry.pending);
    cache.set(key, entry);
    return entry.pending;
  };
  return {
    async forecast(place) {
      const key = placeKey(place);
      const entry = cache.get(key);
      const t = now();
      const age = entry?.forecast ? t - entry.forecast.issued : Infinity;
      if (!entry) await refresh(place, key);
      else if (age > FRESH && !entry.pending && t - entry.tried > (entry.forecast ? 0 : RETRY)) {
        const pending = refresh(place, key);
        if (age > STALE) await pending;
      }
      const f = cache.get(key)?.forecast ?? null;
      return f && t - f.issued <= STALE ? f : null;
    },
  };
}

export type SightWeather =
  | { state: "unknown" }
  | { state: "clear" }
  | { state: "hidden" }
  | { state: "gaps"; spells: [number, number][] };

/** The forecast hours that stand for a span: each hour's values hold for 30 minutes either side. */
function hoursOver(forecast: Forecast, from: number, to: number): CloudHour[] {
  return forecast.hours.filter((h) => h.at + 1800 > from && h.at - 1800 < to);
}

/** Whether clouds let a sight through over its span; unknown past the forecast. */
export function sightWeather(
  forecast: Forecast | null | undefined,
  cls: SightClass,
  from: number,
  to: number,
): SightWeather {
  if (!forecast?.hours.length) return { state: "unknown" };
  const last = Math.min(forecast.hours.at(-1)!.at, forecast.issued + SIGHT_HORIZON) + 1800;
  if (to > last) return { state: "unknown" };
  const hours = hoursOver(forecast, from, Math.max(to, from + 1));
  if (!hours.length) return { state: "unknown" };
  const clear = hours.map((h) => clearFor(h, cls));
  if (clear.every(Boolean)) return { state: "clear" };
  if (!clear.some(Boolean)) return { state: "hidden" };
  const spells: [number, number][] = [];
  hours.forEach((h, i) => {
    if (!clear[i]) return;
    const start = Math.max(from, h.at - 1800);
    const end = Math.min(to, h.at + 1800);
    const prev = spells.at(-1);
    if (prev && start <= prev[1]) prev[1] = end;
    else spells.push([start, end]);
  });
  return { state: "gaps", spells };
}
