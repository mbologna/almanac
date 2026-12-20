// Daily events: one all-day event per date for the kinds a feed sums up instead of listing.
import { SYMBOLS as S } from "../../render/symbols.ts";
import { BAND_NOTES, TITLES, fill } from "../../render/texts.ts";
import { BANDS, type BandKind } from "../bands.ts";
import { type Kind } from "../kinds.ts";
import { timelineLines } from "../timeline.ts";
import { type Context, type CalEvent, zoneOf, at, midnight, barLines, closing } from "./common.ts";
import { feedEvents } from "../events.ts";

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

/** Room in a daily title, counting an emoji as two characters: about what a month view shows. */
const TITLE_ROOM = 40;

/** A title's length as it takes room on screen, an emoji counting as two. */
function room(text: string): number {
  return [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(text)].reduce(
    (n, { segment }) => n + (/\p{Extended_Pictographic}/u.test(segment) ? 2 : 1),
    0,
  );
}

/** "🌓 First Quarter 06:43 · ☀️ 07:57–16:38": what the date holds, rarest first, as much as fits a
 * month view. The rest is in the description. */
function dailyTitle(ctx: Context, items: CalEvent[]): string {
  const all = (k: Kind) => items.filter((e) => e.kind === k);
  const one = (k: Kind) => items.find((e) => e.kind === k);
  const parts = HEADLINE.flatMap((k) => all(k).map((e) => withTime(ctx, e)));
  // The day: the sun's span, or first to last light when that's what the feed sums up
  const rise = one("sunrise");
  const set = one("sunset");
  const dawn = one("civil-dawn");
  const dusk = one("civil-dusk");
  if (rise && set) parts.push(`${S.daylight} ${at(ctx, rise.start)}–${at(ctx, set.start)}`);
  else if (rise ?? set) parts.push(withTime(ctx, (rise ?? set)!));
  else if (dawn && dusk) parts.push(`${S.civil} ${at(ctx, dawn.start)}–${at(ctx, dusk.end!)}`);
  else if (dawn) parts.push(fill(TITLES.dailyFirstLight, at(ctx, dawn.start)));
  else if (dusk) parts.push(fill(TITLES.dailyLastLight, at(ctx, dusk.end!)));
  const planets = all("planets").map((e) => e.title.slice(S.planet.length + 1).split(",")[0]!);
  if (planets.length) parts.push(`${S.planet} ${planets.join(", ")}`);
  const moon = one("moonup");
  if (moon && !one("phases")) parts.push(moon.title);
  const daylight = one("daylight");
  if (daylight) parts.push(daylight.title.replace(/ daylight.*$/, ""));
  else for (const e of all("night")) parts.push(e.title);
  if (!parts.length) parts.push(withTime(ctx, items[0]!));
  // The first part always; the rest while they fit
  const title = [parts[0]!];
  for (const part of parts.slice(1)) if (room([...title, part].join(" · ")) <= TITLE_ROOM) title.push(part);
  return title.join(" · ");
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
      ...timelineLines(ctx.place, date, "morning", { notes: BAND_NOTES, mark, forecast: ctx.forecast }),
      ...closing(ctx, date, "morning", true),
      ...timelineLines(ctx.place, date, "evening", { notes: BAND_NOTES, mark, forecast: ctx.forecast }),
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
