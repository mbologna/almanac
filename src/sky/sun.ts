// The sun's crossings for a solar day: sunrise and sunset by the rise/set rule (top edge,
// refraction, the observer's height), and the twilight and photo-light angles by the sun's centre
// without refraction, as twilight is defined.
import { Body, DAY, crossing, position, riseSet } from "./astro.ts";
import { observerOf, type Place } from "./place.ts";
import { solarDay, type SolarDay } from "./solar-day.ts";

/** Altitudes of the sun's centre that bound the twilights and the photographers' light. */
export const ANGLES = { civil: -6, nautical: -12, astro: -18, blue: -4, golden: 6 } as const;
export type Angle = keyof typeof ANGLES;

export interface Crossing {
  /** Morning: the sun climbing through the angle, before solar noon. */
  begin: number | null;
  /** Evening: the sun sinking through it, after solar noon. */
  end: number | null;
}

export interface SunDay {
  day: SolarDay;
  sunrise: number | null;
  sunset: number | null;
  /** Where the sun rises and sets, degrees clockwise from north. */
  sunriseAzimuth: number | null;
  sunsetAzimuth: number | null;
  /** Its height at solar noon, refraction included. */
  noonAltitude: number;
  angles: Record<Angle, Crossing>;
  /** "day" when the sun stays up the whole solar day, "night" when it stays down, else null. */
  polar: "day" | "night" | null;
  /** Seconds the sun is up within the solar day (a missing sunrise or sunset counts from solar midnight). */
  daylight: number;
}

const days = new Map<string, SunDay>();

function span(day: SolarDay, from: number, to: number): [number, number] {
  return [from, Math.max(0, (to - from) / DAY)];
}

function crossings(place: Place, day: SolarDay, altitude: number): Crossing {
  const o = observerOf(place);
  const [a, toNoon] = span(day, day.start, day.noon);
  const [b, toEnd] = span(day, day.noon, day.end);
  const begin = toNoon > 0 ? crossing(Body.Sun, o, 1, a, toNoon, altitude) : null;
  const end = toEnd > 0 ? crossing(Body.Sun, o, -1, b, toEnd, altitude) : null;
  return { begin, end };
}

export function sunDay(place: Place, date: Temporal.PlainDate): SunDay {
  const key = `${place.lat},${place.lon},${place.elev},${place.zone},${date}`;
  const cached = days.get(key);
  if (cached) return cached;

  const o = observerOf(place);
  const day = solarDay(place, date);
  const toNoon = (day.noon - day.start) / DAY;
  const toEnd = (day.end - day.noon) / DAY;
  let sunrise = riseSet(Body.Sun, o, 1, day.start, toNoon, place.elev);
  let sunset = riseSet(Body.Sun, o, -1, day.noon, toEnd, place.elev);
  // At a pole the sun barely changes height in a day, and the year's one sunrise or sunset can
  // fall on the other side of noon (elsewhere the sun is lower at midnight than at noon, so it
  // can't); it is kept for the day's daylight. Twilight keeps to its side of noon.
  sunrise ??= riseSet(Body.Sun, o, 1, day.noon, toEnd, place.elev);
  sunset ??= riseSet(Body.Sun, o, -1, day.start, toNoon, place.elev);

  const noonAltitude = position(Body.Sun, o, day.noon).altitude;
  const angles = Object.fromEntries(
    (Object.keys(ANGLES) as Angle[]).map((k) => [k, crossings(place, day, ANGLES[k])]),
  ) as Record<Angle, Crossing>;

  let polar: SunDay["polar"] = null;
  let daylight: number;
  if (sunrise === null && sunset === null) {
    polar = noonAltitude > 0 ? "day" : "night";
    daylight = polar === "day" ? day.end - day.start : 0;
  } else {
    daylight = (sunset ?? day.end) - (sunrise ?? day.start);
  }

  const result: SunDay = {
    day,
    sunrise,
    sunset,
    sunriseAzimuth: sunrise === null ? null : position(Body.Sun, o, sunrise).azimuth,
    sunsetAzimuth: sunset === null ? null : position(Body.Sun, o, sunset).azimuth,
    noonAltitude,
    angles,
    polar,
    daylight,
  };
  days.set(key, result);
  return result;
}
