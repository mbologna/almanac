// Builds a named feed: its window of dates around today in the place's zone, its events, its text.
import type { Config, FeedConfig } from "../config/config.ts";
import { renderFeed } from "../render/ical.ts";
import type { Forecast } from "../weather/forecast.ts";
import { dailyEvents, feedEvents, type CalEvent, type Context } from "./events.ts";

/** The context a feed's events are built in; a forecast (weather on) leaves out hidden sights. */
export function contextFor(
  config: Config,
  feed: FeedConfig,
  secret: string,
  forecast?: Forecast | null,
): Context {
  return {
    place: config.place,
    sky: config.sky,
    align: config.align,
    kinds: new Set(feed.kinds),
    secret,
    ...(config.weather && forecast !== undefined ? { forecast } : {}),
  };
}

/** The dates a feed covers: `past` days back to `days` days ahead of today in the place's zone. */
export function window(
  config: Config,
  feed: FeedConfig,
  now: number,
): [Temporal.PlainDate, Temporal.PlainDate] {
  const today = Temporal.Instant.fromEpochMilliseconds(Math.floor(now * 1000))
    .toZonedDateTimeISO(config.place.zone)
    .toPlainDate();
  return [today.subtract({ days: feed.past }), today.add({ days: feed.days })];
}

export function feedEventList(
  config: Config,
  feed: FeedConfig,
  secret: string,
  now: number,
  forecast?: Forecast | null,
): CalEvent[] {
  const [first, last] = window(config, feed, now);
  const ctx = contextFor(config, feed, secret, forecast);
  return [
    ...feedEvents(ctx, new Set(feed.kinds), first, last),
    ...dailyEvents(ctx, new Set(feed.daily), first, last),
  ].sort((a, b) => a.start - b.start || a.kind.localeCompare(b.kind));
}

export function buildFeed(
  config: Config,
  feed: FeedConfig,
  secret: string,
  now: number,
  forecast?: Forecast | null,
): string {
  const events = feedEventList(config, feed, secret, now, forecast);
  return renderFeed(contextFor(config, feed, secret), feed, events, now);
}
