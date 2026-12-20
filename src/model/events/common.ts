// What every kind's events share: the event and its context, the 📊 bar, the timeline a timed
// event carries, the day's and night's numbers and who carries them, the About paragraph, and
// the seasons' names.
import { bar } from "../../render/bar.ts";
import { clock, day as dayName, localDate } from "../../render/format.ts";
import { SYMBOLS as S } from "../../render/symbols.ts";
import { ABOUT, BAND_NOTES, BLOCKS, fill } from "../../render/texts.ts";
import { type Forecast } from "../../weather/forecast.ts";
import { type Alignment } from "../../sky/alignments.ts";
import { type Octant } from "../../sky/instants.ts";
import { type Place } from "../../sky/place.ts";
import { sunDay } from "../../sky/sun.ts";
import { type Sky } from "../../sky/visibility.ts";
import { MORNING, type Kind, type Shape } from "../kinds.ts";
import { summaryLine, timelineLines, type Half } from "../timeline.ts";
import { dayBlock, nightBlock } from "../blocks.ts";
import { glyphs } from "../../render/width.ts";

export interface Context {
  place: Place;
  sky: Sky;
  align: Alignment[];
  /** The feed's own kinds: which of them carries the day's and the night's numbers. */
  kinds?: ReadonlySet<Kind>;
  /** Keys the event UIDs, so they don't give the place's coordinates away. */
  secret: string;
  /** Titles and times only, no timelines: the items a daily event sums up. */
  bare?: boolean;
  /** The cloud forecast: sights it says clouds will hide are left out. None: clear skies assumed. */
  forecast?: Forecast | null;
}

export interface CalEvent {
  /** "daily": the all-day event that sums up a date for a feed's `daily` kinds. */
  kind: Kind | "daily";
  /** Tells apart several events of a kind on one date ("venus", "sunset_earliest"). */
  key: string;
  date: Temporal.PlainDate;
  shape: Shape;
  start: number;
  /** Periods: the end. Instants and days: null. */
  end: number | null;
  /** Day events: how many days (the weekly summary runs 7). */
  days: number;
  title: string;
  description: string;
  data: Record<string, unknown>;
}

export const zoneOf = (ctx: Context) => ctx.place.zone;
export const at = (ctx: Context, t: number) => clock(t, zoneOf(ctx));

/** Local midnight of a date, Unix seconds. */
export function midnight(date: Temporal.PlainDate, zone: string): number {
  return date.toZonedDateTime({ timeZone: zone }).epochMilliseconds / 1000;
}

/** The half of the day whose timeline an event carries, and its solar date. */
export function halfOf(ctx: Context, kind: Kind, start: number): { date: Temporal.PlainDate; half: Half } {
  const date = localDate(start, zoneOf(ctx));
  if (kind === "night") return { date, half: "night" };
  const sun = sunDay(ctx.place, date);
  if (MORNING.has(kind)) return { date, half: "morning" };
  // Night-sky events after midnight belong to the evening before
  if (start < sun.day.noon && (sun.sunrise === null || start < sun.sunrise))
    return { date: date.subtract({ days: 1 }), half: "evening" };
  return { date, half: start < sun.day.noon ? "morning" : "evening" };
}

/** The 📊 header and bar of a date: "📊 Tue 8 Dec" (with the hours across a clock change), and a
 * legend when moonlit cells need one. */
export function barLines(ctx: Context, date: Temporal.PlainDate): string[] {
  const b = bar(ctx.place, date);
  const moon = glyphs(b.cells).find((c) => c !== S.light && c !== S.darkCell);
  return [
    `${S.hours} ${dayName(date)}${b.hours === 24 ? "" : ` · ${b.hours} hours`}`,
    b.cells,
    ...(moon ? [fill(BLOCKS.legend, S.light, S.darkCell, moon)] : []),
  ];
}

/** The events nearest sunrise and sunset, in order: a feed's first of them carries the day's or the
 * night's numbers. Daylight and Night always carry them. */
export const CARRIERS: Record<"morning" | "evening", Kind[]> = {
  morning: [
    "daylight",
    "sunrise",
    "civil-dawn",
    "golden-morning",
    "blue-morning",
    "nautical-dawn",
    "astro-dawn",
    "noon",
  ],
  evening: [
    "night",
    "sunset",
    "civil-dusk",
    "golden-evening",
    "blue-evening",
    "nautical-dusk",
    "astro-dusk",
    "dark",
    "moonless",
  ],
};

export function carries(ctx: Context, kind: Kind, half: Half): boolean {
  const list = CARRIERS[half === "morning" ? "morning" : "evening"];
  if (kind === "daylight" || kind === "night") return true;
  return list.find((k) => (ctx.kinds ?? new Set([kind])).has(k)) === kind;
}

/** The numbers that close a half's timeline: the full block on its carrier, else one summary line. */
export function closing(ctx: Context, date: Temporal.PlainDate, half: Half, full: boolean): string[] {
  const block = full
    ? half === "morning"
      ? dayBlock(ctx.place, date)
      : nightBlock(ctx.place, date, ctx.forecast)
    : null;
  return block ?? [summaryLine(ctx.place, date, half)];
}

export function aboutLines(text: string | undefined): string[] {
  return text ? ["", `${S.about} ${text}`] : [];
}

/** A timed event's description: the 💡 line and any lines of its own, the bar, the timeline, the
 * day's or night's numbers, and the ℹ️ About. */
export function timed(
  ctx: Context,
  kind: Kind,
  start: number,
  head: string[],
  about: string | undefined = (ABOUT as Partial<Record<Kind, string>>)[kind],
): string {
  if (ctx.bare) return "";
  const { date, half } = halfOf(ctx, kind, start);
  return [
    ...head,
    ...barLines(ctx, date),
    ...timelineLines(ctx.place, date, half, {
      own: { kind, at: start },
      notes: BAND_NOTES,
      forecast: ctx.forecast,
    }),
    ...closing(ctx, date, half, carries(ctx, kind, half)),
    ...aboutLines(about),
  ].join("\n");
}

/** Daylight's About, which names the observer's height when there is one. */
export function daylightAbout(ctx: Context): string {
  return ctx.place.elev > 0 ? fill(ABOUT.daylightHeight, ctx.place.elev) : ABOUT.daylight;
}

export function practical(text: string): string {
  return `${S.practical} ${text}`;
}

/** A season's start (equinox or solstice) by the local season; a cross-quarter day its own symbol. */
export function seasonSymbol(ctx: Context, octant: Octant): string {
  if (octant % 2) return S.crossQuarter;
  const north = [S.spring, S.summer, S.autumn, S.winter];
  return north[((ctx.place.lat >= 0 ? octant : (octant + 4) % 8) / 2) % 4]!;
}

export function seasonName(ctx: Context, octant: Octant): string {
  const names = [
    "Spring equinox",
    "Halfway through spring",
    "Summer solstice",
    "Halfway through summer",
    "Autumn equinox",
    "Halfway through autumn",
    "Winter solstice",
    "Halfway through winter",
  ];
  return names[ctx.place.lat >= 0 ? octant : (octant + 4) % 8]!;
}
