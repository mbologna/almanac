// A feed as iCalendar, through ical-generator (folding at 75 octets, escaping, all-day dates).
// Timed events are in UTC, rounded to the minute; an instant ends when it starts. Alarms go only where a
// feed asks for them (Apple honours them; Google drops them); an alerts feed turns events into
// reminders placed before them, for Google's per-calendar notifications.
import icalGenerator, { ICalAlarmType } from "ical-generator";
import type { FeedConfig } from "../config/config.ts";
import { uid, type CalEvent, type Context } from "../model/events.ts";
import { toMinute } from "../sky/astro.ts";

/** How often calendar apps should fetch the feed again. */
const REFRESH_SECONDS = 6 * 3600;

function date(at: number): Date {
  return new Date(toMinute(at) * 1000);
}

/** The reminder an alerts feed makes of an event: "🪐 Jupiter in 30 min, very bright", at the event's
 * start minus the lead. The lead follows the event's name, before any detail after a comma. */
export function alertOf(e: CalEvent, minutes: number): CalEvent {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const lead = minutes === 0 ? "now" : `in ${h ? `${h} h` : ""}${h && m ? " " : ""}${m ? `${m} min` : ""}`;
  return {
    ...e,
    key: `${e.key}${e.key ? "-" : ""}alert`,
    shape: "instant",
    start: e.start - minutes * 60,
    end: null,
    title: e.title.replace(/^([^,]*)/, `$1 ${lead}`),
  };
}

export function renderFeed(ctx: Context, feed: FeedConfig, events: CalEvent[], now: number): string {
  const cal = icalGenerator({
    name: feed.title,
    prodId: { company: "almanac", product: "almanac", language: "EN" },
    ttl: REFRESH_SECONDS,
    description: `${feed.title}: the sky and the year for ${ctx.place.name}, as seen with plain eyes.`,
    // No calendar time zone: with one, ical-generator writes floating local times, which an app in
    // another zone would shift. UTC instants (…Z) show right everywhere.
  });
  const stamp = date(now);
  const list =
    feed.mode === "alerts"
      ? events.map((e) => alertOf(e, (e.kind !== "daily" && feed.alerts[e.kind]) || 0))
      : events;
  for (const e of list) {
    const allDay = e.shape === "day";
    // A calendar date as UTC midnight, which ical-generator writes as the same DATE on any server
    const utcDate = (d: Temporal.PlainDate) => new Date(Date.UTC(d.year, d.month - 1, d.day));
    const start = allDay ? utcDate(e.date) : date(e.start);
    const event = cal.createEvent({
      id: uid(ctx, e),
      stamp,
      summary: e.title,
      description: e.description,
      allDay,
      start,
      // An instant ends when it starts: without DTEND it takes no time (RFC 5545 §3.6.1), but Google
      // draws it as an hour. A day event ends after its last day.
      end: allDay ? utcDate(e.date.add({ days: e.days })) : date(e.end ?? e.start),
    });
    if (feed.mode === "events") {
      const before = e.kind === "daily" ? undefined : feed.alarms[e.kind];
      if (!allDay && before !== undefined)
        event.createAlarm({ type: ICalAlarmType.display, trigger: before * 60, description: e.title });
      if (allDay && feed.dayAlarm) {
        const [h, m] = feed.dayAlarm.split(":").map(Number) as [number, number];
        event.createAlarm({
          type: ICalAlarmType.display,
          trigger: -(h * 3600 + m * 60),
          description: e.title,
        });
      }
    }
  }
  return cal.toString();
}
