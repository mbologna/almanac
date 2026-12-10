// A date's solar day: the one whose transit (solar noon) is nearest the date's local noon, from
// the solar midnight before it to the one after. Every sunrise, sunset and twilight belongs to
// exactly one solar day, even where they cross local midnight (Reykjavik's midsummer sunset at
// 00:04 is the Jun 21 day's) or where a time zone sits far from solar time.
import { Body, DAY, HOUR, transit } from "./astro.ts";
import { observerOf, placeKey, type Place } from "./place.ts";

export interface SolarDay {
  date: Temporal.PlainDate;
  /** Local noon of the date, Unix seconds. */
  localNoon: number;
  /** Seconds east of UTC in force at local noon. */
  offset: number;
  /** The sun's transit, Unix seconds. */
  noon: number;
  /** The solar midnights around it, halfway to the neighbouring transits. */
  start: number;
  end: number;
}

const transits = new Map<string, Map<number, number>>();

/** The transit nearest a moment within about six hours (the equation of time keeps it within 17 minutes of mean noon). */
function transitNear(place: Place, around: number): number {
  const key = placeKey(place);
  let cache = transits.get(key);
  if (!cache) {
    cache = new Map();
    transits.set(key, cache);
  }
  const slot = Math.round(around / HOUR);
  let t = cache.get(slot);
  if (t === undefined) {
    t = transit(Body.Sun, observerOf(place), 0, around - 6 * HOUR);
    cache.set(slot, t);
  }
  return t;
}

export function localNoon(date: Temporal.PlainDate, zone: string): Temporal.ZonedDateTime {
  return date.toZonedDateTime({ timeZone: zone, plainTime: Temporal.PlainTime.from("12:00") });
}

export function solarDay(place: Place, date: Temporal.PlainDate): SolarDay {
  const noonZ = localNoon(date, place.zone);
  const localNoonUnix = noonZ.epochMilliseconds / 1000;
  // Mean solar noon advances exactly a day a day, unlike the transit, which the equation of time
  // moves by up to 16 minutes: the mean noon nearest local noon picks the day, the transit near it
  // is that day's. A tie goes to the earlier (DST only ever moves local noon earlier).
  const meanNoonOfDay = DAY / 2 - place.lon * 240;
  const target = meanNoonOfDay + Math.ceil((localNoonUnix - meanNoonOfDay) / DAY - 0.5) * DAY;
  const noon = transitNear(place, target);
  const previous = transitNear(place, target - DAY);
  const next = transitNear(place, target + DAY);
  return {
    date,
    localNoon: localNoonUnix,
    offset: noonZ.offsetNanoseconds / 1e9,
    noon,
    start: (previous + noon) / 2,
    end: (noon + next) / 2,
  };
}
