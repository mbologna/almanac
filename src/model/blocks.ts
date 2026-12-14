// The day's and the night's numbers, carried by the Daylight and Night events, by the event nearest
// sunrise or sunset in a feed without them, and by daily events: the length and its share, the
// change since yesterday, a track between the year's extremes, the turn ahead and the date on the
// other side of the solstice that's as long. The night adds what the moon does to it.
import { extremes, bounds, lengthOn, mirror, nextTurn, shares, track, type Span } from "../calendar/year.ts";
import { clock, duration, shortDate, signed } from "../render/format.ts";
import { SYMBOLS as S } from "../render/symbols.ts";
import { BLOCKS, WEATHER, fill } from "../render/texts.ts";
import { sightWeather, type Forecast } from "../weather/forecast.ts";
import { darkWindow, moonlessWithin } from "../sky/darkness.ts";
import { moonEmoji, moonLit } from "../sky/moon.ts";
import type { Place } from "../sky/place.ts";
import { sunDay } from "../sky/sun.ts";

/** The date's share of daylight and of night, of its solar day. */
export function dayShares(place: Place, date: Temporal.PlainDate): [number, number] {
  const sun = sunDay(place, date);
  return shares(sun.daylight, sun.day.end - sun.day.start);
}

/** "52s shorter than yesterday", "same length as last night". Seconds under 10 minutes, as the
 * old calendar gave them. */
function change(today: number, before: number, span: Span): string {
  const diff = Math.round(today - before);
  const then = span === "day" ? BLOCKS.yesterday : BLOCKS.lastNight;
  if (Math.abs(diff) < 1) return fill(BLOCKS.same, then);
  return fill(diff > 0 ? BLOCKS.longer : BLOCKS.shorter, duration(diff), then);
}

function yearLines(place: Place, date: Temporal.PlainDate, span: Span, length: number): string[] {
  const lines: string[] = [];
  const range = bounds(place, date.year, span);
  if (range)
    lines.push(`${BLOCKS.year} ${duration(range[0])} ${track(length, ...range)} ${duration(range[1])}`);
  if (!extremes(place, date.year, span)) return lines;
  const turn = nextTurn(place, date, span);
  if (turn) {
    const which = span === "day" ? BLOCKS.days[turn.kind] : BLOCKS.nights[turn.kind];
    if (turn.days === 0) lines.push(which.today);
    else {
      // How far there is to go: only in the run-up, under an hour; the track shows the rest
      const diff = turn.length - length;
      const when = turn.days === 1 ? BLOCKS.tomorrow : fill(BLOCKS.inDays, turn.days);
      lines.push(
        `${fill(which.ahead, shortDate(turn.date), when)}${Math.abs(diff) >= 30 && Math.abs(diff) < 3600 ? `: ${signed(diff)}` : ""}`,
      );
    }
  }
  const twin = mirror(place, date, span);
  if (twin) lines.push(fill(span === "day" ? BLOCKS.mirrorDay : BLOCKS.mirrorNight, shortDate(twin)));
  return lines;
}

/** The day's numbers, or null when the sun doesn't rise or set (polar days carry their own text). */
export function dayBlock(place: Place, date: Temporal.PlainDate): string[] | null {
  const sun = sunDay(place, date);
  if (sun.sunrise === null || sun.sunset === null) return null;
  const [share] = dayShares(place, date);
  const yesterday = sunDay(place, date.subtract({ days: 1 }));
  return [
    fill(BLOCKS.dayHead, S.daylight, duration(sun.daylight), share),
    change(sun.daylight, yesterday.daylight, "day"),
    ...yearLines(place, date, "day", sun.daylight),
  ];
}

/** The night's numbers, what the moon does to it and what the forecast expects of it, or null
 * without a sunset and a sunrise. */
export function nightBlock(
  place: Place,
  date: Temporal.PlainDate,
  forecast?: Forecast | null,
): string[] | null {
  const length = lengthOn(place, date, "night");
  const before = lengthOn(place, date.subtract({ days: 1 }), "night");
  if (length === null) return null;
  const sun = sunDay(place, date);
  const [, share] = dayShares(place, date);
  const emoji = moonEmoji(sun.day.end, place.lat);
  return [
    fill(BLOCKS.nightHead, emoji, duration(length), share),
    ...(before === null ? [] : [change(length, before, "night")]),
    ...yearLines(place, date, "night", length),
    ...moonLine(place, date),
    ...cloudLine(place, date, forecast),
  ];
}

/** The forecast for the dark hours (sunset to sunrise in a night that never gets dark), if it
 * reaches that far: clear all night, cloudy all night, or the clear spells. */
export function cloudLine(place: Place, date: Temporal.PlainDate, forecast?: Forecast | null): string[] {
  if (!forecast) return [];
  const sun = sunDay(place, date);
  const next = sunDay(place, date.add({ days: 1 }));
  const dark = darkWindow(place, date);
  const from = dark?.from ?? sun.sunset;
  const to = dark?.to ?? next.sunrise;
  if (from === null || to === null) return [];
  const w = sightWeather(forecast, "faint", from, to);
  const issued = clock(forecast.issued, place.zone);
  const span = ([a, b]: [number, number]) => `${clock(a, place.zone)}–${clock(b, place.zone)}`;
  switch (w.state) {
    case "unknown":
      return [];
    case "clear":
      return [`${S.cloud} ${fill(WEATHER.nightClear, "", issued)}`];
    case "hidden":
      return [`${S.cloud} ${fill(WEATHER.nightCloudy, "", issued)}`];
    case "gaps": {
      const spells = w.spells.slice(0, 2).map(span);
      return [`${S.cloud} ${fill(spells.length > 1 ? WEATHER.spells : WEATHER.spell, spells.join(", "))}`];
    }
  }
}

/** What the moon does to the dark hours, in one line; none for a night that never gets dark. */
export function moonLine(place: Place, date: Temporal.PlainDate): string[] {
  const dark = darkWindow(place, date);
  if (!dark) return [];
  const free = moonlessWithin(place, dark);
  const moonless = free.reduce((a, w) => a + w.to - w.from, 0);
  if (moonless >= dark.to - dark.from - 60) return [BLOCKS.moonAbsent];
  const lit = Math.round(moonLit((dark.from + dark.to) / 2));
  return [fill(lit < 25 ? BLOCKS.moonThin : lit <= 75 ? BLOCKS.moonHalf : BLOCKS.moonBright, lit)];
}
