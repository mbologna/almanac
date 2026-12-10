// The one place almanac talks to Astronomy Engine. Everything above this file works in Unix
// seconds and degrees; conversions to the engine's AstroTime happen here.
import * as A from "astronomy-engine";

export { Body } from "astronomy-engine";

export const MINUTE = 60;
export const HOUR = 3600;
export const DAY = 86400;

export function time(unix: number): A.AstroTime {
  return A.MakeTime(new Date(unix * 1000));
}

export function unix(t: A.AstroTime): number {
  return t.date.getTime() / 1000;
}

/** A time to the nearest minute, as calendars and almanacs show it (USNO and Google round too). */
export function toMinute(seconds: number): number {
  return Math.round(seconds / MINUTE) * MINUTE;
}

export interface Position {
  /** Degrees above the horizon (negative below), with or without refraction as asked. */
  altitude: number;
  /** Degrees clockwise from north. */
  azimuth: number;
}

/** Where a body stands in the sky of an observer: topocentric, apparent, of date. */
export function position(
  body: A.Body,
  observer: A.Observer,
  at: number,
  refraction: "normal" | null = "normal",
): Position {
  const t = time(at);
  const equator = A.Equator(body, t, observer, true, true);
  const horizon = A.Horizon(t, observer, equator.ra, equator.dec, refraction ?? undefined);
  return { altitude: horizon.altitude, azimuth: horizon.azimuth };
}

/** The next time the body's top edge crosses the horizon, refraction and the observer's height included. */
export function riseSet(
  body: A.Body,
  observer: A.Observer,
  direction: 1 | -1,
  from: number,
  limitDays: number,
  metersAboveGround: number,
): number | null {
  const t = A.SearchRiseSet(body, observer, direction, time(from), limitDays, metersAboveGround);
  return t ? unix(t) : null;
}

/** The next time the body's centre crosses an altitude, without refraction (the twilight rule). */
export function crossing(
  body: A.Body,
  observer: A.Observer,
  direction: 1 | -1,
  from: number,
  limitDays: number,
  altitude: number,
): number | null {
  const t = A.SearchAltitude(body, observer, direction, time(from), limitDays, altitude);
  return t ? unix(t) : null;
}

/** The next time the body crosses the meridian (hour angle 0) or the antimeridian (12). */
export function transit(body: A.Body, observer: A.Observer, hourAngle: 0 | 12, from: number): number {
  return unix(A.SearchHourAngle(body, observer, hourAngle, time(from)).time);
}

/** Illuminated fraction of the moon or a planet, 0 to 1, and its visual magnitude. */
export function illumination(body: A.Body, at: number): { fraction: number; magnitude: number } {
  const info = A.Illumination(body, time(at));
  return { fraction: info.phase_fraction, magnitude: info.mag };
}

/** The moon's phase angle: 0 new, 90 first quarter, 180 full, 270 last quarter. */
export function moonPhaseAngle(at: number): number {
  return A.MoonPhase(time(at));
}

/** The moon's distance from the Earth's centre, in kilometres. */
export function moonDistance(at: number): number {
  return A.GeoMoon(time(at)).Length() * A.KM_PER_AU;
}

export function observer(lat: number, lon: number, elev: number): A.Observer {
  // The ground is at sea level and the observer `elev` metres above it, which is how
  // Astronomy Engine lowers the horizon for a height (its atmosphere-based dip).
  return new A.Observer(lat, lon, elev);
}

export const engine = A;
