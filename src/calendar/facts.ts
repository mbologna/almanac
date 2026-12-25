// Days worth an all-day event because something changes that day: sunrises or sunsets turning, 12
// hours of daylight, polar day and night, nights that stop or start getting fully dark, the
// meteorological seasons. The rules are sunrise-sunset-calendar's (year.py), unchanged, so the dates
// match its recorded feeds; "twilight all night" and the fastest change of daylight are new.
import { Body, position } from "../sky/astro.ts";
import { observerOf, placeKey, type Place } from "../sky/place.ts";
import { sunSpan, type SunSpan } from "../sky/sun.ts";

export type FactKind =
  | "sunrise_earliest"
  | "sunrise_latest"
  | "sunset_earliest"
  | "sunset_latest"
  | "twelve_hours_rising"
  | "twelve_hours_falling"
  | "midnight_sun_begins"
  | "midnight_sun_ends"
  | "polar_night_begins"
  | "polar_night_ends"
  | "white_nights_begins"
  | "white_nights_ends"
  | "twilight_all_night_begins"
  | "twilight_all_night_ends"
  | "daylight_grows_fastest"
  | "daylight_shrinks_fastest"
  | "meteorological_spring"
  | "meteorological_summer"
  | "meteorological_autumn"
  | "meteorological_winter";

export interface Fact {
  kind: FactKind;
  date: Temporal.PlainDate;
  /** Turning points: how many days around it stay within a minute of it. */
  stable?: number;
  /** Polar and twilight periods: how many days they last. */
  days?: number;
  /** Fastest change: seconds of daylight gained or lost that day. */
  change?: number;
}

interface YearDay {
  date: Temporal.PlainDate;
  sun: SunSpan;
  /** Sunrise and sunset as seconds after the date's midnight in the year's fixed offset, or null. */
  sunrise: number | null;
  sunset: number | null;
}

const years = new Map<string, Fact[]>();

/** The tropics: no four seasons by temperature there. */
const TROPIC = 23.44;

function yearDays(place: Place, year: number): YearDay[] {
  const first = Temporal.PlainDate.from({ year, month: 1, day: 1 });
  // One UTC offset for the whole year, so a DST change doesn't make a false earliest or latest
  const offset = sunSpan(place, first).day.offset;
  const out: YearDay[] = [];
  for (let d = first; d.year === year; d = d.add({ days: 1 })) {
    const sun = sunSpan(place, d);
    const midnight = Date.UTC(d.year, d.month - 1, d.day) / 1000 - offset;
    out.push({
      date: d,
      sun,
      sunrise: sun.sunrise === null ? null : sun.sunrise - midnight,
      sunset: sun.sunset === null ? null : sun.sunset - midnight,
    });
  }
  return out;
}

/** Runs of consecutive true flags, as [first, last] indexes; a run spanning New Year stays whole. */
export function dayRuns(flags: boolean[]): [number, number][] {
  const n = flags.length;
  if (!flags.includes(true)) return [];
  if (!flags.includes(false)) return [[0, n - 1]];
  const offset = flags.indexOf(false) + 1;
  const runs: [number, number][] = [];
  let start: number | null = null;
  for (let i = 0; i <= n; i++) {
    const idx = (offset + i) % n;
    if (i < n && flags[idx]) start ??= idx;
    else if (start !== null) {
      runs.push([start, (idx - 1 + n) % n]);
      start = null;
    }
  }
  return runs.sort((a, b) => a[0] - b[0]);
}

function localDate(at: number, zone: string): string {
  return Temporal.Instant.fromEpochMilliseconds(at * 1000)
    .toZonedDateTimeISO(zone)
    .toPlainDate()
    .toString();
}

/** All of a year's facts, by the rules of the old year.py plus the new ones. */
export function yearFacts(place: Place, year: number): Fact[] {
  const key = `${placeKey(place)}@${year}`;
  const hit = years.get(key);
  if (hit) return hit;
  const days = yearDays(place, year);
  const n = days.length;
  const facts: Fact[] = [];
  const add = (i: number, fact: Omit<Fact, "date">) => facts.push({ ...fact, date: days[i]!.date });

  // Sunrises and sunsets turning: a clock time below (or above) the 20 days before and not above
  // (or below) the 20 after, the year taken as a cycle
  for (const event of ["sunrise", "sunset"] as const) {
    const values = days.map((d) => d[event]);
    for (let i = 0; i < n; i++) {
      const window = Array.from({ length: 41 }, (_, k) => values[(i + k - 20 + n) % n]);
      if (window.some((v) => v === null || v === undefined)) continue;
      const v = values[i]!;
      const before = window.slice(0, 20) as number[];
      const after = window.slice(21) as number[];
      const isMin = v < Math.min(...before) && v <= Math.min(...after);
      const isMax = v > Math.max(...before) && v >= Math.max(...after);
      if (!isMin && !isMax) continue;
      let stable = 1;
      for (const direction of [1, -1]) {
        for (let distance = 1; distance < 60; distance++) {
          const other = values[(i + direction * distance + n) % n];
          if (other === null || other === undefined || Math.abs(other - v) > 60) break;
          stable++;
        }
      }
      add(i, { kind: `${event}_${isMin ? "earliest" : "latest"}`, stable });
    }
  }

  // 12 hours of daylight: the day nearer 12 h of each crossing
  const hours = days.map((d) => d.sun.daylight / 3600);
  for (let i = 0; i < n - 1; i++) {
    const a = hours[i]!;
    const b = hours[i + 1]!;
    if ((a - 12) * (b - 12) <= 0 && a !== b) {
      const closer = Math.abs(a - 12) <= Math.abs(b - 12) ? i : i + 1;
      add(closer, { kind: b > a ? "twelve_hours_rising" : "twelve_hours_falling" });
    }
  }

  // Polar periods. A day whose one sunrise or sunset falls on another date leaves the sun up all of
  // its date, so it counts as midnight sun.
  const o = observerOf(place);
  // The sun's lowest point in the night after each date (its evening to the next morning)
  const nightLow = days.map((d) => position(Body.Sun, o, d.sun.day.end, null).altitude);
  const sunlitAllDate = days.map((d) => {
    const { sunrise, sunset } = d.sun;
    if ((sunrise === null) === (sunset === null)) return false;
    return localDate((sunset ?? sunrise)!, place.zone) !== d.date.toString();
  });
  const periods = {
    midnight_sun: days.map((d, i) => d.sun.polar === "day" || sunlitAllDate[i]!),
    polar_night: days.map((d) => d.sun.polar === "night"),
    // Nights that never get fully dark: the sun stays above -18° all night. A night belongs to its
    // evening, so the night of Aug 22 is the one from that evening to the next morning.
    white_nights: nightLow.map((low) => low > -18),
    // New: nights that stay in civil twilight, the sun above -6° all night
    twilight_all_night: nightLow.map((low) => low > -6),
  };
  for (const [period, flags] of Object.entries(periods)) {
    for (const [first, last] of dayRuns(flags)) {
      const length = ((last - first + n) % n) + 1;
      if (length >= n) continue;
      add(first, { kind: `${period}_begins` as FactKind, days: length });
      add((last + 1) % n, { kind: `${period}_ends` as FactKind, days: length });
    }
  }

  // New: the days daylight grows and shrinks fastest (near the equinoxes, away from the poles)
  if (!periods.midnight_sun.includes(true) && !periods.polar_night.includes(true)) {
    const changes = days.map((d, i) => (i === 0 ? 0 : d.sun.daylight - days[i - 1]!.sun.daylight));
    const grow = changes.indexOf(Math.max(...changes));
    const shrink = changes.indexOf(Math.min(...changes));
    if (changes[grow]! > 0) add(grow, { kind: "daylight_grows_fastest", change: changes[grow]! });
    if (changes[shrink]! < 0) add(shrink, { kind: "daylight_shrinks_fastest", change: changes[shrink]! });
  }

  // Meteorological seasons begin on the 1st of March, June, September and December, outside the tropics
  if (Math.abs(place.lat) >= TROPIC) {
    const north = ["spring", "summer", "autumn", "winter"] as const;
    const south = ["autumn", "winter", "spring", "summer"] as const;
    days.forEach((d, i) => {
      const q = [3, 6, 9, 12].indexOf(d.date.month);
      if (d.date.day === 1 && q >= 0)
        add(i, { kind: `meteorological_${(place.lat >= 0 ? north : south)[q]!}` });
    });
  }

  facts.sort((a, b) => Temporal.PlainDate.compare(a.date, b.date));
  years.set(key, facts);
  return facts;
}

/** The facts falling on a date. */
export function factsOn(place: Place, date: Temporal.PlainDate): Fact[] {
  return yearFacts(place, date.year).filter((f) => f.date.equals(date));
}
