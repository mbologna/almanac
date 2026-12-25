// Thresholds people notice: the first sunset after 17:00, the first sunrise before 07:00, 10 hours
// of daylight again. Each whole hour, both ways, on the clock as it is shown (to the minute, local
// time with daylight saving), noting when a clock change is what pushed it across.
import { toMinute } from "../sky/astro.ts";
import { placeKey, type Place } from "../sky/place.ts";
import { sunSpan } from "../sky/sun.ts";
import { clockChanges } from "./clocks.ts";

export type MilestoneKind =
  "sunset_after" | "sunset_before" | "sunrise_before" | "sunrise_after" | "daylight_over" | "daylight_under";

export interface Milestone {
  kind: MilestoneKind;
  date: Temporal.PlainDate;
  /** The whole hour crossed: a clock hour (17 for 17:00) or hours of daylight (10). */
  hour: number;
  /** The last date it was on this side before (null when not within a year). */
  since: Temporal.PlainDate | null;
  /** A clock change on this date pushed it across. */
  clockChange: boolean;
}

interface Day {
  date: Temporal.PlainDate;
  /** Minutes after local midnight, as the clock shows them, or null. */
  sunrise: number | null;
  sunset: number | null;
  /** Whole minutes of daylight, or null in polar day or night. */
  daylight: number | null;
}

function clockMinutes(at: number | null, zone: string): number | null {
  if (at === null) return null;
  const t = Temporal.Instant.fromEpochMilliseconds(toMinute(at) * 1000).toZonedDateTimeISO(zone);
  return t.hour * 60 + t.minute;
}

const cache = new Map<string, Milestone[]>();

/** Milestones from `first` to `last` (inclusive). */
export function milestones(place: Place, first: Temporal.PlainDate, last: Temporal.PlainDate): Milestone[] {
  const key = `${placeKey(place)}@${first}..${last}`;
  const hit = cache.get(key);
  if (hit) return hit;

  // A year before the first date, so "since" can name the last time
  const from = first.subtract({ days: 366 });
  const days: Day[] = [];
  for (let d = from; Temporal.PlainDate.compare(d, last) <= 0; d = d.add({ days: 1 })) {
    const sun = sunSpan(place, d);
    days.push({
      date: d,
      sunrise: clockMinutes(sun.sunrise, place.zone),
      sunset: clockMinutes(sun.sunset, place.zone),
      daylight:
        sun.polar || sun.sunrise === null || sun.sunset === null ? null : Math.round(sun.daylight / 60),
    });
  }
  const changes = new Set(
    clockChanges(place.zone, sunSpan(place, from).day.start, sunSpan(place, last).day.end).map((c) =>
      c.date.toString(),
    ),
  );

  const out: Milestone[] = [];
  // For each kind: the series, the unit of an hour in it, and which way counts as "after"/"over"
  const series: [keyof Day & ("sunrise" | "sunset" | "daylight"), MilestoneKind, MilestoneKind][] = [
    ["sunset", "sunset_after", "sunset_before"],
    ["sunrise", "sunrise_after", "sunrise_before"],
    ["daylight", "daylight_over", "daylight_under"],
  ];
  for (const [field, up, down] of series) {
    // The last date each hour was crossed in each direction, to say "since"
    const lastAbove = new Map<number, Temporal.PlainDate>();
    const lastBelow = new Map<number, Temporal.PlainDate>();
    for (let i = 1; i < days.length; i++) {
      const a = days[i - 1]![field];
      const b = days[i]![field];
      if (a === null || b === null) continue;
      const date = days[i]!.date;
      // Upward: yesterday at or before h:00, today after it
      for (let h = Math.ceil(a / 60); h * 60 < b; h++) {
        if (Temporal.PlainDate.compare(date, first) >= 0)
          out.push({
            kind: up,
            date,
            hour: h,
            since: lastAbove.get(h) ?? null,
            clockChange: changes.has(date.toString()),
          });
        lastBelow.set(h, days[i - 1]!.date);
      }
      // Downward: yesterday at or after h:00, today before it
      for (let h = Math.floor(a / 60); h * 60 > b; h--) {
        if (Temporal.PlainDate.compare(date, first) >= 0)
          out.push({
            kind: down,
            date,
            hour: h,
            since: lastBelow.get(h) ?? null,
            clockChange: changes.has(date.toString()),
          });
        lastAbove.set(h, days[i - 1]!.date);
      }
    }
  }
  out.sort((a, b) => Temporal.PlainDate.compare(a.date, b.date));
  cache.set(key, out);
  return out;
}
