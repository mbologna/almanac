// The days the rising or setting sun lines up with a bearing the owner chose: a street, a window, a
// gap between mountains. Each such day is an instant: the moment the sun crosses that horizon.
import { Body, DAY, crossing, position } from "./astro.ts";
import { observerOf, type Place } from "./place.ts";
import { sunDay } from "./sun.ts";

export interface Alignment {
  /** Degrees clockwise from north. */
  bearing: number;
  /** "Via Roma", "the kitchen window". */
  name?: string;
  /** How high the skyline looks in that direction, degrees (a ridge, buildings; what a phone
   * inclinometer reads). 0 for a flat horizon. */
  horizon?: number;
}

export interface AlignmentEvent {
  alignment: Alignment;
  side: "sunrise" | "sunset";
  date: Temporal.PlainDate;
  at: number;
  /** Where the sun is at that moment: its bearing and its height. */
  azimuth: number;
  altitude: number;
}

/** Atmospheric refraction at an apparent altitude, degrees (Bennett 1982, good to 0.1′ above the horizon). */
export function refraction(apparent: number): number {
  return 1 / Math.tan(((apparent + 7.31 / (apparent + 4.4)) * Math.PI) / 180) / 60;
}

/** The moment the sun's centre appears on the skyline: half the disc above it, as the AMNH times
 * Manhattanhenge ("half sun"). */
function crossingOn(place: Place, date: Temporal.PlainDate, side: "sunrise" | "sunset", horizon: number) {
  const day = sunDay(place, date).day;
  const geometric = horizon - refraction(horizon);
  const o = observerOf(place);
  const at =
    side === "sunrise"
      ? crossing(Body.Sun, o, 1, day.start, (day.noon - day.start) / DAY, geometric)
      : crossing(Body.Sun, o, -1, day.noon, (day.end - day.noon) / DAY, geometric);
  return at === null ? null : { at, ...position(Body.Sun, o, at) };
}

/** Signed difference between two bearings, -180 to 180. */
function delta(a: number, b: number): number {
  return ((a - b + 540) % 360) - 180;
}

/** The alignment days between two dates (inclusive), both sides of the day, in time order. */
export function alignmentEvents(
  place: Place,
  alignments: Alignment[],
  first: Temporal.PlainDate,
  last: Temporal.PlainDate,
): AlignmentEvent[] {
  const out: AlignmentEvent[] = [];
  for (const alignment of alignments) {
    for (const side of ["sunrise", "sunset"] as const) {
      let previous: {
        date: Temporal.PlainDate;
        d: number;
        at: number;
        azimuth: number;
        altitude: number;
      } | null = null;
      for (
        let date = first.subtract({ days: 1 });
        Temporal.PlainDate.compare(date, last) <= 0;
        date = date.add({ days: 1 })
      ) {
        const c = crossingOn(place, date, side, alignment.horizon ?? 0);
        if (!c) {
          previous = null;
          continue;
        }
        const d = delta(c.azimuth, alignment.bearing);
        // The sun moves along the horizon by under a degree a day, so a sign change between two
        // days is a crossing of the bearing; the nearer day is its day
        if (previous && Math.sign(previous.d) !== Math.sign(d) && Math.abs(previous.d - d) < 5) {
          const pick = Math.abs(previous.d) < Math.abs(d) ? previous : { date, d, ...c };
          if (Temporal.PlainDate.compare(pick.date, first) >= 0)
            out.push({
              alignment,
              side,
              date: pick.date,
              at: pick.at,
              azimuth: pick.azimuth,
              altitude: pick.altitude,
            });
        }
        previous = { date, d, ...c };
      }
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
