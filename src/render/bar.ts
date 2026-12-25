// The 📊 bar: a date's 24 hours, midnight to midnight, in twelve 2-hour cells. 🟨 where the sun is
// up for most of a cell; at night, the phase emoji where the moon is up and at least 20% lit for
// most of it, 🟦 where the night is truly dark. Twilight gets no cells (a 30-minute twilight never
// fills most of a 2-hour cell); the timeline lists it.
import { moonEmoji, moonEvents, moonLit } from "../sky/moon.ts";
import { observerOf, placeKey, type Place } from "../sky/place.ts";
import { sunSpan } from "../sky/sun.ts";
import { MOONLIGHT_MINIMUM } from "../sky/visibility.ts";
import { SYMBOLS } from "./symbols.ts";
import { Body, position } from "../sky/astro.ts";

type Interval = [number, number];

function overlap(a: Interval, b: Interval): number {
  return Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0]));
}

function sunUp(place: Place, date: Temporal.PlainDate): Interval[] {
  const out: Interval[] = [];
  for (const d of [date.subtract({ days: 1 }), date, date.add({ days: 1 })]) {
    const s = sunSpan(place, d);
    if (s.polar === "day") out.push([s.day.start, s.day.end]);
    else if (s.sunrise !== null || s.sunset !== null)
      out.push([s.sunrise ?? s.day.start, s.sunset ?? s.day.end]);
  }
  return out;
}

function moonUp(place: Place, from: number, to: number): Interval[] {
  const events = moonEvents(place, from - 86400, to + 86400);
  const out: Interval[] = [];
  let start: number | null = null;
  if (events[0]?.kind === "set") start = from - 86400;
  for (const e of events) {
    if (e.kind === "rise") start = e.at;
    else if (start !== null) {
      out.push([start, e.at]);
      start = null;
    }
  }
  if (start !== null) out.push([start, to + 86400]);
  if (!events.length && position(Body.Moon, observerOf(place), (from + to) / 2).altitude > 0)
    out.push([from, to]);
  return out;
}

export interface Bar {
  cells: string;
  /** Hours in the date (23 or 25 across a clock change). */
  hours: number;
}

const bars = new Map<string, Bar>();

/** A date's bar, the same for every event of that date: built once. */
export function bar(place: Place, date: Temporal.PlainDate): Bar {
  const key = `${placeKey(place)}@${date}`;
  const hit = bars.get(key);
  if (hit) return hit;
  const start = date.toZonedDateTime({ timeZone: place.zone }).epochMilliseconds / 1000;
  const end = date.add({ days: 1 }).toZonedDateTime({ timeZone: place.zone }).epochMilliseconds / 1000;
  const cell = (end - start) / 12;
  const sun = sunUp(place, date);
  const moon = moonUp(place, start, end);
  let cells = "";
  for (let i = 0; i < 12; i++) {
    const c: Interval = [start + i * cell, start + (i + 1) * cell];
    const lit = sun.reduce((a, s) => a + overlap(c, s), 0);
    if (lit * 2 >= cell) {
      cells += SYMBOLS.light;
      continue;
    }
    const middle = (c[0] + c[1]) / 2;
    const moonlit = moon.reduce((a, m) => a + overlap(c, m), 0);
    cells +=
      moonlit * 2 >= cell && moonLit(middle) >= MOONLIGHT_MINIMUM
        ? moonEmoji(middle, place.lat)
        : SYMBOLS.darkCell;
  }
  const result = { cells, hours: Math.round((end - start) / 3600) };
  bars.set(key, result);
  return result;
}
