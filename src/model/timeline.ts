// The timeline inside every timed event: the moments of its half of the day in time order, from
// every kind (subscribed or not), with the event's own line marked 👉 and moments after midnight
// under the next date. Morning events cover solar midnight to noon; evening events noon to the end
// of the dark sky (Night runs to the next sunrise).
import { day as dayName, clock, duration, localDate } from "../render/format.ts";
import { SYMBOLS as S } from "../render/symbols.ts";
import { NAMES, SYMBOL_OF } from "../render/texts.ts";
import { phasesBetween, QUARTERS } from "../sky/instants.ts";
import { moonEvents, moonEmoji, moonLit, quarterEmoji } from "../sky/moon.ts";
import type { Place } from "../sky/place.ts";
import { planetsTonight, type PlanetWindow } from "../sky/planets.ts";
import { sunDay } from "../sky/sun.ts";
import { BRIGHT_SIGHT_MAGNITUDE, compass, type SightClass } from "../sky/visibility.ts";
import { sightWeather, type Forecast } from "../weather/forecast.ts";
import { darkWindow, moonlessWithin } from "../sky/darkness.ts";
import { band, type BandKind } from "./bands.ts";
import type { Kind } from "./kinds.ts";

export interface Moment {
  at: number;
  end?: number;
  /** The kind whose event this moment is, to mark it 👉 there. */
  kind?: Kind;
  text: string;
  /** Started before the timeline: listed first, as "…, until 07:25". */
  ongoing?: boolean;
  /** A planet's brightness, which decides how much cloud hides it. */
  magnitude?: number;
  /** When an ongoing moment ends. */
  until?: number;
}

export type Half = "morning" | "evening" | "night";

/** Below this the moon is too thin and too near the sun to see: no moonrise or moonset lines. */
export const MOON_VISIBLE = 5;

function planetMoments(place: Place, windows: PlanetWindow[], from: number, to: number): Moment[] {
  const out: Moment[] = [];
  for (const w of windows) {
    if (w.to <= from || w.from >= to) continue;
    const where = compass(w.highest.azimuth);
    if (w.from < from)
      out.push({
        at: from,
        ongoing: true,
        until: w.to,
        magnitude: w.magnitude,
        kind: "planets",
        text: `${S.planet} ${w.planet}, ${where}, until ${clock(w.to, place.zone)}`,
      });
    else
      out.push({
        at: w.from,
        until: w.to,
        magnitude: w.magnitude,
        kind: "planets",
        text: `${S.planet} ${w.planet}, ${where}`,
      });
    // Its whole window when it fits; still visible when the timeline ends, its start only, not a
    // window cut short
    if (w.from >= from && w.to <= to) out.at(-1)!.end = w.to;
  }
  return out;
}

function moonMoments(place: Place, from: number, to: number): Moment[] {
  const out: Moment[] = [];
  for (const e of moonEvents(place, from, to)) {
    const lit = moonLit(e.at);
    if (lit < MOON_VISIBLE) continue;
    const emoji = moonEmoji(e.at, place.lat);
    out.push({
      at: e.at,
      kind: e.kind === "rise" ? "moonrise" : "moonset",
      text: `${emoji} Moon${e.kind}, ${Math.round(lit)}% lit`,
    });
  }
  for (const p of phasesBetween(from, to)) {
    const name = QUARTERS[p.kind];
    out.push({
      at: p.at,
      kind: "phases",
      text: `${quarterEmoji(p.kind, place.lat)} ${name}${p.kind === 0 ? ", not visible" : ""}`,
    });
  }
  return out;
}

function bandMoment(place: Place, kind: BandKind, date: Temporal.PlainDate): Moment | null {
  const span = band(place, sunDay(place, date), kind);
  return span ? { at: span.from, end: span.to, kind, text: `${SYMBOL_OF[kind]} ${NAMES[kind]}` } : null;
}

/** The range a half covers, by solar day. */
export function halfRange(place: Place, date: Temporal.PlainDate, half: Half): [number, number] {
  const sun = sunDay(place, date);
  if (half === "morning") return [sun.day.start, sun.day.noon];
  const next = sunDay(place, date.add({ days: 1 }));
  if (half === "night") return [sun.day.noon, next.sunrise ?? next.day.noon];
  const dark = darkWindow(place, date);
  return [sun.day.noon, dark ? dark.to : sun.day.end];
}

/** Sights in a timeline the forecast can hide, by class ("planet": by its brightness). */
const TIMELINE_SIGHTS: Partial<Record<Kind, SightClass | "planet">> = {
  planets: "planet",
  moonless: "faint",
  "golden-morning": "bright",
  "golden-evening": "bright",
  "blue-morning": "bright",
  "blue-evening": "bright",
};

/** Marks ☁️ the sights the forecast says clouds will hide all through. */
function withClouds(list: Moment[], forecast: Forecast | null | undefined): Moment[] {
  if (!forecast) return list;
  return list.map((m) => {
    const sight = m.kind && TIMELINE_SIGHTS[m.kind];
    if (!sight) return m;
    const cls = sight === "planet" ? (m.magnitude! <= BRIGHT_SIGHT_MAGNITUDE ? "bright" : "faint") : sight;
    const hidden = sightWeather(forecast, cls, m.at, m.end ?? m.until ?? m.at + 3600).state === "hidden";
    return hidden ? { ...m, text: `${m.text} ${S.cloud}` } : m;
  });
}

export function moments(
  place: Place,
  date: Temporal.PlainDate,
  half: Half,
  forecast?: Forecast | null,
): Moment[] {
  const sun = sunDay(place, date);
  const [from, to] = halfRange(place, date, half);
  const out: Moment[] = [];
  const push = (m: Moment | null) => {
    if (m && m.at >= from && m.at <= to) out.push(m);
  };
  if (half === "morning") {
    for (const k of ["astro-dawn", "nautical-dawn", "civil-dawn", "blue-morning", "golden-morning"] as const)
      push(bandMoment(place, k, date));
    if (sun.sunrise !== null)
      push({
        at: sun.sunrise,
        kind: "sunrise",
        text: `${S.sun} Sunrise ${compass(sun.sunriseAzimuth!)} ${Math.round(sun.sunriseAzimuth!)}°`,
      });
    push({ at: sun.day.noon, kind: "noon", text: `${S.sun} Noon, ${Math.round(sun.noonAltitude)}° high` });
    out.push(...planetMoments(place, planetsTonight(place, date.subtract({ days: 1 })), from, to));
  } else {
    for (const k of ["golden-evening", "blue-evening", "civil-dusk", "nautical-dusk", "astro-dusk"] as const)
      push(bandMoment(place, k, date));
    if (sun.sunset !== null)
      push({
        at: sun.sunset,
        kind: "sunset",
        text: `${S.sun} Sunset ${compass(sun.sunsetAzimuth!)} ${Math.round(sun.sunsetAzimuth!)}°`,
      });
    const dark = darkWindow(place, date);
    if (dark) {
      const free = moonlessWithin(place, dark);
      const whole = free.length === 1 && free[0]!.from === dark.from && free[0]!.to === dark.to;
      if (whole) push({ at: dark.from, end: dark.to, kind: "dark", text: `${S.dark} Dark sky, no moon` });
      else {
        push({
          at: dark.from,
          end: dark.to,
          kind: "dark",
          text: `${S.dark} Dark sky${free.length ? "" : ", moonlit"}`,
        });
        for (const w of free) push({ at: w.from, end: w.to, kind: "moonless", text: `${S.dark} No moon` });
      }
    }
    out.push(...planetMoments(place, planetsTonight(place, date), from, to));
    if (half === "night") {
      const next = date.add({ days: 1 });
      for (const k of ["astro-dawn", "nautical-dawn", "civil-dawn"] as const)
        push(bandMoment(place, k, next));
    }
  }
  out.push(...moonMoments(place, from, to).filter((m) => m.at >= from && m.at <= to));
  // Ongoing first; then by time, an instant before a period starting the same minute (sunset, then dusk)
  const minute = (t: number) => Math.round(t / 60);
  return withClouds(out, forecast).sort(
    (a, b) =>
      Number(b.ongoing ?? false) - Number(a.ongoing ?? false) ||
      minute(a.at) - minute(b.at) ||
      Number(a.end !== undefined) - Number(b.end !== undefined),
  );
}

const TWILIGHTS: ReadonlySet<Kind> = new Set<Kind>([
  "astro-dawn",
  "nautical-dawn",
  "civil-dawn",
  "civil-dusk",
  "nautical-dusk",
  "astro-dusk",
]);

/** The timeline's lines: date headers, times, the own moment (or a daily event's kinds) marked 👉. */
export interface TimelineOptions {
  /** The event the timeline sits in: its line is marked 👉 and gives its start only. */
  own?: { kind: Kind; at: number };
  /** A note under each line of these kinds. */
  notes?: Partial<Record<Kind, string>>;
  /** A daily event's kinds: their lines are marked 👉 too, with their whole span. */
  mark?: ReadonlySet<Kind>;
  /** The cloud forecast: sights it hides are marked ☁️. */
  forecast?: Forecast | null;
}

export function timelineLines(
  place: Place,
  date: Temporal.PlainDate,
  half: Half,
  { own, notes, mark, forecast }: TimelineOptions = {},
): string[] {
  const lines: string[] = [];
  let current = date;
  for (const m of moments(place, date, half, forecast)) {
    const d = m.ongoing ? date : localDate(m.at, place.zone);
    if (!m.ongoing && Temporal.PlainDate.compare(d, current) > 0) {
      lines.push(dayName(d));
      current = d;
    }
    const mine = own && m.kind === own.kind && Math.abs(m.at - own.at) < 60;
    const marked = mine || (m.kind !== undefined && mark?.has(m.kind));
    // The event's own line gives its start only: the calendar already shows its span. A marked
    // twilight does too, to fit the popover: the next line starts where it ends
    const short = mine || (marked && m.kind !== undefined && TWILIGHTS.has(m.kind));
    const time = m.ongoing
      ? ""
      : m.end !== undefined && !short
        ? `${clock(m.at, place.zone)}–${clock(m.end, place.zone)} `
        : `${clock(m.at, place.zone)} `;
    lines.push(`${marked ? `${S.own} ` : ""}${time}${m.text}`);
    const note = mine ? undefined : m.kind && notes?.[m.kind];
    if (note) lines.push(`  ${note}`);
  }
  return lines;
}

/** "🔆 8h 48m daylight, 1m 12s shorter" for the morning; "🌑 15h 12m night" for the evening. */
export function summaryLine(place: Place, date: Temporal.PlainDate, half: Half): string {
  const sun = sunDay(place, date);
  if (half === "morning") {
    const yesterday = sunDay(place, date.subtract({ days: 1 }));
    const change = sun.daylight - yesterday.daylight;
    const trend =
      Math.abs(change) < 1 ? "as yesterday" : `${duration(change)} ${change > 0 ? "longer" : "shorter"}`;
    return `${S.daylight} ${duration(sun.daylight)} daylight, ${trend}`;
  }
  const next = sunDay(place, date.add({ days: 1 }));
  const night = (next.sunrise ?? next.day.noon) - (sun.sunset ?? sun.day.noon);
  return `${moonEmoji(sun.day.end, place.lat)} ${duration(night)} night`;
}
