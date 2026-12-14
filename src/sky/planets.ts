// The naked-eye planets a place can see in a night, and when: each planet's window is where it
// stands high enough to clear the haze while the sun is far enough down for its brightness.
import { Body, DAY, HOUR, MINUTE, crossing, illumination, position, transit } from "./astro.ts";
import { observerOf, placeKey, type Place } from "./place.ts";
import { sunDay } from "./sun.ts";
import { PLANET_MAXIMUM_MAGNITUDE, planetMinimumAltitude, planetSunLimit } from "./visibility.ts";

export const PLANETS = [Body.Mercury, Body.Venus, Body.Mars, Body.Jupiter, Body.Saturn] as const;
export type Planet = (typeof PLANETS)[number];

export interface PlanetWindow {
  planet: Planet;
  from: number;
  to: number;
  magnitude: number;
  /** Its highest point within the window. */
  highest: { at: number; altitude: number; azimuth: number };
}

/** Windows shorter than this aren't worth listing. */
const SHORTEST = 15 * MINUTE;

const cache = new Map<string, PlanetWindow[]>();

/** When the sun is below `limit` degrees, from the evening of `date` to the next morning. */
function darkEnough(place: Place, date: Temporal.PlainDate, limit: number): [number, number] | null {
  const o = observerOf(place);
  const today = sunDay(place, date).day;
  const tomorrow = sunDay(place, date.add({ days: 1 })).day;
  const evening = crossing(Body.Sun, o, -1, today.noon, (today.end - today.noon) / DAY, limit);
  const morning = crossing(Body.Sun, o, 1, tomorrow.start, (tomorrow.noon - tomorrow.start) / DAY, limit);
  // Polar night: the sun stays below the limit, so the window runs noon to noon
  const below = position(Body.Sun, o, today.end, null).altitude < limit;
  if (evening === null && morning === null) return below ? [today.noon, tomorrow.noon] : null;
  return [evening ?? today.noon, morning ?? tomorrow.noon];
}

/** The parts of [from, to] when a body's centre is above an altitude. */
function above(place: Place, body: Body, altitude: number, from: number, to: number): [number, number][] {
  const o = observerOf(place);
  const out: [number, number][] = [];
  let t = from;
  let up = position(body, o, from, null).altitude >= altitude;
  let start = up ? from : null;
  while (t < to) {
    const next = crossing(body, o, up ? -1 : 1, t, (to - t) / DAY, altitude);
    if (next === null || next >= to) break;
    if (up) out.push([start ?? from, next]);
    else start = next;
    up = !up;
    t = next + MINUTE;
  }
  if (up) out.push([start ?? from, to]);
  return out;
}

function highest(place: Place, planet: Planet, from: number, to: number) {
  const o = observerOf(place);
  const culmination = transit(planet, o, 0, from - 12 * HOUR);
  const candidates = [from, to];
  for (const c of [culmination, culmination + DAY]) if (c > from && c < to) candidates.push(c);
  return candidates
    .map((at) => ({ at, ...position(planet, o, at) }))
    .reduce((a, b) => (b.altitude > a.altitude ? b : a));
}

/** The planets visible to the naked eye in the night that begins on the evening of `date`. */
export function planetsTonight(place: Place, date: Temporal.PlainDate): PlanetWindow[] {
  const key = `${placeKey(place)}@${date}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const out: PlanetWindow[] = [];
  const noon = sunDay(place, date).day.noon;
  for (const planet of PLANETS) {
    const magnitude = illumination(planet, noon + 12 * HOUR).magnitude;
    if (magnitude > PLANET_MAXIMUM_MAGNITUDE) continue;
    const night = darkEnough(place, date, planetSunLimit(magnitude));
    if (!night) continue;
    for (const [from, to] of above(place, planet, planetMinimumAltitude(magnitude), night[0], night[1])) {
      if (to - from < SHORTEST) continue;
      out.push({ planet, from, to, magnitude, highest: highest(place, planet, from, to) });
    }
  }
  out.sort((a, b) => a.from - b.from);
  cache.set(key, out);
  return out;
}
