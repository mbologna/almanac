// Calendar events for a feed: each kind's events over a range of dates, with their titles and
// descriptions. An instant is a timed event that ends when it starts, a period runs from start to end, a day is
// an all-day event. Every timed event carries the timeline of its half of the day.
import { createHmac } from "node:crypto";
import { clockChanges } from "../calendar/clocks.ts";
import { factsOn, type Fact } from "../calendar/facts.ts";
import { milestones, type Milestone } from "../calendar/milestones.ts";
import { progress } from "../calendar/progress.ts";
import { bar } from "../render/bar.ts";
import {
  clock,
  day as dayName,
  duration,
  localDate,
  shortDate,
  signed,
  thousands,
} from "../render/format.ts";
import { SYMBOLS as S } from "../render/symbols.ts";
import {
  ABOUT,
  BAND_NOTES,
  BLOCKS,
  ECLIPSE_SAFETY,
  PRACTICAL,
  TITLES,
  TWILIGHT_MOMENTS,
  WEATHER,
  fill,
} from "../render/texts.ts";
import { sightWeather, type Forecast, type SightWeather } from "../weather/forecast.ts";
import { alignmentEvents, type Alignment } from "../sky/alignments.ts";
import { DAY, HOUR } from "../sky/astro.ts";
import { crescents } from "../sky/crescent.ts";
import { darkWindow, moonlessWithin } from "../sky/darkness.ts";
import { earthApsides } from "../sky/earth.ts";
import { lunarEclipses, solarEclipses } from "../sky/eclipses.ts";
import { octantsBetween, phasesBetween, QUARTERS, type Octant, type Quarter } from "../sky/instants.ts";
import { moonDistance, moonEmoji, moonEvents, moonLit, moonPosition, quarterEmoji } from "../sky/moon.ts";
import { placeKey, type Place } from "../sky/place.ts";
import { planetsTonight } from "../sky/planets.ts";
import { showerNights } from "../sky/showers.ts";
import { sunDay } from "../sky/sun.ts";
import {
  BRIGHT_SIGHT_MAGNITUDE,
  brightness,
  compass,
  height,
  type SightClass,
  type Sky,
} from "../sky/visibility.ts";
import { band, BANDS, type BandKind } from "./bands.ts";
import { KINDS, MORNING, type Kind, type Shape } from "./kinds.ts";
import { summaryLine, timelineLines, type Half } from "./timeline.ts";
import { dayBlock, dayShares, nightBlock } from "./blocks.ts";
import { glyphs } from "../render/width.ts";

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

const zoneOf = (ctx: Context) => ctx.place.zone;
const at = (ctx: Context, t: number) => clock(t, zoneOf(ctx));

/** Local midnight of a date, Unix seconds. */
function midnight(date: Temporal.PlainDate, zone: string): number {
  return date.toZonedDateTime({ timeZone: zone }).epochMilliseconds / 1000;
}

/** The half of the day whose timeline an event carries, and its solar date. */
function halfOf(ctx: Context, kind: Kind, start: number): { date: Temporal.PlainDate; half: Half } {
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
function barLines(ctx: Context, date: Temporal.PlainDate): string[] {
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
const CARRIERS: Record<"morning" | "evening", Kind[]> = {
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

function carries(ctx: Context, kind: Kind, half: Half): boolean {
  const list = CARRIERS[half === "morning" ? "morning" : "evening"];
  if (kind === "daylight" || kind === "night") return true;
  return list.find((k) => (ctx.kinds ?? new Set([kind])).has(k)) === kind;
}

/** The numbers that close a half's timeline: the full block on its carrier, else one summary line. */
function closing(ctx: Context, date: Temporal.PlainDate, half: Half, full: boolean): string[] {
  const block = full
    ? half === "morning"
      ? dayBlock(ctx.place, date)
      : nightBlock(ctx.place, date, ctx.forecast)
    : null;
  return block ?? [summaryLine(ctx.place, date, half)];
}

function aboutLines(text: string | undefined): string[] {
  return text ? ["", `${S.about} ${text}`] : [];
}

/** A timed event's description: the 💡 line and any lines of its own, the bar, the timeline, the
 * day's or night's numbers, and the ℹ️ About. */
function timed(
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
    ...timelineLines(ctx.place, date, half, { kind, at: start }, BAND_NOTES, undefined, ctx.forecast),
    ...closing(ctx, date, half, carries(ctx, kind, half)),
    ...aboutLines(about),
  ].join("\n");
}

/** Daylight's About, which names the observer's height when there is one. */
function daylightAbout(ctx: Context): string {
  return ctx.place.elev > 0 ? fill(ABOUT.daylightHeight, ctx.place.elev) : ABOUT.daylight;
}

function practical(text: string): string {
  return `${S.practical} ${text}`;
}

// ---------------------------------------------------------------------------------------------
// Per-date kinds

function sunEvents(ctx: Context, kinds: Set<Kind>, date: Temporal.PlainDate, out: CalEvent[]): void {
  const sun = sunDay(ctx.place, date);
  const z = zoneOf(ctx);
  const add = (e: Omit<CalEvent, "date" | "days" | "key"> & { key?: string }) =>
    out.push({ date, days: 1, key: "", ...e });

  if (kinds.has("sunrise") && sun.sunrise !== null) {
    const yesterday = sunDay(ctx.place, date.subtract({ days: 1 })).sunrise;
    const shift = yesterday === null ? null : sun.sunrise - yesterday - DAY;
    add({
      kind: "sunrise",
      shape: "instant",
      start: sun.sunrise,
      end: null,
      title: TITLES.sunrise,
      description: timed(ctx, "sunrise", sun.sunrise, [
        practical(fill(PRACTICAL.sunrise, compass(sun.sunriseAzimuth!))),
        `Sunrise ${at(ctx, sun.sunrise)}${shift === null ? "" : `, ${shiftWords(shift)}`}`,
      ]),
      data: { azimuth: sun.sunriseAzimuth, shift },
    });
  }
  if (kinds.has("sunset") && sun.sunset !== null) {
    const yesterday = sunDay(ctx.place, date.subtract({ days: 1 })).sunset;
    const shift = yesterday === null ? null : sun.sunset - yesterday - DAY;
    add({
      kind: "sunset",
      shape: "instant",
      start: sun.sunset,
      end: null,
      title: TITLES.sunset,
      description: timed(ctx, "sunset", sun.sunset, [
        practical(fill(PRACTICAL.sunset, compass(sun.sunsetAzimuth!))),
        `Sunset ${at(ctx, sun.sunset)}${shift === null ? "" : `, ${shiftWords(shift)}`}`,
      ]),
      data: { azimuth: sun.sunsetAzimuth, shift },
    });
  }
  if (kinds.has("noon")) {
    const shadow = sun.noonAltitude > 0 ? 1 / Math.tan((sun.noonAltitude * Math.PI) / 180) : null;
    add({
      kind: "noon",
      shape: "instant",
      start: sun.day.noon,
      end: null,
      title: TITLES.noon,
      description: timed(ctx, "noon", sun.day.noon, [
        practical(fill(PRACTICAL.noon, Math.round(sun.noonAltitude))),
        ...(shadow && shadow < 50 ? [`Shadow length: ${shadow.toFixed(1)}× height`] : []),
      ]),
      data: { altitude: sun.noonAltitude },
    });
  }
  if (kinds.has("daylight")) {
    if (sun.polar === "day")
      add({
        kind: "daylight",
        shape: "day",
        start: midnight(date, z),
        end: null,
        title: `${S.sun} Midnight sun`,
        description: practical("The sun doesn't set today: daylight around the clock."),
        data: { polar: "day" },
      });
    else if (sun.sunrise !== null && sun.sunset !== null) {
      const dawn = band(ctx.place, sun, "civil-dawn");
      const dusk = band(ctx.place, sun, "civil-dusk");
      const usable = dawn && dusk ? dusk.to - dawn.from : null;
      add({
        kind: "daylight",
        shape: "period",
        start: sun.sunrise,
        end: sun.sunset,
        title: `${S.daylight} ${duration(sun.daylight)} daylight (${dayShares(ctx.place, date)[0]}%)`,
        description: timed(
          ctx,
          "daylight",
          sun.sunrise,
          dawn && dusk && usable
            ? [practical(fill(PRACTICAL.daylight, at(ctx, dawn.from), at(ctx, dusk.to), duration(usable)))]
            : [],
          daylightAbout(ctx),
        ),
        data: { seconds: sun.daylight },
      });
    }
  }
  if (kinds.has("night")) {
    const next = sunDay(ctx.place, date.add({ days: 1 }));
    if (sun.polar === "night")
      add({
        kind: "night",
        shape: "day",
        start: midnight(date, z),
        end: null,
        title: `${S.dark} Polar night`,
        description: practical("The sun doesn't rise today; twilight around noon is the only light."),
        data: { polar: "night" },
      });
    else if (sun.sunset !== null && next.sunrise !== null) {
      const dusk = band(ctx.place, sun, "civil-dusk");
      const dawn = band(ctx.place, next, "civil-dawn");
      const emoji = moonEmoji((sun.sunset + next.sunrise) / 2, ctx.place.lat);
      add({
        kind: "night",
        shape: "period",
        start: sun.sunset,
        end: next.sunrise,
        title: `${emoji} ${duration(next.sunrise - sun.sunset)} night (${dayShares(ctx.place, date)[1]}%)`,
        description: timed(
          ctx,
          "night",
          sun.sunset,
          dusk && dawn ? [practical(fill(PRACTICAL.night, at(ctx, dusk.to), at(ctx, dawn.from)))] : [],
        ),
        data: { seconds: next.sunrise - sun.sunset },
      });
    }
  }
  for (const kind of Object.keys(BANDS) as BandKind[]) {
    if (!kinds.has(kind)) continue;
    const span = band(ctx.place, sun, kind);
    if (!span) continue;
    const head = bandPractical(ctx, kind, span);
    add({
      kind,
      shape: "period",
      start: span.from,
      end: span.to,
      title: TITLES[kind],
      description: timed(ctx, kind, span.from, [practical(head)]),
      data: {},
    });
  }
}

function shiftWords(seconds: number): string {
  if (Math.abs(seconds) < 1) return "as yesterday";
  return `${duration(seconds)} ${seconds > 0 ? "later" : "earlier"}`;
}

function bandPractical(ctx: Context, kind: BandKind, span: { from: number; to: number }): string {
  switch (kind) {
    // A twilight opens with its moment on the dark side: its start in the morning, its end in the
    // evening ("Last light 17:11: after it you need a torch, …")
    case "astro-dawn":
    case "nautical-dawn":
    case "civil-dawn":
    case "civil-dusk":
    case "nautical-dusk":
    case "astro-dusk":
      return `${TWILIGHT_MOMENTS[kind]} ${at(ctx, MORNING.has(kind) ? span.from : span.to)}: ${PRACTICAL[kind]}`;
    case "golden-morning":
    case "golden-evening":
      return PRACTICAL.golden;
    default:
      return PRACTICAL.blue;
  }
}

function nightSkyEvents(ctx: Context, kinds: Set<Kind>, date: Temporal.PlainDate, out: CalEvent[]): void {
  const add = (e: Omit<CalEvent, "date" | "days">) => out.push({ date, days: 1, ...e });
  if (kinds.has("dark") || kinds.has("moonless")) {
    const dark = darkWindow(ctx.place, date);
    if (dark) {
      const free = moonlessWithin(ctx.place, dark);
      const span = `${at(ctx, dark.from)}–${at(ctx, dark.to)}`;
      if (kinds.has("dark"))
        add({
          kind: "dark",
          key: "",
          shape: "period",
          start: dark.from,
          end: dark.to,
          title: TITLES.dark,
          description: timed(ctx, "dark", dark.from, [
            practical(free.length ? fill(PRACTICAL.dark, span) : PRACTICAL.darkMoon),
          ]),
          data: { moonless: free },
        });
      if (kinds.has("moonless"))
        free.forEach((w, i) =>
          add({
            kind: "moonless",
            key: i ? String(i + 1) : "",
            shape: "period",
            start: w.from,
            end: w.to,
            title: TITLES.moonless,
            description: timed(ctx, "moonless", w.from, [
              practical(fill(PRACTICAL.moonless, `${at(ctx, w.from)}–${at(ctx, w.to)}`)),
            ]),
            data: {},
          }),
        );
    }
  }
  if (kinds.has("planets"))
    for (const w of planetsTonight(ctx.place, date)) {
      const word = brightness(w.magnitude);
      const title = `${S.planet} ${w.planet}${word === "brilliant" || word === "very bright" ? `, ${word}` : ""}`;
      add({
        kind: "planets",
        key: w.planet.toLowerCase(),
        shape: "period",
        start: w.from,
        end: w.to,
        title,
        description: timed(ctx, "planets", w.from, [
          practical(
            fill(
              PRACTICAL.planet,
              w.planet,
              word,
              height(w.highest.altitude),
              compass(w.highest.azimuth),
              at(ctx, w.highest.at),
            ),
          ),
        ]),
        data: { magnitude: w.magnitude, highest: w.highest },
      });
    }
}

function moonEventsOf(ctx: Context, kinds: Set<Kind>, date: Temporal.PlainDate, out: CalEvent[]): void {
  const z = zoneOf(ctx);
  const from = midnight(date, z);
  const to = midnight(date.add({ days: 1 }), z);
  const events = moonEvents(ctx.place, from, to + 2 * DAY);
  events.forEach((e, i) => {
    if (e.at >= to) return;
    const lit = moonLit(e.at);
    const emoji = moonEmoji(e.at, ctx.place.lat);
    const set = events.slice(i + 1).find((x) => x.kind === "set");
    const until = set ? untilText(ctx, set.at, date) : "it sets";
    const head =
      lit < 5
        ? PRACTICAL.moonUnseen
        : fill(lit >= 50 ? PRACTICAL.moonBright : PRACTICAL.moonDim, Math.round(lit), until);
    const kind = e.kind === "rise" ? "moonrise" : "moonset";
    if (kinds.has(kind)) {
      const where = moonPosition(ctx.place, e.at);
      out.push({
        kind,
        key: String(i),
        date,
        days: 1,
        shape: "instant",
        start: e.at,
        end: null,
        title: `${emoji} ${e.kind === "rise" ? "Moonrise" : "Moonset"}`,
        description: timed(ctx, kind, e.at, [
          practical(
            e.kind === "rise"
              ? head
              : lit < 5
                ? PRACTICAL.moonUnseen
                : `Moon ${Math.round(lit)}% lit sets in the ${compass(where.azimuth)}.`,
          ),
        ]),
        data: { lit, azimuth: where.azimuth },
      });
    }
    if (kinds.has("moonup") && e.kind === "rise" && set && lit >= 5) {
      const middle = (e.at + set.at) / 2;
      out.push({
        kind: "moonup",
        key: String(i),
        date,
        days: 1,
        shape: "period",
        start: e.at,
        end: set.at,
        title: `${moonEmoji(middle, ctx.place.lat)} Moon up, ${Math.round(moonLit(middle))}%`,
        description: timed(ctx, "moonup", e.at, [practical(head)]),
        data: { lit: moonLit(middle) },
      });
    }
  });
  if (kinds.has("phases"))
    for (const p of phasesBetween(from, to)) out.push(phaseEvent(ctx, p.at, p.kind, date));
}

/** "until 03:10", or "until 03:10 (Wed)" when it's on another date: a moment off its date always says so. */
function untilText(ctx: Context, t: number, date: Temporal.PlainDate): string {
  const d = localDate(t, zoneOf(ctx));
  const tag = d.equals(date) ? "" : ` (${dayName(d).slice(0, 3)})`;
  return `${at(ctx, t)}${tag}`;
}

const PHASE_PRACTICAL: Record<Quarter, string> = {
  0: PRACTICAL.new,
  1: PRACTICAL.firstQuarter,
  2: PRACTICAL.full,
  3: PRACTICAL.lastQuarter,
};

function phaseEvent(ctx: Context, t: number, quarter: Quarter, date: Temporal.PlainDate): CalEvent {
  const z = zoneOf(ctx);
  const notes: string[] = [];
  const distance = moonDistance(t);
  let tag = "";
  if (quarter === 2 && distance < 360_000) {
    tag = " · supermoon";
    notes.push(
      `Supermoon, ${thousands(distance)} km away: slightly bigger and brighter, hard to tell by eye`,
    );
  } else if (quarter === 2 && distance > 405_000) {
    tag = " · micromoon";
    notes.push(`Micromoon, ${thousands(distance)} km away: the smallest full moons of the year`);
  }
  if (quarter === 0 || quarter === 2) {
    // A month's second full (blue) or new (black) moon, by the local calendar
    const month = Temporal.PlainDate.from({ year: date.year, month: date.month, day: 1 });
    const earlier = phasesBetween(midnight(month, z), t).filter((p) => p.kind === quarter);
    if (earlier.length) {
      tag += quarter === 2 ? " · blue moon" : " · black moon";
      notes.push(
        quarter === 2 ? "Blue moon: 2nd full moon this month" : "Black moon: 2nd new moon this month",
      );
    }
  }
  // The week's moons, Monday to Sunday, around the phase
  const monday = date.subtract({ days: date.dayOfWeek - 1 });
  const strip = Array.from({ length: 7 }, (_, i) =>
    moonEmoji(midnight(monday.add({ days: i }), z) + 22 * HOUR, ctx.place.lat),
  ).join("");
  const rises = moonEvents(ctx.place, midnight(date, z), midnight(date.add({ days: 1 }), z));
  // Two to a line, so three in a day (it happens) still fit
  const words = rises.map((e) => `${e.kind === "rise" ? "Moonrise" : "Moonset"} ${at(ctx, e.at)}`);
  const riseSet =
    words.length > 2 ? [words.slice(0, 2).join(" · "), words.slice(2).join(" · ")] : [words.join(" · ")];
  const lines = [
    practical(PHASE_PRACTICAL[quarter]),
    `${QUARTERS[quarter]} ${at(ctx, t)}, ${Math.round(moonLit(t))}% lit`,
    strip,
    ...riseSet.filter(Boolean),
    ...notes,
    ...aboutLines([ABOUT.newMoon, ABOUT.firstQuarter, ABOUT.fullMoon, ABOUT.lastQuarter][quarter]),
  ];
  return {
    kind: "phases",
    key: String(quarter),
    date,
    days: 1,
    shape: "instant",
    start: t,
    end: null,
    title: `${quarterEmoji(quarter, ctx.place.lat)} ${QUARTERS[quarter]}${tag}`,
    description: lines.join("\n"),
    data: { quarter, distance },
  };
}

// ---------------------------------------------------------------------------------------------
// Day events: facts, milestones, the week, progress

const FACT_TITLES: Record<Fact["kind"], string> = {
  sunrise_earliest: `${S.dawn} Sunrises start getting later`,
  sunrise_latest: `${S.dawn} Sunrises start getting earlier`,
  sunset_earliest: `${S.dusk} Sunsets start getting later`,
  sunset_latest: `${S.dusk} Sunsets start getting earlier`,
  twelve_hours_rising: `${S.balance} 12 hours of daylight`,
  twelve_hours_falling: `${S.balance} 12 hours of daylight`,
  midnight_sun_begins: `${S.sun} Midnight sun begins`,
  midnight_sun_ends: `${S.dusk} The sun sets again`,
  polar_night_begins: `${S.dark} Polar night begins`,
  polar_night_ends: `${S.dawn} The sun rises again`,
  white_nights_begins: `${S.dark} Nights stop getting fully dark`,
  white_nights_ends: `${S.dark} Fully dark nights return`,
  twilight_all_night_begins: `${S.dusk} Twilight lasts all night`,
  twilight_all_night_ends: `${S.dusk} Nights get darker again`,
  daylight_grows_fastest: `${S.daylight} Daylight grows fastest`,
  daylight_shrinks_fastest: `${S.daylight} Daylight shrinks fastest`,
  meteorological_spring: `${S.meteorological} Meteorological spring begins`,
  meteorological_summer: `${S.meteorological} Meteorological summer begins`,
  meteorological_autumn: `${S.meteorological} Meteorological autumn begins`,
  meteorological_winter: `${S.meteorological} Meteorological winter begins`,
};

function factPractical(ctx: Context, f: Fact): string {
  const sun = sunDay(ctx.place, f.date);
  const solstice = (summer: boolean) => {
    const winterMonth = ctx.place.lat >= 0 ? 12 : 6;
    const month = summer ? (winterMonth === 12 ? 6 : 12) : winterMonth;
    const o = octantsBetween(
      midnight(f.date.subtract({ days: 200 }), zoneOf(ctx)),
      midnight(f.date.add({ days: 200 }), zoneOf(ctx)),
    ).find((x) => x.kind % 2 === 0 && localDate(x.at, zoneOf(ctx)).month === month);
    return o ? shortDate(localDate(o.at, zoneOf(ctx))) : "the solstice";
  };
  switch (f.kind) {
    case "sunset_earliest":
      return `Earliest sunset of the year (${at(ctx, sun.sunset!)}): from tomorrow the evenings brighten, though days keep shortening until ${solstice(false)}.`;
    case "sunrise_latest":
      return `Latest sunrise of the year (${at(ctx, sun.sunrise!)}): from tomorrow the mornings brighten.`;
    case "sunrise_earliest":
      return `Earliest sunrise of the year (${at(ctx, sun.sunrise!)}): from tomorrow the mornings darken, though days keep lengthening until ${solstice(true)}.`;
    case "sunset_latest":
      return `Latest sunset of the year (${at(ctx, sun.sunset!)}): from tomorrow the evenings darken.`;
    case "twelve_hours_rising":
      return "From now the days are longer than the nights.";
    case "twelve_hours_falling":
      return "From now the nights are longer than the days.";
    case "midnight_sun_begins":
      return `The sun stays up around the clock for ${f.days} days.`;
    case "midnight_sun_ends":
      return "The first sunset after the midnight sun.";
    case "polar_night_begins":
      return `The sun stays below the horizon for ${f.days} days; twilight around noon is the only light.`;
    case "polar_night_ends":
      return "The first sunrise after polar night: a few minutes on the horizon around noon.";
    case "white_nights_begins":
      return `Twilight lingers all night for ${f.days} nights: no fully dark sky, the faintest stars stay hidden.`;
    case "white_nights_ends":
      return "Fully dark nights again tonight: the faint stars come back.";
    case "twilight_all_night_begins":
      return `Light enough to see outdoors all night, for ${f.days} nights.`;
    case "twilight_all_night_ends":
      return "Nights get properly dark again: you need a torch around midnight.";
    case "daylight_grows_fastest":
      return `Daylight grows fastest today: ${signed(f.change!)} on yesterday.`;
    case "daylight_shrinks_fastest":
      return `Daylight shrinks fastest today: ${signed(f.change!)} on yesterday.`;
    case "meteorological_spring":
      return "The start of the three spring months, as weather services count seasons.";
    case "meteorological_summer":
      return "The start of the three warmest months on average.";
    case "meteorological_autumn":
      return "The start of the three autumn months, as weather services count seasons.";
    case "meteorological_winter":
      return "The start of the three coldest months on average.";
  }
}

const MILESTONE_TITLES: Record<Milestone["kind"], (h: number) => string> = {
  sunset_after: (h) => `${S.dusk} First sunset after ${h}:00`,
  sunset_before: (h) => `${S.dusk} First sunset before ${h}:00`,
  sunrise_before: (h) => `${S.dawn} First sunrise before ${String(h).padStart(2, "0")}:00`,
  sunrise_after: (h) => `${S.dawn} First sunrise after ${String(h).padStart(2, "0")}:00`,
  daylight_over: (h) => `${S.daylight} Over ${h} hours of daylight`,
  daylight_under: (h) => `${S.daylight} Under ${h} hours of daylight`,
};

function dayEvents(
  ctx: Context,
  kinds: Set<Kind>,
  date: Temporal.PlainDate,
  extra: { milestones: Milestone[] },
  out: CalEvent[],
): void {
  const z = zoneOf(ctx);
  const start = midnight(date, z);
  const add = (e: Omit<CalEvent, "date" | "shape" | "start" | "end" | "days"> & { days?: number }) =>
    out.push({ date, shape: "day", start, end: null, days: 1, ...e });
  if (kinds.has("facts"))
    for (const f of factsOn(ctx.place, date))
      add({
        kind: "facts",
        key: f.kind,
        title: FACT_TITLES[f.kind],
        description: practical(factPractical(ctx, f)),
        data: { ...f, date: f.date.toString() },
      });
  if (kinds.has("milestones"))
    for (const m of extra.milestones.filter((x) => x.date.equals(date))) {
      const since = m.since ? `The first since ${shortDate(m.since)}` : "The first in over a year";
      const why = m.clockChange ? ", with the clock change" : "";
      add({
        kind: "milestones",
        key: `${m.kind}-${m.hour}`,
        title: MILESTONE_TITLES[m.kind](m.hour),
        description: practical(`${since}${why}.`),
        data: { ...m, date: m.date.toString(), since: m.since?.toString() ?? null },
      });
    }
  if (kinds.has("progress")) {
    const p = progress(date);
    add({
      kind: "progress",
      key: "",
      title: p.title,
      description: p.description + countdown(ctx, date),
      data: {},
    });
  }
  if (kinds.has("week") && date.dayOfWeek === 7)
    add({ kind: "week", key: "", days: 7, ...weekText(ctx, date) });
}

/** Days to the next solstice or equinox: a line under the progress text. */
function countdown(ctx: Context, date: Temporal.PlainDate): string {
  const z = zoneOf(ctx);
  const next = octantsBetween(midnight(date.add({ days: 1 }), z), midnight(date.add({ days: 100 }), z)).find(
    (o) => o.kind % 2 === 0,
  );
  if (!next) return "";
  const days = localDate(next.at, z).since(date).days;
  return `\n\n${seasonSymbol(ctx, next.kind)} ${days} day${days === 1 ? "" : "s"} to the ${seasonName(ctx, next.kind).toLowerCase()}`;
}

function weekText(
  ctx: Context,
  sunday: Temporal.PlainDate,
): { title: string; description: string; data: Record<string, unknown> } {
  const days = Array.from({ length: 7 }, (_, i) => sunDay(ctx.place, sunday.add({ days: i })));
  const first = days[0]!;
  const last = days[6]!;
  const change = last.daylight - first.daylight;
  const symbol = change >= 0 ? S.rising : S.falling;
  const title = `${symbol} ${duration(change)} ${change >= 0 ? "more" : "less"} daylight this week`;
  const lines = ["Sunday → Saturday"];
  if (first.sunrise && last.sunrise)
    lines.push(`Sunrise ${at(ctx, first.sunrise)} → ${at(ctx, last.sunrise)}`);
  if (first.sunset && last.sunset) lines.push(`Sunset ${at(ctx, first.sunset)} → ${at(ctx, last.sunset)}`);
  lines.push(`Daylight ${duration(first.daylight)} → ${duration(last.daylight)}`);
  const z = zoneOf(ctx);
  const phases = phasesBetween(midnight(sunday, z), midnight(sunday.add({ days: 7 }), z));
  for (const p of phases)
    lines.push(
      `${quarterEmoji(p.kind, ctx.place.lat)} ${QUARTERS[p.kind]} ${dayName(localDate(p.at, z))} ${at(ctx, p.at)}`,
    );
  return { title, description: lines.join("\n"), data: { change } };
}

// ---------------------------------------------------------------------------------------------
// Range kinds: computed once for the whole feed window

function seasonSymbol(ctx: Context, octant: Octant): string {
  const north = [S.spring, S.spring, S.summer, S.summer, S.autumn, S.autumn, S.winter, S.winter];
  const i = ctx.place.lat >= 0 ? octant : (octant + 4) % 8;
  return north[i]!;
}

function seasonName(ctx: Context, octant: Octant): string {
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

function rangeEvents(
  ctx: Context,
  kinds: Set<Kind>,
  first: Temporal.PlainDate,
  last: Temporal.PlainDate,
  out: CalEvent[],
): void {
  const z = zoneOf(ctx);
  const from = midnight(first, z);
  const to = midnight(last.add({ days: 1 }), z);
  const dateOf = (t: number) => localDate(t, z);

  if (kinds.has("seasons") || kinds.has("crossquarter"))
    for (const o of octantsBetween(from, to)) {
      const kind: Kind = o.kind % 2 === 0 ? "seasons" : "crossquarter";
      if (!kinds.has(kind)) continue;
      const date = dateOf(o.at);
      const sun = sunDay(ctx.place, date);
      const name = seasonName(ctx, o.kind);
      const line =
        kind === "crossquarter"
          ? "Halfway between the equinox and the solstice."
          : name.includes("equinox")
            ? `Day and night almost equal: ${duration(sun.daylight)} of daylight.`
            : name.startsWith(ctx.place.lat >= 0 === (o.kind === 2) ? "Summer" : "Winter")
              ? `${name.startsWith("Summer") ? "Longest" : "Shortest"} day: ${duration(sun.daylight)} of daylight. From tomorrow days get ${name.startsWith("Summer") ? "shorter" : "longer"}.`
              : `${duration(sun.daylight)} of daylight.`;
      out.push({
        kind,
        key: String(o.kind),
        date,
        days: 1,
        shape: "instant",
        start: o.at,
        end: null,
        title: `${seasonSymbol(ctx, o.kind)} ${name}`,
        description: [practical(line), ...aboutLines(ABOUT[kind])].join("\n"),
        data: { octant: o.kind },
      });
    }
  if (kinds.has("seasons"))
    for (const a of earthApsides(from, to))
      out.push({
        kind: "seasons",
        key: a.kind,
        date: dateOf(a.at),
        days: 1,
        shape: "instant",
        start: a.at,
        end: null,
        title: `${S.earth} Earth ${a.kind === "perihelion" ? "closest to" : "farthest from"} the sun`,
        description: practical(
          `${(a.distance / 1e6).toFixed(1)} million km away: the seasons come from the Earth's tilt, not its distance.`,
        ),
        data: { distance: a.distance },
      });
  if (kinds.has("clocks"))
    for (const c of clockChanges(z, from, to)) {
      const forward = c.after > c.before;
      const amount = duration(Math.abs(c.after - c.before));
      out.push({
        kind: "clocks",
        key: "",
        date: c.date,
        days: 1,
        shape: "instant",
        start: c.at,
        end: null,
        title: `${forward ? TITLES.clocksForward : TITLES.clocksBack} ${amount.replace("h 00m", " h")}`,
        description: [
          practical(
            fill(forward ? PRACTICAL.clocksForward : PRACTICAL.clocksBack, c.from.toString().slice(0, 5)),
          ),
          ...aboutLines(ABOUT.clocks),
        ].join("\n"),
        data: { before: c.before, after: c.after },
      });
    }
  if (kinds.has("align") && ctx.align.length)
    for (const a of alignmentEvents(ctx.place, ctx.align, first, last)) {
      const what = a.alignment.name ?? `${Math.round(a.alignment.bearing)}°`;
      out.push({
        kind: "align",
        key: `${a.side}-${a.alignment.bearing}`,
        date: a.date,
        days: 1,
        shape: "instant",
        start: a.at,
        end: null,
        title: `${S.align} ${a.side === "sunrise" ? "Sunrise" : "Sunset"} ${a.alignment.name ? "along" : "at"} ${what}`,
        description: timed(ctx, "align", a.at, [
          practical(
            fill(
              PRACTICAL.align,
              at(ctx, a.at),
              a.side === "sunrise" ? "rising" : "setting",
              a.alignment.name ?? `a bearing of ${what}`,
            ),
          ),
        ]),
        data: { bearing: a.alignment.bearing, azimuth: a.azimuth, altitude: a.altitude },
      });
    }
  if (kinds.has("lunar-eclipse"))
    for (const e of lunarEclipses(ctx.place, from, to)) {
      const total = e.kind === "total";
      const look = total ? "the moon turns dark red" : "a dark bite out of the moon";
      const where = moonPosition(ctx.place, e.peak);
      out.push({
        kind: "lunar-eclipse",
        key: "",
        date: dateOf(e.visibleFrom),
        days: 1,
        shape: "period",
        start: e.visibleFrom,
        end: e.visibleTo,
        title: total
          ? `${S.totalLunarEclipse} Total lunar eclipse`
          : `${moonEmoji(e.peak, ctx.place.lat)} Partial lunar eclipse`,
        description: timed(
          ctx,
          "lunar-eclipse",
          e.visibleFrom,
          [
            practical(
              fill(
                PRACTICAL.lunarEclipse,
                look,
                at(ctx, e.peak),
                height(where.altitude),
                compass(where.azimuth),
              ),
            ),
            `${Math.round(e.obscuration * 100)}% of the moon in the Earth's shadow at ${at(ctx, e.peak)}`,
            ...(e.totalBegin && e.totalEnd
              ? [`Totality ${at(ctx, e.totalBegin)}–${at(ctx, e.totalEnd)}`]
              : []),
          ],
          total ? ABOUT.totalLunarEclipse : ABOUT.partialLunarEclipse,
        ),
        data: { ...e },
      });
    }
  if (kinds.has("solar-eclipse"))
    for (const e of solarEclipses(ctx.place, from, to)) {
      const percent = Math.round(e.obscuration * 100);
      const name = e.kind === "partial" ? "Partial" : e.kind === "annular" ? "Annular" : "Total";
      out.push({
        kind: "solar-eclipse",
        key: "",
        date: dateOf(e.visibleFrom),
        days: 1,
        shape: "period",
        start: e.visibleFrom,
        end: e.visibleTo,
        title: `${S.solarEclipse} ${name} solar eclipse, ${percent}%`,
        description: [
          ECLIPSE_SAFETY,
          practical(fill(PRACTICAL.solarEclipse, percent, at(ctx, e.peak))),
          `Visible ${at(ctx, e.visibleFrom)}–${at(ctx, e.visibleTo)}`,
          `Sun ${height(e.peakAltitude)} at the peak`,
          ...(e.centralBegin && e.centralEnd
            ? [
                `${name === "Total" ? "Totality" : "Ring of fire"} ${at(ctx, e.centralBegin)}–${at(ctx, e.centralEnd)}`,
              ]
            : []),
          ...aboutLines(ABOUT["solar-eclipse"]),
        ].join("\n"),
        data: { ...e },
      });
    }
  if (kinds.has("showers"))
    for (const s of showerNights(ctx.place, from, to, ctx.sky)) {
      const rate = Math.round(s.best.rate);
      out.push({
        kind: "showers",
        key: s.name.toLowerCase().replace(/[^a-z]+/g, "-"),
        date: s.date,
        days: 1,
        shape: "period",
        start: s.from,
        end: s.to,
        title: `${S.meteor} ${s.name}, ~${rate} an hour`,
        description: timed(ctx, "showers", s.from, [
          practical(
            fill(
              PRACTICAL.showers,
              rate,
              at(ctx, s.best.at),
              height(s.best.radiantAltitude),
              compass(s.best.radiantAzimuth),
            ),
          ),
          ...(s.moonUp ? [`Moon up, ${Math.round(s.moonLit)}% lit: fewer meteors`] : []),
        ]),
        data: { ...s, date: s.date.toString() },
      });
    }
  if (kinds.has("crescent"))
    for (const c of crescents(ctx.place, from, to)) {
      const young = c.kind === "young";
      const where = compass(c.best.azimuth);
      out.push({
        kind: "crescent",
        key: c.kind,
        date: c.date,
        days: 1,
        shape: "period",
        start: c.from,
        end: c.to,
        title: `${moonEmoji(c.best.at, ctx.place.lat)} ${young ? "First" : "Last"} crescent`,
        description: timed(ctx, "crescent", c.from, [
          practical(fill(young ? PRACTICAL.crescentYoung : PRACTICAL.crescentOld, where)),
          `Best at ${at(ctx, c.best.at)}, ${Math.round(c.best.altitude)}° up in the ${where}`,
          `${Math.round(c.lit)}% lit, ${Math.abs(Math.round(c.age))} h ${young ? "after" : "before"} new moon`,
          c.best.class === "A" ? "Easy to see" : "Visible in a clear sky",
        ]),
        data: { ...c, date: c.date.toString() },
      });
    }
}

// ---------------------------------------------------------------------------------------------

/** All events of the given kinds from `first` to `last` (inclusive), in time order. */
export function feedEvents(
  ctx: Context,
  kinds: Set<Kind>,
  first: Temporal.PlainDate,
  last: Temporal.PlainDate,
): CalEvent[] {
  const out: CalEvent[] = [];
  const extra = { milestones: kinds.has("milestones") ? milestones(ctx.place, first, last) : [] };
  for (let d = first; Temporal.PlainDate.compare(d, last) <= 0; d = d.add({ days: 1 })) {
    sunEvents(ctx, kinds, d, out);
    nightSkyEvents(ctx, kinds, d, out);
    moonEventsOf(ctx, kinds, d, out);
    dayEvents(ctx, kinds, d, extra, out);
  }
  rangeEvents(ctx, kinds, first, last, out);
  return withWeather(ctx, out).sort((a, b) => a.start - b.start || a.kind.localeCompare(b.kind));
}

// ---------------------------------------------------------------------------------------------
// Weather: sights the forecast says clouds will hide are left out; the rest say what it expects

/** Sights: left out when the forecast says clouds hide them. */
const SIGHTS: Partial<Record<Kind, SightClass | "planet">> = {
  planets: "planet",
  showers: "faint",
  crescent: "faint",
  moonless: "faint",
  "golden-morning": "bright",
  "golden-evening": "bright",
  "blue-morning": "bright",
  "blue-evening": "bright",
  align: "bright",
};

/** Times that hold under any sky, but whose 💡 line describes a clear one: when the forecast says
 * clouds will hide the sun or the stars, a ☁️ line under it says what changes. An instant is judged
 * over the half hour either side of it. */
const UNDER_CLOUD: Partial<Record<Kind, { cls: SightClass; line: string }>> = {
  sunrise: { cls: "bright", line: WEATHER.noGlare },
  sunset: { cls: "bright", line: WEATHER.noGlare },
  noon: { cls: "bright", line: WEATHER.noShadows },
  "civil-dawn": { cls: "bright", line: WEATHER.darkerDawn },
  "civil-dusk": { cls: "bright", line: WEATHER.darkerDusk },
  "nautical-dawn": { cls: "faint", line: WEATHER.noStars },
  "nautical-dusk": { cls: "faint", line: WEATHER.noStars },
  "astro-dawn": { cls: "faint", line: WEATHER.noStars },
  "astro-dusk": { cls: "faint", line: WEATHER.noStars },
  dark: { cls: "faint", line: WEATHER.noStars },
};

/** Worth knowing under any sky, so kept, with what the forecast expects. */
const NOTED: Partial<Record<Kind, SightClass>> = {
  "lunar-eclipse": "bright",
  "solar-eclipse": "bright",
  moonrise: "bright",
  moonset: "bright",
  moonup: "bright",
};

/** A planet's class by its brightness. */
export function planetClass(magnitude: number): SightClass {
  return magnitude <= BRIGHT_SIGHT_MAGNITUDE ? "bright" : "faint";
}

/** The ☁️ line for a sight or a noted event, or null for none. */
function cloudLine(ctx: Context, weather: SightWeather, noted: boolean): string | null {
  const issued = ctx.forecast ? at(ctx, ctx.forecast.issued) : "";
  const span = ([a, b]: [number, number]) => `${at(ctx, a)}–${at(ctx, b)}`;
  switch (weather.state) {
    case "unknown":
      return noted ? null : `${S.cloud} ${WEATHER.unknown}`;
    case "clear":
      return `${S.cloud} ${fill(WEATHER.clear, "", issued)}`;
    case "hidden":
      return noted ? `${S.cloud} ${fill(WEATHER.hidden, "", issued)}` : null;
    case "gaps": {
      const spells = weather.spells.slice(0, 2).map(span);
      return `${S.cloud} ${spells.length > 1 ? fill(WEATHER.spells, spells.join(", ")) : fill(WEATHER.spell, spells[0]!)}`;
    }
  }
}

/** The span the forecast is judged over: a period's own, the half hour either side of an instant. */
function spanOf(e: CalEvent): [number, number] {
  return e.end === null ? [e.start - 1800, e.start + 1800] : [e.start, e.end];
}

/** A time that holds under any sky, told what the clouds will do to it. */
function underCloud(ctx: Context, e: CalEvent, rule: { cls: SightClass; line: string }): CalEvent {
  if (!e.description || sightWeather(ctx.forecast, rule.cls, ...spanOf(e)).state !== "hidden") return e;
  const lines = e.description.split("\n");
  lines.splice(lines.findIndex((l) => l.startsWith(S.practical)) + 1, 0, `${S.cloud} ${rule.line}`);
  return { ...e, description: lines.join("\n") };
}

/** Leaves out the sights clouds will hide, and adds the forecast's line under the 💡 line of the
 * rest. Without a forecast at all (weather off, or none to be had), nothing changes. */
function withWeather(ctx: Context, events: CalEvent[]): CalEvent[] {
  if (ctx.forecast === undefined) return events;
  const out: CalEvent[] = [];
  for (const e of events) {
    if (e.kind === "daily") {
      out.push(e);
      continue;
    }
    const sight = SIGHTS[e.kind];
    const noted = NOTED[e.kind];
    const dimmed = UNDER_CLOUD[e.kind];
    if (dimmed) {
      out.push(underCloud(ctx, e, dimmed));
      continue;
    }
    if (!sight && !noted) {
      out.push(e);
      continue;
    }
    const cls = sight === "planet" ? planetClass(e.data.magnitude as number) : (sight ?? noted)!;
    const weather = sightWeather(ctx.forecast, cls, ...spanOf(e));
    if (sight && weather.state === "hidden") continue;
    const line = cloudLine(ctx, weather, !sight);
    if (!line || !e.description) {
      out.push(e);
      continue;
    }
    const lines = e.description.split("\n");
    const i = lines.findIndex((l) => l.startsWith(S.practical));
    lines.splice(i + 1, 0, line);
    out.push({ ...e, description: lines.join("\n") });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Daily events: one all-day event per date for the kinds a feed sums up instead of listing

/** Kinds the timeline already shows (moon up as its rise and set, daylight and night as its summaries). */
const IN_TIMELINE: ReadonlySet<Kind> = new Set<Kind>([
  ...(Object.keys(BANDS) as BandKind[]),
  "sunrise",
  "sunset",
  "noon",
  "dark",
  "moonless",
  "planets",
  "moonrise",
  "moonset",
  "moonup",
  "phases",
  "daylight",
  "night",
]);

/** Kinds rare enough to lead a daily event's title, in that order. */
const HEADLINE: Kind[] = [
  "solar-eclipse",
  "lunar-eclipse",
  "phases",
  "showers",
  "seasons",
  "crossquarter",
  "clocks",
  "align",
  "crescent",
];

function withTime(ctx: Context, e: CalEvent): string {
  return e.shape === "instant" ? `${e.title} ${at(ctx, e.start)}` : e.title;
}

/** "🌓 First Quarter 23:56 · ☀️ 07:52–16:38 · 🪐 Saturn, Jupiter": what the date holds, rarest first. */
function dailyTitle(ctx: Context, items: CalEvent[]): string {
  const all = (k: Kind) => items.filter((e) => e.kind === k);
  const one = (k: Kind) => items.find((e) => e.kind === k);
  const parts = HEADLINE.flatMap((k) => all(k).map((e) => withTime(ctx, e)));
  // The day in time order: first light, the sun's span, last light, then its length
  const dawn = one("civil-dawn");
  const rise = one("sunrise");
  const set = one("sunset");
  const dusk = one("civil-dusk");
  if (dawn) parts.push(fill(TITLES.dailyFirstLight, at(ctx, dawn.start)));
  if (rise && set) parts.push(`${S.sun} ${at(ctx, rise.start)}–${at(ctx, set.start)}`);
  else if (rise ?? set) parts.push(withTime(ctx, (rise ?? set)!));
  if (dusk) parts.push(fill(TITLES.dailyLastLight, at(ctx, dusk.end!)));
  const daylight = one("daylight");
  if (daylight) parts.push(daylight.title.replace(/ daylight.*$/, ""));
  else for (const e of all("night")) parts.push(e.title);
  const planets = all("planets").map((e) => e.title.slice(S.planet.length + 1).split(",")[0]!);
  if (planets.length) parts.push(`${S.planet} ${planets.join(", ")}`);
  const moon = one("moonup");
  if (moon && !one("phases")) parts.push(moon.title);
  if (!parts.length) parts.push(withTime(ctx, items[0]!));
  return parts.join(" · ");
}

/** A date's daily event: what the timeline doesn't show (its name, then its time and any detail
 * from its title indented: "  19:59–06:07, ~133 an hour"), then the 📊 bar and the whole day's
 * timeline with the feed's kinds marked 👉. */
export function dailyEvents(
  ctx: Context,
  kinds: Set<Kind>,
  first: Temporal.PlainDate,
  last: Temporal.PlainDate,
): CalEvent[] {
  if (!kinds.size) return [];
  const byDate = new Map<string, CalEvent[]>();
  for (const e of feedEvents({ ...ctx, bare: true }, kinds, first, last)) {
    const list = byDate.get(e.date.toString()) ?? [];
    list.push(e);
    byDate.set(e.date.toString(), list);
  }
  // Marks pick out the feed's kinds; a feed that sums up everything marks nothing
  const mark = new Set(kinds);
  if (kinds.has("moonup")) for (const k of ["moonrise", "moonset"] as const) mark.add(k);
  if ([...IN_TIMELINE].every((k) => mark.has(k))) mark.clear();
  const out: CalEvent[] = [];
  for (const [d, items] of byDate) {
    const date = Temporal.PlainDate.from(d);
    if (Temporal.PlainDate.compare(date, first) < 0 || Temporal.PlainDate.compare(date, last) > 0) continue;
    const lines = items
      .filter((e) => e.kind !== "daily" && !IN_TIMELINE.has(e.kind))
      .flatMap((e) => {
        if (e.shape === "day") return [e.title];
        const [name, ...detail] = e.title.split(", ");
        const time = `${at(ctx, e.start)}${e.end === null ? "" : `–${at(ctx, e.end)}`}`;
        return [name!, `  ${[time, ...detail].join(", ")}`];
      });
    lines.push(
      ...barLines(ctx, date),
      ...timelineLines(ctx.place, date, "morning", undefined, BAND_NOTES, mark, ctx.forecast),
      ...closing(ctx, date, "morning", true),
      ...timelineLines(ctx.place, date, "evening", undefined, BAND_NOTES, mark, ctx.forecast),
      ...closing(ctx, date, "evening", true),
    );
    out.push({
      kind: "daily",
      key: "",
      date,
      days: 1,
      shape: "day",
      start: midnight(date, zoneOf(ctx)),
      end: null,
      title: dailyTitle(ctx, items),
      description: lines.join("\n"),
      data: { kinds: [...new Set(items.map((e) => e.kind))] },
    });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** The event's UID: its kind, date and key, and a keyed hash of the place (no coordinates). */
export function uid(ctx: Context, e: CalEvent): string {
  const place = createHmac("sha256", ctx.secret).update(placeKey(ctx.place)).digest("hex").slice(0, 8);
  const date = e.date.toString().replaceAll("-", "");
  return `${e.kind}-${date}${e.key ? `-${e.key}` : ""}-${place}@almanac`;
}

export { KINDS };
