// The sun's events for a date: sunrise, sunset, noon, daylight and night, the twilights and the
// photographers' hours.
import { duration } from "../../render/format.ts";
import { SYMBOLS as S } from "../../render/symbols.ts";
import { PRACTICAL, TITLES, TWILIGHT_MOMENTS, fill } from "../../render/texts.ts";
import { DAY } from "../../sky/astro.ts";
import { moonEmoji } from "../../sky/moon.ts";
import { sunDay } from "../../sky/sun.ts";
import { compass } from "../../sky/visibility.ts";
import { band, BANDS, type BandKind } from "../bands.ts";
import { MORNING, type Kind } from "../kinds.ts";
import { dayShares } from "../blocks.ts";
import {
  type Context,
  type CalEvent,
  zoneOf,
  at,
  midnight,
  timed,
  daylightAbout,
  practical,
} from "./common.ts";

export function sunEvents(ctx: Context, kinds: Set<Kind>, date: Temporal.PlainDate, out: CalEvent[]): void {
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
