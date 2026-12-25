// Where a day or a night sits in its year: the year's shortest and longest, the next of them ahead
// (the turn the days are heading for), the date on the other side of the solstice that's as long,
// and a track of the length between the year's extremes.
import { placeKey, type Place } from "../sky/place.ts";
import { sunSpan } from "../sky/sun.ts";

export type Span = "day" | "night";

interface Year {
  dates: Temporal.PlainDate[];
  /** Seconds of daylight, and of the night that follows each date (sunset to the next sunrise). */
  day: number[];
  night: (number | null)[];
  /** The sun stays up or down a whole day somewhere in the year: no dated extremes then. */
  polar: boolean;
}

export interface Extreme {
  date: Temporal.PlainDate;
  length: number;
}

const years = new Map<string, Year>();

function yearOf(place: Place, year: number): Year {
  const key = `${placeKey(place)}@${year}`;
  const hit = years.get(key);
  if (hit) return hit;
  const dates: Temporal.PlainDate[] = [];
  for (let d = Temporal.PlainDate.from({ year, month: 1, day: 1 }); d.year === year; d = d.add({ days: 1 }))
    dates.push(d);
  const suns = dates.map((d) => sunSpan(place, d));
  const after = sunSpan(place, dates.at(-1)!.add({ days: 1 }));
  const y: Year = {
    dates,
    day: suns.map((s) => s.daylight),
    night: suns.map((s, i) => {
      const next = suns[i + 1] ?? after;
      return s.sunset === null || next.sunrise === null ? null : next.sunrise - s.sunset;
    }),
    polar: suns.some((s) => s.polar !== null),
  };
  years.set(key, y);
  return y;
}

function lengths(y: Year, span: Span): number[] | null {
  const values = span === "day" ? y.day : y.night;
  return values.some((v) => v === null) ? null : (values as number[]);
}

/** The year's shortest and longest, the first date of each; null in a polar year. */
export function extremes(place: Place, year: number, span: Span): { min: Extreme; max: Extreme } | null {
  const y = yearOf(place, year);
  const values = lengths(y, span);
  if (y.polar || !values) return null;
  let min = 0;
  let max = 0;
  values.forEach((v, i) => {
    if (v < values[min]!) min = i;
    if (v > values[max]!) max = i;
  });
  return {
    min: { date: y.dates[min]!, length: values[min]! },
    max: { date: y.dates[max]!, length: values[max]! },
  };
}

/** The year's shortest and longest lengths, polar years included (for the track). */
export function bounds(place: Place, year: number, span: Span): [number, number] | null {
  const y = yearOf(place, year);
  const values = (span === "day" ? y.day : y.night).filter((v): v is number => v !== null);
  return values.length ? [Math.min(...values), Math.max(...values)] : null;
}

/** The length of a date's daylight, or of the night after it. */
export function lengthOn(place: Place, date: Temporal.PlainDate, span: Span): number | null {
  const y = yearOf(place, date.year);
  const i = date.dayOfYear - 1;
  return span === "day" ? y.day[i]! : y.night[i]!;
}

/** The next shortest or longest from a date on (the date itself included), and how many days away. */
export function nextTurn(
  place: Place,
  date: Temporal.PlainDate,
  span: Span,
): { kind: "shortest" | "longest"; date: Temporal.PlainDate; length: number; days: number } | null {
  const turns = [date.year, date.year + 1].flatMap((year) => {
    const e = extremes(place, year, span);
    return e
      ? [
          { kind: "shortest" as const, ...e.min },
          { kind: "longest" as const, ...e.max },
        ]
      : [];
  });
  const ahead = turns
    .filter((t) => Temporal.PlainDate.compare(t.date, date) >= 0)
    .sort((a, b) => Temporal.PlainDate.compare(a.date, b.date))[0];
  return ahead ? { ...ahead, days: date.until(ahead.date).days } : null;
}

/** The date on the other side of the nearest turn as long as the date, if any (the closest day):
 * Dec 12's daylight comes back around Dec 30. None within a few days of the turn, or in polar years. */
export function mirror(place: Place, date: Temporal.PlainDate, span: Span): Temporal.PlainDate | null {
  const length = lengthOn(place, date, span);
  if (length === null) return null;
  const turns = [date.year - 1, date.year, date.year + 1].flatMap((year) => {
    const e = extremes(place, year, span);
    return e ? [e.min.date, e.max.date] : [];
  });
  if (!turns.length) return null;
  const turn = turns.sort((a, b) => Math.abs(date.until(a).days) - Math.abs(date.until(b).days))[0]!;
  const away = date.until(turn).days;
  if (Math.abs(away) <= 3) return null;
  // The mirror sits about as far past the turn as the date sits before it; look around there
  const guess = turn.add({ days: away });
  let best: Temporal.PlainDate | null = null;
  let bestDiff = Infinity;
  for (let k = -10; k <= 10; k++) {
    const d = guess.add({ days: k });
    if (Math.sign(turn.until(d).days) !== Math.sign(away)) continue;
    const other = lengthOn(place, d, span);
    if (other === null) continue;
    const diff = Math.abs(other - length);
    if (diff < bestDiff) {
      best = d;
      bestDiff = diff;
    }
  }
  if (!best) return null;
  // The closest day counts while it's within half a day's change: away from the turn daylight moves
  // by minutes a day, so no date may match to the minute
  const next = lengthOn(place, best.add({ days: 1 }), span);
  const step = next === null ? 0 : Math.abs(next - lengthOn(place, best, span)!);
  return bestDiff <= Math.max(30, step / 2 + 1) ? best : null;
}

/** "●–––––––––": the length between the year's shortest (left) and longest (right), ten cells. */
export function track(length: number, min: number, max: number): string {
  const cell = max > min ? Math.min(9, Math.max(0, Math.round(((length - min) / (max - min)) * 9))) : 0;
  return `${"–".repeat(cell)}●${"–".repeat(9 - cell)}`;
}

/** Whole percentages of the day and the night that add up to 100. */
export function shares(daylight: number, total = 86400): [number, number] {
  const day = Math.round((daylight / total) * 100);
  return [day, 100 - day];
}
