// All-day events: the facts of a date, milestones, the week and progress through the year.
import { factsOn, type Fact } from "../../calendar/facts.ts";
import { type Milestone } from "../../calendar/milestones.ts";
import { progress } from "../../calendar/progress.ts";
import { day as dayName, duration, localDate, shortDate, signed } from "../../render/format.ts";
import { SYMBOLS as S } from "../../render/symbols.ts";
import { octantsBetween, phasesBetween, QUARTERS } from "../../sky/instants.ts";
import { quarterEmoji } from "../../sky/moon.ts";
import { sunDay } from "../../sky/sun.ts";
import { type Kind } from "../kinds.ts";
import {
  type Context,
  type CalEvent,
  zoneOf,
  at,
  midnight,
  practical,
  seasonSymbol,
  seasonName,
} from "./common.ts";

const FACT_TITLES: Record<Fact["kind"], string> = {
  sunrise_earliest: `${S.sunrise} Sunrises start getting later`,
  sunrise_latest: `${S.sunrise} Sunrises start getting earlier`,
  sunset_earliest: `${S.sunset} Sunsets start getting later`,
  sunset_latest: `${S.sunset} Sunsets start getting earlier`,
  twelve_hours_rising: `${S.balance} 12 hours of daylight`,
  twelve_hours_falling: `${S.balance} 12 hours of daylight`,
  midnight_sun_begins: `${S.midnightSun} Midnight sun begins`,
  midnight_sun_ends: `${S.sunset} The sun sets again`,
  polar_night_begins: `${S.polarNight} Polar night begins`,
  polar_night_ends: `${S.sunrise} The sun rises again`,
  white_nights_begins: `${S.dark} Nights stop getting fully dark`,
  white_nights_ends: `${S.dark} Fully dark nights return`,
  twilight_all_night_begins: `${S.civil} Twilight lasts all night`,
  twilight_all_night_ends: `${S.civil} Nights get darker again`,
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
  sunset_after: (h) => `${S.sunset} First sunset after ${h}:00`,
  sunset_before: (h) => `${S.sunset} First sunset before ${h}:00`,
  sunrise_before: (h) => `${S.sunrise} First sunrise before ${String(h).padStart(2, "0")}:00`,
  sunrise_after: (h) => `${S.sunrise} First sunrise after ${String(h).padStart(2, "0")}:00`,
  daylight_over: (h) => `${S.daylight} Over ${h} hours of daylight`,
  daylight_under: (h) => `${S.daylight} Under ${h} hours of daylight`,
};

export function dayEvents(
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
