// The moon for a place: when it rises and sets, how it looks (phase, emoji mirrored south of the
// equator, illumination) and how far away it is.
import { Body, DAY, illumination, moonDistance, moonPhaseAngle, position, riseSet } from "./astro.ts";
import { observerOf, placeKey, type Place } from "./place.ts";

export interface MoonEvent {
  kind: "rise" | "set";
  at: number;
}

const EMOJI_NORTH = ["🌑", "🌒", "🌓", "🌔", "🌕", "🌖", "🌗", "🌘"] as const;
// South of the equator the moon is seen upside down: the lit side swaps
const EMOJI_SOUTH = ["🌑", "🌘", "🌗", "🌖", "🌕", "🌔", "🌓", "🌒"] as const;

/** Degrees either side of a principal phase that still look like it (about 15 hours). */
const PRINCIPAL = 7.5;

/** The emoji that shows how the moon looks at a moment, from the place's hemisphere: a principal
 * phase near its moment, a crescent or gibbous moon between them. */
export function moonEmoji(at: number, lat: number): string {
  return (lat < 0 ? EMOJI_SOUTH : EMOJI_NORTH)[phaseIndex(at)]!;
}

/** Which of the eight looks the moon has: 0 new, 1 waxing crescent … 7 waning crescent. */
function phaseIndex(at: number): number {
  const angle = moonPhaseAngle(at);
  const nearest = Math.round(angle / 90) % 4;
  const fromPrincipal = Math.abs(angle - nearest * 90);
  return Math.min(fromPrincipal, 360 - fromPrincipal) <= PRINCIPAL
    ? nearest * 2
    : (Math.floor(angle / 90) * 2 + 1) % 8;
}

const PHASE_NAMES = [
  "New Moon",
  "Waxing Crescent",
  "First Quarter",
  "Waxing Gibbous",
  "Full Moon",
  "Waning Gibbous",
  "Last Quarter",
  "Waning Crescent",
] as const;

/** The name of how the moon looks: "Waxing Crescent", "Full Moon". */
export function moonPhaseName(at: number): string {
  return PHASE_NAMES[phaseIndex(at)]!;
}

/** The emoji of a principal phase (0 new … 3 last quarter). */
export function quarterEmoji(quarter: 0 | 1 | 2 | 3, lat: number): string {
  return (lat < 0 ? EMOJI_SOUTH : EMOJI_NORTH)[quarter * 2]!;
}

/** Percent of the moon's disc lit. */
export function moonLit(at: number): number {
  return illumination(Body.Moon, at).fraction * 100;
}

export { moonDistance };

const cache = new Map<string, MoonEvent[]>();

/** Moonrises and moonsets in [start, stop), in time order. */
export function moonEvents(place: Place, start: number, stop: number): MoonEvent[] {
  // Searched a UTC day at a time and cached, so neighbouring requests share the work
  const out: MoonEvent[] = [];
  for (let day = Math.floor(start / DAY) * DAY; day < stop; day += DAY) {
    for (const e of moonDay(place, day)) if (e.at >= start && e.at < stop) out.push(e);
  }
  return out;
}

function moonDay(place: Place, dayStart: number): MoonEvent[] {
  const key = `${placeKey(place)}@${dayStart}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const o = observerOf(place);
  const events: MoonEvent[] = [];
  for (const [kind, direction] of [
    ["rise", 1],
    ["set", -1],
  ] as const) {
    let from = dayStart;
    while (from < dayStart + DAY) {
      const at = riseSet(Body.Moon, o, direction, from, (dayStart + DAY - from) / DAY, place.elev);
      if (at === null || at >= dayStart + DAY) break;
      events.push({ kind, at });
      from = at + 60;
    }
  }
  events.sort((a, b) => a.at - b.at);
  cache.set(key, events);
  return events;
}

/** Whether the moon's centre is above the horizon (refraction included) at a moment. */
export function moonUp(place: Place, at: number): boolean {
  return position(Body.Moon, observerOf(place), at).altitude > 0;
}

/** The moon's position at a moment: degrees above the horizon and clockwise from north. */
export function moonPosition(place: Place, at: number) {
  return position(Body.Moon, observerOf(place), at);
}
