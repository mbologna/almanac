// The moments that are the same everywhere on Earth, read from the table tools/gen-instants.py
// generated from JPL DE442: moon phases, the sun at each 45° of ecliptic longitude, and the
// greatest moment of lunar eclipses. Astronomy Engine puts phases about 35 seconds late; the table
// matches Google's and USNO's minutes.
import table from "./tables/instants.json" with { type: "json" };

export type Quarter = 0 | 1 | 2 | 3;
export const QUARTERS = ["New Moon", "First Quarter", "Full Moon", "Last Quarter"] as const;

/** 0 March equinox, 2 June solstice, 4 September equinox, 6 December solstice; odd ones are the cross-quarters between. */
export type Octant = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface Instant<K> {
  at: number;
  kind: K;
}

type Row = [number, number];

function between<K>(rows: Row[], start: number, stop: number): Instant<K>[] {
  // First row at or after start, by binary search
  let lo = 0;
  let hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid]![0] < start) lo = mid + 1;
    else hi = mid;
  }
  const out: Instant<K>[] = [];
  for (let i = lo; i < rows.length && rows[i]![0] < stop; i++)
    out.push({ at: rows[i]![0], kind: rows[i]![1] as K });
  return out;
}

const phases = table.phases.events as Row[];
const octants = table.octants.events as Row[];
const eclipses = table.lunarEclipses.events as Row[];

export const RANGE = { start: phases[0]![0], stop: phases[phases.length - 1]![0] };

/** Principal moon phases in [start, stop). */
export function phasesBetween(start: number, stop: number): Instant<Quarter>[] {
  return between(phases, start, stop);
}

/** Equinoxes, solstices and cross-quarter days in [start, stop). */
export function octantsBetween(start: number, stop: number): Instant<Octant>[] {
  return between(octants, start, stop);
}

/** Greatest moment of each partial (1) or total (2) lunar eclipse in [start, stop). */
export function lunarEclipsePeaks(start: number, stop: number): Instant<1 | 2>[] {
  return between(eclipses, start, stop);
}

/** The phase before and after a moment. */
export function phaseAround(at: number): { previous: Instant<Quarter>; next: Instant<Quarter> } {
  const window = phasesBetween(at - 10 * 86400, at + 10 * 86400);
  const next = window.find((p) => p.at > at);
  const previous = [...window].reverse().find((p) => p.at <= at);
  if (!next || !previous) throw new RangeError(`no moon phases around ${at} in the table`);
  return { previous, next };
}
