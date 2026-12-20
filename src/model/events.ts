// Calendar events for a feed: each kind's events over a range of dates, with their titles and
// descriptions. An instant is a timed event that ends when it starts, a period runs from start to end, a day is
// an all-day event. Every timed event carries the timeline of its half of the day.
//
// Each family of kinds lives in ./events/: sun, sky, moon, days, range, weather and daily, with
// what they share in common.ts.
import { createHmac } from "node:crypto";
import { milestones } from "../calendar/milestones.ts";
import { placeKey } from "../sky/place.ts";
import { type CalEvent, type Context } from "./events/common.ts";
import { dayEvents } from "./events/days.ts";
import { weatherEvents } from "./events/forecast.ts";
import { moonEventsOf } from "./events/moon.ts";
import { rangeEvents } from "./events/range.ts";
import { nightSkyEvents } from "./events/sky.ts";
import { sunEvents } from "./events/sun.ts";
import { withWeather } from "./events/weather.ts";
import { KINDS, type Kind } from "./kinds.ts";

export type { CalEvent, Context } from "./events/common.ts";
export { dailyEvents } from "./events/daily.ts";
export { planetClass } from "./events/weather.ts";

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
    weatherEvents(ctx, kinds, d, out);
  }
  rangeEvents(ctx, kinds, first, last, out);
  return withWeather(ctx, out).sort((a, b) => a.start - b.start || a.kind.localeCompare(b.kind));
}

/** The event's UID: its kind, date and key, and a keyed hash of the place (no coordinates). */
export function uid(ctx: Context, e: CalEvent): string {
  const place = createHmac("sha256", ctx.secret).update(placeKey(ctx.place)).digest("hex").slice(0, 8);
  const date = e.date.toString().replaceAll("-", "");
  return `${e.kind}-${date}${e.key ? `-${e.key}` : ""}-${place}@almanac`;
}

export { KINDS };
