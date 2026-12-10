// The thin crescent either side of a new moon, as the naked eye sees it: the first evening the young
// moon shows after sunset and the last dawn the old one shows before sunrise. Visibility follows
// Yallop's q-test (B. D. Yallop, "A Method for Predicting the First Sighting of the New Crescent
// Moon", NAO Technical Note 69, HM Nautical Almanac Office, 1997), the one HMNAO publishes; only
// classes A ("easily visible") and B ("visible under perfect conditions") count as naked-eye.
import { Body, DAY, HOUR, engine as A, position, time } from "./astro.ts";
import { phasesBetween } from "./instants.ts";
import { moonEvents, moonLit } from "./moon.ts";
import { observerOf, placeKey, type Place } from "./place.ts";
import { sunDay } from "./sun.ts";
import { yallopClass } from "./visibility.ts";

export interface Crescent {
  kind: "young" | "old";
  /** Unix seconds of the related new moon. */
  newMoon: number;
  /** Local date of the evening (young) or morning (old). */
  date: Temporal.PlainDate;
  /** Sunset to moonset (young) or moonrise to sunrise (old). */
  from: number;
  to: number;
  /** The moon at Yallop's best time: q, its class, and where to look (refraction included). */
  best: { at: number; q: number; class: "A" | "B"; altitude: number; azimuth: number };
  /** Hours from the new moon to the best time, negative for the old crescent. */
  age: number;
  /** Percent of the disc lit at the best time. */
  lit: number;
}

/** Yallop's quantities at one moment: angles in degrees, parallax and width in arc minutes. */
export interface Yallop {
  /** Arc of light: the sun–moon angle at the Earth's centre. */
  arcl: number;
  /** Arc of vision: geocentric, airless altitude of the moon minus that of the sun. */
  arcv: number;
  /** Azimuth of the sun minus azimuth of the moon. */
  daz: number;
  /** The moon's horizontal parallax. */
  parallax: number;
  /** Topocentric width of the crescent. */
  width: number;
  q: number;
}

/** Evenings after (mornings before) a new moon worth testing: past them the crescent is no longer thin. */
const NIGHTS = 6;

// The Astronomical Almanac's equatorial radius, which Yallop's parallax assumes
const EARTH_RADIUS_KM = 6378.14;
const RAD = Math.PI / 180;
const ARCMIN = 60;

/** Yallop's test parameter (eq. 6.1) from the arc of vision in degrees and the crescent width in arc minutes. */
export function yallopQ(arcv: number, width: number): number {
  return (arcv - (11.8371 - 6.3226 * width + 0.7319 * width ** 2 - 0.1018 * width ** 3)) / 10;
}

/** Yallop's best time (eq. 4.1): 4/9 of the way from sunset to moonset, or from sunrise back to moonrise. */
export function bestTime(sun: number, moon: number): number {
  return (5 * sun + 4 * moon) / 9;
}

/** Geocentric direction of a body in the observer's sky, without refraction. */
function geocentric(body: Body, place: Place, t: ReturnType<typeof time>) {
  const vector = A.GeoVector(body, t, true);
  const equator = A.EquatorFromVector(A.RotateVector(A.Rotation_EQJ_EQD(t), vector));
  return { vector, horizon: A.Horizon(t, observerOf(place), equator.ra, equator.dec) };
}

/** Yallop's ARCL, ARCV, DAZ, parallax, topocentric width W' and q at a moment (section 2, eqs. 3.8–3.10, 6.1). */
export function yallop(place: Place, at: number): Yallop {
  const t = time(at);
  const sun = geocentric(Body.Sun, place, t);
  const moon = geocentric(Body.Moon, place, t);
  const arcl = A.AngleBetween(sun.vector, moon.vector);
  const arcv = moon.horizon.altitude - sun.horizon.altitude;
  const daz = sun.horizon.azimuth - moon.horizon.azimuth;
  const parallaxRad = Math.asin(EARTH_RADIUS_KM / (moon.vector.Length() * A.KM_PER_AU));
  const semiDiameter = 0.27245 * parallaxRad * ARCMIN * (180 / Math.PI);
  // The disc looks larger the higher the moon stands, as the observer is then nearer to it
  const topocentric = semiDiameter * (1 + Math.sin(moon.horizon.altitude * RAD) * Math.sin(parallaxRad));
  const width = topocentric * (1 - Math.cos(arcl * RAD));
  return {
    arcl,
    arcv,
    daz: ((daz + 540) % 360) - 180,
    parallax: (parallaxRad / RAD) * ARCMIN,
    width,
    q: yallopQ(arcv, width),
  };
}

function plainDate(at: number, zone: string): Temporal.PlainDate {
  return Temporal.Instant.fromEpochMilliseconds(at * 1000)
    .toZonedDateTimeISO(zone)
    .toPlainDate();
}

function sighting(
  place: Place,
  kind: Crescent["kind"],
  newMoon: number,
  date: Temporal.PlainDate,
  sun: number,
  moon: number,
): Crescent | null {
  const at = bestTime(sun, moon);
  const { q } = yallop(place, at);
  const grade = yallopClass(q);
  if (grade !== "A" && grade !== "B") return null;
  const { altitude, azimuth } = position(Body.Moon, observerOf(place), at);
  return {
    kind,
    newMoon,
    date,
    from: Math.min(sun, moon),
    to: Math.max(sun, moon),
    best: { at, q, class: grade, altitude, azimuth },
    age: (at - newMoon) / HOUR,
    lit: moonLit(at),
  };
}

/** The first evening after the new moon with the moon still up at sunset and a naked-eye class. */
function young(place: Place, newMoon: number): Crescent | null {
  const first = plainDate(newMoon, place.zone);
  for (let i = 0; i <= NIGHTS; i++) {
    const date = first.add({ days: i });
    const sunset = sunDay(place, date).sunset;
    if (sunset === null || sunset <= newMoon) continue;
    const [next] = moonEvents(place, sunset, sunset + DAY);
    if (next?.kind !== "set") continue;
    const found = sighting(place, "young", newMoon, date, sunset, next.at);
    if (found) return found;
  }
  return null;
}

/** The last morning before the new moon with the moon already up at sunrise and a naked-eye class. */
function old(place: Place, newMoon: number): Crescent | null {
  const last = plainDate(newMoon, place.zone);
  for (let i = 0; i <= NIGHTS; i++) {
    const date = last.subtract({ days: i });
    const sunrise = sunDay(place, date).sunrise;
    if (sunrise === null || sunrise >= newMoon) continue;
    const previous = moonEvents(place, sunrise - DAY, sunrise).at(-1);
    if (previous?.kind !== "rise") continue;
    const found = sighting(place, "old", newMoon, date, sunrise, previous.at);
    if (found) return found;
  }
  return null;
}

const cache = new Map<string, Crescent[]>();

function around(place: Place, newMoon: number): Crescent[] {
  const key = `${placeKey(place)}@${newMoon}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = [old(place, newMoon), young(place, newMoon)].filter((c) => c !== null);
    cache.set(key, hit);
  }
  return hit;
}

/** The old and young crescents a place can see by eye whose period starts in [start, stop), in time order. */
export function crescents(place: Place, start: number, stop: number): Crescent[] {
  const margin = (NIGHTS + 2) * DAY;
  return phasesBetween(start - margin, stop + margin)
    .filter((p) => p.kind === 0)
    .flatMap((p) => around(place, p.at))
    .filter((c) => c.from >= start && c.from < stop)
    .sort((a, b) => a.from - b.from);
}
