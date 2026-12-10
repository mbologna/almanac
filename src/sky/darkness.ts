// The dark hours of a night: when the sky is fully dark (the sun more than 18° down), the moonless
// part of them, and when the Milky Way's bright core stands high enough to see from a dark site.
import { Body, DAY, MINUTE, crossing, engine, position } from "./astro.ts";
import { moonEvents } from "./moon.ts";
import { observerOf, placeKey, type Place } from "./place.ts";
import { sunDay } from "./sun.ts";
import { MILKY_WAY_MINIMUM_ALTITUDE, MILKY_WAY_SKIES, type Sky } from "./visibility.ts";

export interface Window {
  from: number;
  to: number;
}

const DARK = -18;

/** The fully dark part of the night that begins on the evening of `date`, or null when the sun never
 * gets 18° down (white nights, midnight sun). Under polar night it can run noon to noon. */
export function darkWindow(place: Place, date: Temporal.PlainDate): Window | null {
  const o = observerOf(place);
  const today = sunDay(place, date);
  const tomorrow = sunDay(place, date.add({ days: 1 }));
  const from =
    today.angles.astro.end ??
    (position(Body.Sun, o, today.day.noon, null).altitude < DARK ? today.day.noon : null);
  const to =
    tomorrow.angles.astro.begin ??
    (position(Body.Sun, o, tomorrow.day.noon, null).altitude < DARK ? tomorrow.day.noon : null);
  if (from === null || to === null) {
    // No crossing on one side and the sun above -18° at that noon: is it dark at midnight at all?
    if (position(Body.Sun, o, today.day.end, null).altitude >= DARK) return null;
    return { from: from ?? today.day.noon, to: to ?? tomorrow.day.noon };
  }
  return { from, to };
}

/** The parts of a window when the moon is below the horizon, by its rises and sets. */
export function moonlessWithin(place: Place, window: Window): Window[] {
  const events = moonEvents(place, window.from, window.to);
  // Up at the start if the first event inside is a set, or, with none inside, if it's up mid-window
  let up =
    events.length > 0
      ? events[0]!.kind === "set"
      : position(Body.Moon, observerOf(place), (window.from + window.to) / 2).altitude > 0;
  const out: Window[] = [];
  let start = up ? null : window.from;
  for (const e of events) {
    if (e.kind === "rise" && start !== null) {
      if (e.at > start) out.push({ from: start, to: e.at });
      start = null;
      up = true;
    } else if (e.kind === "set") {
      start = e.at;
      up = false;
    }
  }
  if (!up && start !== null && window.to > start) out.push({ from: start, to: window.to });
  return out;
}

const moonless = new Map<string, Window[]>();

/** The moonless dark hours of the night that begins on the evening of `date`: the best hours for stars. */
export function moonlessWindows(place: Place, date: Temporal.PlainDate): Window[] {
  const key = `${placeKey(place)}@${date}`;
  let hit = moonless.get(key);
  if (!hit) {
    const dark = darkWindow(place, date);
    hit = dark ? moonlessWithin(place, dark) : [];
    moonless.set(key, hit);
  }
  return hit;
}

// The galactic centre, Sagittarius A* (J2000): RA 17h 45m 40s, Dec -29° 00′ 28″
engine.DefineStar(engine.Body.Star1, 17 + 45 / 60 + 40 / 3600, -(29 + 0 / 60 + 28 / 3600), 26000);

/** When the Milky Way's bright core is up in moonless dark, from a sky dark enough to show it. */
export function milkyWayWindows(place: Place, date: Temporal.PlainDate, sky: Sky): Window[] {
  if (!MILKY_WAY_SKIES.includes(sky)) return [];
  const o = observerOf(place);
  const out: Window[] = [];
  for (const w of moonlessWindows(place, date)) {
    let t = w.from;
    let up = position(engine.Body.Star1, o, t, null).altitude >= MILKY_WAY_MINIMUM_ALTITUDE;
    let start = up ? t : null;
    while (t < w.to) {
      const next = crossing(
        engine.Body.Star1,
        o,
        up ? -1 : 1,
        t,
        (w.to - t) / DAY,
        MILKY_WAY_MINIMUM_ALTITUDE,
      );
      if (next === null || next >= w.to) break;
      if (up && start !== null) out.push({ from: start, to: next });
      start = up ? null : next;
      up = !up;
      t = next + MINUTE;
    }
    if (up && start !== null && w.to - start > 15 * MINUTE) out.push({ from: start, to: w.to });
  }
  return out.filter((w) => w.to - w.from >= 15 * MINUTE);
}

/** Where the Milky Way's core stands at a moment. */
export function milkyWayCore(place: Place, at: number) {
  return position(engine.Body.Star1, observerOf(place), at);
}
