// Weather events: one all-day event per date the forecast covers, the next seven days, with the
// temperatures and the weather that marks the day in the title, and what it means in practice.
import { clock } from "../../render/format.ts";
import { SYMBOLS as S } from "../../render/symbols.ts";
import { ABOUT, FORECAST, fill } from "../../render/texts.ts";
import { dayWeather, RAIN_LIKELY, type DayWeather } from "../../weather/day.ts";
import { cloudLine } from "../blocks.ts";
import type { Kind } from "../kinds.ts";
import { aboutLines, midnight, practical, zoneOf, type CalEvent, type Context } from "./common.ts";

/** When rain is likely to start, or null if it's likely already when the day begins. */
function rainStart(ctx: Context, w: DayWeather, date: Temporal.PlainDate): string | null {
  if (w.rainFrom === null || w.rainFrom - midnight(date, zoneOf(ctx)) < 3600) return null;
  return clock(w.rainFrom, zoneOf(ctx));
}

/** Kinds of weather that are rain (or snow) already: no "rain 60%" after their words. */
const WET = new Set(["thunderstorms", "snow", "rain", "showers", "drizzle"]);

/** Hot from this many degrees; gusts worth a warning from this many km/h. */
const HOT = 32;
const WINDY = 60;

export function weatherTitle(ctx: Context, w: DayWeather, date: Temporal.PlainDate): string {
  const head = `${w.kind.icon} ${w.max}° / ${w.min}°`;
  const when = rainStart(ctx, w, date);
  if (when === null) return w.rainChance >= 30 ? `${head}, ${fill(FORECAST.rain, w.rainChance)}` : head;
  const template =
    w.kind.words === "thunderstorms"
      ? FORECAST.stormsFrom
      : w.kind.words === "snow"
        ? FORECAST.snowFrom
        : FORECAST.rainFrom;
  return `${head}, ${fill(template, w.rainChance, when)}`;
}

/** What the day means in practice: the first that applies, storms before rain before heat. */
export function weatherAdvice(ctx: Context, w: DayWeather, date: Temporal.PlainDate): string {
  const from = rainStart(ctx, w, date);
  const likely = w.rainFrom !== null;
  if (w.kind.words === "thunderstorms" && likely)
    return fill(FORECAST.thunder, from ?? "the start of the day");
  if (w.kind.words === "snow" && likely) return fill(FORECAST.snow, from ?? "the start of the day");
  if (likely) return from ? fill(FORECAST.umbrella, from) : FORECAST.umbrellaAllDay;
  if (w.max >= HOT) return fill(FORECAST.heat, w.max);
  if (w.gusts >= WINDY) return fill(FORECAST.wind, w.gusts);
  if (w.min <= 0) return FORECAST.frost;
  if (w.kind.words === "fog") return FORECAST.fog;
  return fill(FORECAST.dry, w.max, clock(w.warmest, zoneOf(ctx)));
}

export function weatherEvents(
  ctx: Context,
  kinds: Set<Kind>,
  date: Temporal.PlainDate,
  out: CalEvent[],
): void {
  if (!kinds.has("weather")) return;
  const w = dayWeather(ctx.forecast, ctx.place, date);
  if (!w) return;
  // "⛈️ Afternoon 8°–12°, storms 70%"; a dry part's words, or its rain chance when that's real
  const parts = w.parts.map((p) => {
    const temps = p.min === p.max ? `${p.max}°` : `${p.min}°–${p.max}°`;
    const words = p.kind.words === "thunderstorms" ? "storms" : p.kind.words;
    const weather = WET.has(p.kind.words)
      ? `${words} ${p.rainChance}%`
      : p.rainChance >= 30
        ? `rain ${p.rainChance}%`
        : words;
    return `${p.kind.icon} ${p.name} ${temps}, ${weather}`;
  });
  const lines = [
    practical(weatherAdvice(ctx, w, date)),
    ...parts,
    w.rain >= 0.2 ? fill(FORECAST.totals, w.rain, w.gusts) : fill(FORECAST.gusts, w.gusts),
    ...cloudLine(ctx.place, date, ctx.forecast),
    `${S.forecast} ${fill(FORECAST.issued, clock(ctx.forecast!.issued, zoneOf(ctx)))}`,
    ...aboutLines(ABOUT.weather),
  ];
  out.push({
    kind: "weather",
    key: "",
    date,
    days: 1,
    shape: "day",
    start: midnight(date, zoneOf(ctx)),
    end: null,
    title: weatherTitle(ctx, w, date),
    description: lines.join("\n"),
    data: {
      min: w.min,
      max: w.max,
      rainChance: w.rainChance,
      rain: w.rain,
      gusts: w.gusts,
      weather: w.kind.words,
      likely: w.rainChance >= RAIN_LIKELY,
    },
  });
}
