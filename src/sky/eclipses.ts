// Eclipses a place can see. Lunar eclipses take their greatest moment from the DE442 table and
// their contacts and coverage from Astronomy Engine (its peak agrees within 10 seconds); an
// eclipse counts only if the moon is up during part of it. Solar eclipses come from Astronomy
// Engine's local circumstances and count only while the sun is up and at least 10% covered.
import { Body, DAY, MINUTE, engine, position, time, unix } from "./astro.ts";
import { lunarEclipsePeaks } from "./instants.ts";
import { observerOf, type Place } from "./place.ts";

export interface LunarEclipse {
  kind: "partial" | "total";
  /** Greatest eclipse (DE442). */
  peak: number;
  /** The umbra's first and last touch (partial phase), and totality when there is one. */
  partialBegin: number;
  partialEnd: number;
  totalBegin: number | null;
  totalEnd: number | null;
  /** Share of the moon's disc inside the Earth's shadow at the peak, 0 to 1. */
  obscuration: number;
  /** The part of the umbral phase the moon is above the place's horizon. */
  visibleFrom: number;
  visibleTo: number;
  /** The moon's height at the peak, degrees (negative: below the horizon). */
  peakAltitude: number;
}

export function lunarEclipses(place: Place, start: number, stop: number): LunarEclipse[] {
  const o = observerOf(place);
  const out: LunarEclipse[] = [];
  for (const { at: peak, kind } of lunarEclipsePeaks(start, stop)) {
    const info = engine.SearchLunarEclipse(time(peak - DAY));
    const half = (minutes: number) => minutes * MINUTE;
    const partialBegin = peak - half(info.sd_partial);
    const partialEnd = peak + half(info.sd_partial);
    const total = kind === 2 && info.sd_total > 0;
    // Sample the moon's height through the umbral phase, a minute apart
    let visibleFrom: number | null = null;
    let visibleTo: number | null = null;
    for (let t = partialBegin; t <= partialEnd; t += MINUTE) {
      if (position(Body.Moon, o, t).altitude > 0) {
        visibleFrom ??= t;
        visibleTo = t;
      }
    }
    if (visibleFrom === null || visibleTo === null) continue;
    out.push({
      kind: kind === 2 ? "total" : "partial",
      peak,
      partialBegin,
      partialEnd,
      totalBegin: total ? peak - half(info.sd_total) : null,
      totalEnd: total ? peak + half(info.sd_total) : null,
      obscuration: info.obscuration,
      visibleFrom,
      visibleTo,
      peakAltitude: position(Body.Moon, o, peak).altitude,
    });
  }
  return out;
}

export interface SolarEclipse {
  kind: "partial" | "annular" | "total";
  peak: number;
  partialBegin: number;
  partialEnd: number;
  /** Totality or annularity, when the place sees one. */
  centralBegin: number | null;
  centralEnd: number | null;
  /** Share of the sun's disc covered at the peak, 0 to 1. */
  obscuration: number;
  /** The part of the eclipse with the sun above the horizon. */
  visibleFrom: number;
  visibleTo: number;
  peakAltitude: number;
}

/** Below this share covered, a partial eclipse passes unnoticed. */
export const SOLAR_ECLIPSE_MINIMUM = 0.1;

export function solarEclipses(place: Place, start: number, stop: number): SolarEclipse[] {
  const o = observerOf(place);
  const out: SolarEclipse[] = [];
  let from = start;
  for (;;) {
    const e = engine.SearchLocalSolarEclipse(time(from), o);
    const peak = unix(e.peak.time);
    if (peak >= stop) break;
    from = peak + 10 * DAY;
    if (e.obscuration < SOLAR_ECLIPSE_MINIMUM) continue;
    const begin = unix(e.partial_begin.time);
    const end = unix(e.partial_end.time);
    let visibleFrom: number | null = null;
    let visibleTo: number | null = null;
    for (let t = begin; t <= end; t += MINUTE) {
      if (position(Body.Sun, o, t).altitude > 0) {
        visibleFrom ??= t;
        visibleTo = t;
      }
    }
    if (visibleFrom === null || visibleTo === null) continue;
    out.push({
      kind:
        e.kind === engine.EclipseKind.Total
          ? "total"
          : e.kind === engine.EclipseKind.Annular
            ? "annular"
            : "partial",
      peak,
      partialBegin: begin,
      partialEnd: end,
      centralBegin: e.total_begin ? unix(e.total_begin.time) : null,
      centralEnd: e.total_end ? unix(e.total_end.time) : null,
      obscuration: e.obscuration,
      visibleFrom,
      visibleTo,
      peakAltitude: e.peak.altitude,
    });
  }
  return out;
}
