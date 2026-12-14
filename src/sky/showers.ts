// Meteor showers for a place: the peak night of each major shower, the dark hours of it with the
// radiant high enough, and how many meteors an hour someone can expect there by eye. A shower is
// kept only when that rate is worth going out for.
import { Body, MINUTE, engine, position, transit } from "./astro.ts";
import { moonLit, moonUp } from "./moon.ts";
import { observerOf, placeKey, type Place } from "./place.ts";
import { ANGLES, bisect, sunDay } from "./sun.ts";
import {
  METEOR_RATE_MINIMUM,
  RADIANT_MINIMUM_ALTITUDE,
  SKIES,
  meteorRate,
  moonlitLimit,
  type Sky,
} from "./visibility.ts";

export interface Shower {
  name: string;
  /** IAU Meteor Data Center number and code. */
  code: string;
  /** The sun's longitude at the maximum, degrees, equinox J2000.0. */
  longitude: number;
  /** Zenithal hourly rate at the maximum. */
  zhr: number;
  /** Population index: how many times more meteors each magnitude fainter brings. */
  r: number;
  /** The radiant at the maximum, degrees (right ascension, declination). */
  ra: number;
  dec: number;
  /** Activity period, MM-DD to MM-DD. */
  active: readonly [string, string];
}

/**
 * The IMO Working List of Visual Meteor Showers (Table 5), 2026 Meteor Shower Calendar, IMO
 * INFO(3-25), edited by Jürgen Rendtel, "correct according to the best information available in
 * June 2025": https://www.imo.net/files/meteor-shower/cal2026.pdf (announced at
 * https://www.imo.net/the-2026-meteor-shower-calendar-is-here/). Every shower in it with a ZHR of
 * 10 or more, plus the Draconids. The calendar gives λ☉ for equinox 2000.0; it doesn't name the
 * radiants' equinox, taken as J2000 like its other tables (they're rounded to 1° anyway).
 */
export const SHOWERS: readonly Shower[] = [
  // Peak 2026 Jan 3 near 21h UT, at full moon
  {
    name: "Quadrantids",
    code: "010 QUA",
    longitude: 283.15,
    zhr: 80,
    r: 2.1,
    ra: 230,
    dec: 49,
    active: ["12-28", "01-12"],
  },
  // ZHR 18 "can be variable, up to 90"; recent peaks between λ☉ 32.2° and 32.5°
  {
    name: "Lyrids",
    code: "006 LYR",
    longitude: 32.32,
    zhr: 18,
    r: 2.1,
    ra: 271,
    dec: 34,
    active: ["04-14", "04-30"],
  },
  {
    name: "Eta Aquariids",
    code: "031 ETA",
    longitude: 45.5,
    zhr: 50,
    r: 2.4,
    ra: 338,
    dec: -1,
    active: ["04-19", "05-28"],
  },
  // A daytime shower: its radiant is about 30° from the sun, so it never stands 20° up in a dark
  // sky and the naked-eye rule leaves it out; listed because Table 5 gives it a ZHR of 30
  {
    name: "Daytime Arietids",
    code: "171 ARI",
    longitude: 76.7,
    zhr: 30,
    r: 2.8,
    ra: 43,
    dec: 24,
    active: ["05-14", "06-24"],
  },
  {
    name: "Southern Delta Aquariids",
    code: "005 SDA",
    longitude: 128,
    zhr: 25,
    r: 2.5,
    ra: 340,
    dec: -16,
    active: ["07-12", "08-23"],
  },
  // The node at λ☉ 140.0°–140.1°; the broad maximum has varied between 139.8° and 140.3°
  {
    name: "Perseids",
    code: "007 PER",
    longitude: 140.0,
    zhr: 100,
    r: 2.2,
    ra: 48,
    dec: 58,
    active: ["07-17", "08-24"],
  },
  // ZHR "5 (?)": storms in 1933 and 1946, outbursts in 2011 and 2018, none predicted for 2026,
  // so the usual rate never reaches the naked-eye minimum. Table 5's radiant (the text says
  // 263°, +56°)
  {
    name: "Draconids",
    code: "009 DRA",
    longitude: 195.4,
    zhr: 5,
    r: 2.6,
    ra: 262,
    dec: 54,
    active: ["10-06", "10-10"],
  },
  // ZHR "20+": 14–31 in 1984–2001, 40–70 in 2006–2009, 20–30 in 2012–2020
  {
    name: "Orionids",
    code: "008 ORI",
    longitude: 208,
    zhr: 20,
    r: 2.5,
    ra: 95,
    dec: 16,
    active: ["10-02", "11-07"],
  },
  {
    name: "Leonids",
    code: "013 LEO",
    longitude: 235.27,
    zhr: 15,
    r: 2.5,
    ra: 152,
    dec: 22,
    active: ["11-06", "11-30"],
  },
  // λ☉ 255° is "a reference date for the radiant only, not necessarily a true maximum": a poorly
  // studied complex of southern showers with ZHR ≈ 10
  {
    name: "Puppid-Velids",
    code: "301 PUP",
    longitude: 255,
    zhr: 10,
    r: 2.9,
    ra: 123,
    dec: -45,
    active: ["12-01", "12-15"],
  },
  {
    name: "Geminids",
    code: "004 GEM",
    longitude: 262.2,
    zhr: 150,
    r: 2.6,
    ra: 112,
    dec: 33,
    active: ["12-04", "12-20"],
  },
  {
    name: "Ursids",
    code: "015 URS",
    longitude: 270.7,
    zhr: 10,
    r: 2.8,
    ra: 217,
    dec: 76,
    active: ["12-17", "12-26"],
  },
];

/** A shower's peak night at a place, where it shows at least the naked-eye minimum of meteors an hour. */
export interface ShowerNight {
  name: string;
  /** Unix seconds of the sun at the shower's peak longitude. */
  peak: number;
  /** Local evening date of the peak night. */
  date: Temporal.PlainDate;
  /** The dark part of that night with the radiant at least 20° up. */
  from: number;
  to: number;
  best: { at: number; rate: number; radiantAltitude: number; radiantAzimuth: number };
  /** Percent of the moon lit at `best.at`. */
  moonLit: number;
  /** Whether the moon is up at `best.at`. */
  moonUp: boolean;
}

/** How often the radiant's height and the moon are sampled across a night. */
const STEP = 10 * MINUTE;

/** IMO gives λ☉ for the equinox J2000.0; Astronomy Engine's sun longitude is of date, which
 * precession moves 1.3970° a century ahead. */
const PRECESSION = 1.397;

const peaks = new Map<string, number>();

/** When the sun reaches the shower's longitude in a year (UTC), Unix seconds. */
export function showerPeak(shower: Shower, year: number): number {
  const key = `${shower.code}@${year}`;
  const hit = peaks.get(key);
  if (hit !== undefined) return hit;
  const ofDate = (centuries: number) => (shower.longitude + PRECESSION * centuries) % 360;
  const start = new Date(Date.UTC(year, 0, 1));
  const first = engine.SearchSunLongitude(ofDate((year - 2000) / 100), start, 366)!;
  // Again with the precession at the found moment (about 20 minutes later by December)
  const t = engine.SearchSunLongitude(ofDate(first.tt / 36525), first.AddDays(-1), 2)!;
  const peak = t.date.getTime() / 1000;
  peaks.set(key, peak);
  return peak;
}

/** The local night (evening date) whose solar midnight is nearest a moment. */
function nightNearest(place: Place, at: number): Temporal.PlainDate {
  const local = Temporal.Instant.fromEpochMilliseconds(at * 1000)
    .toZonedDateTimeISO(place.zone)
    .toPlainDate();
  const [a, b] = [local.subtract({ days: 1 }), local];
  return Math.abs(sunDay(place, a).day.end - at) <= Math.abs(sunDay(place, b).day.end - at) ? a : b;
}

/** Astronomical dusk to dawn of the night after `date`; nautical where it never gets fully dark. */
function darkWindow(place: Place, date: Temporal.PlainDate): [number, number] | null {
  const today = sunDay(place, date);
  const tomorrow = sunDay(place, date.add({ days: 1 }));
  for (const angle of ["astro", "nautical"] as const) {
    const evening = today.angles[angle].end;
    const morning = tomorrow.angles[angle].begin;
    if (evening !== null && morning !== null) return [evening, morning];
    // Polar night: the sun stays below the angle, dark from noon to noon
    const midnight = position(Body.Sun, observerOf(place), today.day.end, null).altitude;
    if (midnight < ANGLES[angle]) return [evening ?? today.day.noon, morning ?? tomorrow.day.noon];
  }
  return null;
}

/** The parts of [from, to] with the radiant (Star2) at least RADIANT_MINIMUM_ALTITUDE up. */
function radiantUp(place: Place, from: number, to: number): [number, number][] {
  const o = observerOf(place);
  const f = (t: number) => position(Body.Star2, o, t).altitude - RADIANT_MINIMUM_ALTITUDE;
  const out: [number, number][] = [];
  let start = f(from) >= 0 ? from : null;
  let previous = from;
  for (let t = Math.min(from + STEP, to); ; t = Math.min(t + STEP, to)) {
    const up = f(t) >= 0;
    if (up && start === null) start = bisect(f, previous, t) ?? t;
    if (!up && start !== null) {
      out.push([start, bisect(f, previous, t) ?? previous]);
      start = null;
    }
    if (t >= to) break;
    previous = t;
  }
  if (start !== null) out.push([start, to]);
  return out;
}

/** Share of [from, to] with the moon up. */
function moonUpShare(place: Place, from: number, to: number): number {
  const n = Math.max(1, Math.round((to - from) / STEP));
  let up = 0;
  for (let i = 0; i <= n; i++) if (moonUp(place, from + ((to - from) * i) / n)) up++;
  return up / (n + 1);
}

/** The sky-independent part of a peak night: the window, the radiant at its highest, the moon. */
interface Sighting {
  shower: Shower;
  peak: number;
  date: Temporal.PlainDate;
  from: number;
  to: number;
  at: number;
  altitude: number;
  azimuth: number;
  moonLit: number;
  moonShare: number;
}

/** Visible hourly rate under a sky, the moon lowering the limit by its brightness and time up. */
function rate(s: Sighting, sky: Sky): number {
  const limit = moonlitLimit(SKIES[sky], s.moonLit, s.moonShare);
  return meteorRate(s.shower.zhr, s.shower.r, limit, s.altitude);
}

function sighting(place: Place, shower: Shower, peak: number): Sighting | null {
  const date = nightNearest(place, peak);
  const dark = darkWindow(place, date);
  if (!dark) return null;
  const o = observerOf(place);
  // Star2: Star1 belongs to another module
  engine.DefineStar(Body.Star2, shower.ra / 15, shower.dec, 1000);
  let best: Sighting | null = null;
  for (const [from, to] of radiantUp(place, dark[0], dark[1])) {
    const culmination = transit(Body.Star2, o, 0, from);
    const at = [from, to, culmination]
      .filter((t) => t >= from && t <= to)
      .map((t) => ({ t, ...position(Body.Star2, o, t) }))
      .reduce((a, b) => (b.altitude > a.altitude ? b : a));
    const s: Sighting = {
      shower,
      peak,
      date,
      from,
      to,
      at: at.t,
      altitude: at.altitude,
      azimuth: at.azimuth,
      moonLit: moonLit(at.t),
      moonShare: moonUpShare(place, from, to),
    };
    // The sky's limit multiplies every window's rate alike, so any sky picks the same one
    if (!best || rate(s, "dark") > rate(best, "dark")) best = s;
  }
  return best;
}

const sightings = new Map<string, Sighting[]>();

function sightingsOf(place: Place, year: number): Sighting[] {
  const key = `${placeKey(place)}@${year}`;
  let hit = sightings.get(key);
  if (!hit) {
    hit = [];
    for (const shower of SHOWERS) {
      const s = sighting(place, shower, showerPeak(shower, year));
      if (s) hit.push(s);
    }
    hit.sort((a, b) => a.peak - b.peak);
    sightings.set(key, hit);
  }
  return hit;
}

/** The peak nights in [start, stop) of the showers a place can see at least the naked-eye minimum of, by peak. */
export function showerNights(
  place: Place,
  start: number,
  stop: number,
  sky: Sky,
  /** Meteors an hour below which a night is left out; tests lower it to see the formula at work. */
  minimum = METEOR_RATE_MINIMUM,
): ShowerNight[] {
  const out: ShowerNight[] = [];
  const first = new Date(start * 1000).getUTCFullYear();
  const last = new Date(stop * 1000).getUTCFullYear();
  for (let year = first; year <= last; year++) {
    for (const s of sightingsOf(place, year)) {
      if (s.peak < start || s.peak >= stop) continue;
      const r = rate(s, sky);
      if (r < minimum) continue;
      out.push({
        name: s.shower.name,
        peak: s.peak,
        date: s.date,
        from: s.from,
        to: s.to,
        best: { at: s.at, rate: r, radiantAltitude: s.altitude, radiantAzimuth: s.azimuth },
        moonLit: s.moonLit,
        moonUp: moonUp(place, s.at),
      });
    }
  }
  return out;
}
