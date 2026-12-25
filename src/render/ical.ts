// A feed as iCalendar, through ical-generator (folding at 75 octets, escaping, all-day dates).
// Timed events are in UTC, rounded to the minute; an instant ends when it starts. No alarms: each
// calendar app sets its own reminders for a subscribed calendar.
import icalGenerator from "ical-generator";
import type { FeedConfig } from "../config/config.ts";
import { uid, type CalEvent, type Context } from "../model/events.ts";
import { toMinute } from "../sky/astro.ts";

/** How often calendar apps should fetch the feed again. */
const REFRESH_SECONDS = 6 * 3600;

function date(at: number): Date {
  return new Date(toMinute(at) * 1000);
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
  for (const e of events) {
    const allDay = e.shape === "day";
    // A calendar date as UTC midnight, which ical-generator writes as the same DATE on any server
    const utcDate = (d: Temporal.PlainDate) => new Date(Date.UTC(d.year, d.month - 1, d.day));
    const start = allDay ? utcDate(e.date) : date(e.start);
    cal.createEvent({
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
  }
  return cal.toString();
}
