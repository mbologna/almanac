// The dark hours of a night: when the sky is fully dark (the sun more than 18° down), and the
// moonless part of them.
import { Body, position } from "./astro.ts";
import { moonEvents } from "./moon.ts";
import { observerOf, placeKey, type Place } from "./place.ts";
import { sunDay } from "./sun.ts";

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
