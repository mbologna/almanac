// Weather: sights the forecast says clouds will hide are left out; the rest say what it expects,
// and times that hold under any sky say what cloud changes.
import { SYMBOLS as S } from "../../render/symbols.ts";
import { WEATHER, fill } from "../../render/texts.ts";
import { sightWeather, type SightWeather } from "../../weather/forecast.ts";
import { BRIGHT_SIGHT_MAGNITUDE, type SightClass } from "../../sky/visibility.ts";
import { band } from "../bands.ts";
import { type Kind } from "../kinds.ts";
import { sunDay } from "../../sky/sun.ts";
import { type Context, type CalEvent, at } from "./common.ts";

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
      return noted ? null : `${S.forecast} ${WEATHER.unknown}`;
    case "clear":
      return `${S.forecast} ${fill(WEATHER.clear, "", issued)}`;
    case "hidden":
      return noted ? `${S.forecast} ${fill(WEATHER.hidden, "", issued)}` : null;
    case "gaps": {
      const spells = weather.spells.slice(0, 2).map(span);
      return `${S.forecast} ${spells.length > 1 ? fill(WEATHER.spells, spells.join(", ")) : fill(WEATHER.spell, spells[0]!)}`;
    }
  }
}

/** The span the forecast is judged over: a period's own, the half hour either side of an instant. */
function spanOf(e: CalEvent): [number, number] {
  return e.end === null ? [e.start - 1800, e.start + 1800] : [e.start, e.end];
}

/** A time that holds under any sky, told what the clouds will do to it. */
/** The sun event a twilight hands over to under cloud. */
const SUN_OF: Partial<Record<Kind, Kind>> = {
  "astro-dawn": "sunrise",
  "nautical-dawn": "sunrise",
  "civil-dawn": "sunrise",
  "civil-dusk": "sunset",
  "nautical-dusk": "sunset",
  "astro-dusk": "sunset",
};

/** Under thick cloud the light comes later and goes sooner: about when the sun is 4° down (the
 * blue hour's edge) instead of 6° (civil twilight's), a rule of thumb the About text owns up to. */
function cloudyLight(ctx: Context, e: CalEvent): string | null {
  const sun = sunDay(ctx.place, e.date);
  const span = band(ctx.place, sun, e.kind === "sunrise" ? "blue-morning" : "blue-evening");
  if (!span) return null;
  return e.kind === "sunrise"
    ? fill(WEATHER.lightFrom, at(ctx, span.to))
    : fill(WEATHER.darkBy, at(ctx, span.from));
}

/** A time that holds under any sky, told what the clouds will do to it; null for a twilight whose
 * passing nobody can see under cloud, when the feed's sunrise or sunset says it instead. */
function underCloud(ctx: Context, e: CalEvent, rule: { cls: SightClass; line: string }): CalEvent | null {
  if (!e.description || sightWeather(ctx.forecast, rule.cls, ...spanOf(e)).state !== "hidden") return e;
  const sun = SUN_OF[e.kind as Kind];
  if (sun && ctx.kinds?.has(sun)) return null;
  const line = e.kind === "sunrise" || e.kind === "sunset" ? (cloudyLight(ctx, e) ?? rule.line) : rule.line;
  const lines = e.description.split("\n");
  lines.splice(lines.findIndex((l) => l.startsWith(S.practical)) + 1, 0, `${S.forecast} ${line}`);
  return { ...e, description: lines.join("\n") };
}

/** Leaves out the sights clouds will hide, and adds the forecast's line under the 💡 line of the
 * rest. Without a forecast at all (weather off, or none to be had), nothing changes. */
export function withWeather(ctx: Context, events: CalEvent[]): CalEvent[] {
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
      const under = underCloud(ctx, e, dimmed);
      if (under) out.push(under);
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
