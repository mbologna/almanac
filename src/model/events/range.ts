// Kinds computed once for a feed's whole window: seasons and cross-quarters, the Earth's nearest
// and farthest, clock changes, alignments, eclipses, meteor showers and crescents.
import { clockChanges } from "../../calendar/clocks.ts";
import { duration, localDate } from "../../render/format.ts";
import { SYMBOLS as S } from "../../render/symbols.ts";
import { ABOUT, ECLIPSE_SAFETY, PRACTICAL, TITLES, fill } from "../../render/texts.ts";
import { alignmentEvents } from "../../sky/alignments.ts";
import { crescents } from "../../sky/crescent.ts";
import { earthApsides } from "../../sky/earth.ts";
import { lunarEclipses, solarEclipses } from "../../sky/eclipses.ts";
import { octantsBetween } from "../../sky/instants.ts";
import { moonEmoji, moonPosition } from "../../sky/moon.ts";
import { showerNights } from "../../sky/showers.ts";
import { sunDay } from "../../sky/sun.ts";
import { compass, height } from "../../sky/visibility.ts";
import { type Kind } from "../kinds.ts";
import {
  type Context,
  type CalEvent,
  zoneOf,
  at,
  midnight,
  aboutLines,
  timed,
  practical,
  seasonSymbol,
  seasonName,
} from "./common.ts";

export function rangeEvents(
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
