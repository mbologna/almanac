// The moon's events for a date: its rises and sets, the hours it's up and its phases.
import { day as dayName, localDate, thousands } from "../../render/format.ts";
import { SYMBOLS as S } from "../../render/symbols.ts";
import { ABOUT, PRACTICAL, fill } from "../../render/texts.ts";
import { DAY, HOUR } from "../../sky/astro.ts";
import { phasesBetween, QUARTERS, type Quarter } from "../../sky/instants.ts";
import { moonDistance, moonEmoji, moonEvents, moonLit, moonPosition, quarterEmoji } from "../../sky/moon.ts";
import { compass } from "../../sky/visibility.ts";
import { type Kind } from "../kinds.ts";
import { type Context, type CalEvent, zoneOf, at, midnight, aboutLines, timed, practical } from "./common.ts";

export function moonEventsOf(
  ctx: Context,
  kinds: Set<Kind>,
  date: Temporal.PlainDate,
  out: CalEvent[],
): void {
  const z = zoneOf(ctx);
  const from = midnight(date, z);
  const to = midnight(date.add({ days: 1 }), z);
  const events = moonEvents(ctx.place, from, to + 2 * DAY);
  events.forEach((e, i) => {
    if (e.at >= to) return;
    const lit = moonLit(e.at);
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
        title: `${e.kind === "rise" ? `${S.moonrise} Moonrise` : `${S.moonset} Moonset`}`,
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
      // The title and the 💡 line give the same share: the one halfway through, not the one at rise
      const midLit = moonLit((e.at + set.at) / 2);
      out.push({
        kind: "moonup",
        key: String(i),
        date,
        days: 1,
        shape: "period",
        start: e.at,
        end: set.at,
        title: `${S.moonUp} Moon up, ${Math.round(midLit)}%`,
        description: timed(ctx, "moonup", e.at, [
          practical(fill(midLit >= 50 ? PRACTICAL.moonBright : PRACTICAL.moonDim, Math.round(midLit), until)),
        ]),
        data: { lit: midLit },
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
