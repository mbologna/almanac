// The sun's bands of a solar day: each twilight and photographers' hour runs between two angles of
// the sun, rising in the morning and sinking in the evening. Where the sun never crosses one of the
// angles (white nights, polar twilight), solar midnight or noon stands in for it, as in
// sunrise-sunset-calendar, so a band that does happen is never lost.
import { Body, position } from "../sky/astro.ts";
import { observerOf, type Place } from "../sky/place.ts";
import { ANGLES, type Angle, type SunDay } from "../sky/sun.ts";

export interface Span {
  from: number;
  to: number;
}

/** An edge of a band: one of the sun's angles, or the horizon (sunrise and sunset by the rise/set rule). */
export type Edge = Angle | "horizon";

/** The horizon's height for the "is the sun above it" checks (the rise/set rule at sea level). */
const HORIZON = -0.833;

const height = (edge: Edge) => (edge === "horizon" ? HORIZON : ANGLES[edge]);

function rising(sun: SunDay, edge: Edge): number | null {
  return edge === "horizon" ? sun.sunrise : sun.angles[edge].begin;
}

function sinking(sun: SunDay, edge: Edge): number | null {
  return edge === "horizon" ? sun.sunset : sun.angles[edge].end;
}

function altitude(place: Place, at: number): number {
  return position(Body.Sun, observerOf(place), at, null).altitude;
}

/** The morning band from `low` to `high`: the sun climbing between the two angles. */
export function morningBand(place: Place, sun: SunDay, low: Edge, high: Edge): Span | null {
  const { start, noon } = sun.day;
  let from = rising(sun, low);
  let to = rising(sun, high);
  if (from === null) from = altitude(place, start) > height(low) ? start : null;
  if (to === null) to = altitude(place, noon) < height(high) ? noon : null;
  if (from === null || to === null || to <= from) return null;
  if (altitude(place, noon) < height(low)) return null;
  return { from, to };
}

/** The evening band from `high` to `low`: the sun sinking between the two angles. */
export function eveningBand(place: Place, sun: SunDay, high: Edge, low: Edge): Span | null {
  const { noon, end } = sun.day;
  let from = sinking(sun, high);
  let to = sinking(sun, low);
  if (from === null) from = altitude(place, noon) < height(high) ? noon : null;
  if (to === null) to = altitude(place, end) > height(low) ? end : null;
  if (from === null || to === null || to <= from) return null;
  if (altitude(place, noon) < height(low)) return null;
  return { from, to };
}

/** The bands of each twilight and photo kind, by the angles that bound them. */
export const BANDS = {
  "astro-dawn": ["morning", "astro", "nautical"],
  "nautical-dawn": ["morning", "nautical", "civil"],
  "civil-dawn": ["morning", "civil", "horizon"],
  "blue-morning": ["morning", "civil", "blue"],
  "golden-morning": ["morning", "blue", "golden"],
  "golden-evening": ["evening", "golden", "blue"],
  "blue-evening": ["evening", "blue", "civil"],
  "civil-dusk": ["evening", "horizon", "civil"],
  "nautical-dusk": ["evening", "civil", "nautical"],
  "astro-dusk": ["evening", "nautical", "astro"],
} as const satisfies Record<string, readonly ["morning" | "evening", Edge, Edge]>;

export type BandKind = keyof typeof BANDS;

export function band(place: Place, sun: SunDay, kind: BandKind): Span | null {
  const [half, a, b] = BANDS[kind];
  return half === "morning" ? morningBand(place, sun, a, b) : eveningBand(place, sun, a, b);
}
