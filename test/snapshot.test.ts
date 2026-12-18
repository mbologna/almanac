// Golden feeds: real events for a few places and dates, every title and description as a calendar
// shows them, compared with test/snapshot.test.ts.snapshot. A change in any text fails here first.
// After a deliberate change, refresh them with `node --test --test-update-snapshots
// test/snapshot.test.ts` and say why in the commit.
import { describe, it } from "node:test";
import { parseConfig } from "../src/config/config.ts";
import type { CalEvent } from "../src/model/events.ts";
import { buildFeed, feedEventList } from "../src/model/feed.ts";
import { clock, localDate } from "../src/render/format.ts";
import type { Forecast } from "../src/weather/forecast.ts";

const utc = (iso: string) => Date.parse(iso) / 1000;
const asText = { serializers: [(v: unknown) => String(v)] };

/** Overcast until Dec 10 06:00 UTC, clear after: one cloudy night and one clear one in Bergamo. */
const forecast: Forecast = {
  issued: utc("2026-12-09T07:00:00Z"),
  hours: Array.from({ length: 72 }, (_, i) => {
    const at = utc("2026-12-09T00:00:00Z") + i * 3600;
    const cloudy = at < utc("2026-12-10T06:00:00Z");
    return {
      at,
      total: cloudy ? 100 : 0,
      low: cloudy ? 95 : 0,
      mid: cloudy ? 60 : 0,
      high: 0,
      visibility: 30_000,
    };
  }),
};

/** Events as a calendar lists them: the time, the kind, the title, then the description indented. */
function render(events: CalEvent[], zone: string): string {
  return events
    .map((e) => {
      const when =
        e.shape === "day"
          ? `${e.date} all day`
          : `${localDate(e.start, zone)} ${clock(e.start, zone)}${e.end === null ? "" : `–${clock(e.end, zone)}`}`;
      const description = e.description
        .split("\n")
        .map((l) => (l ? `    ${l}` : l))
        .join("\n");
      return `${when} | ${e.kind} | ${e.title}\n${description}`;
    })
    .join("\n\n");
}

function feed(
  place: { name: string; lat: number; lon: number; tz: string },
  feedConfig: Record<string, unknown>,
  now: string,
  clouds?: Forecast,
): string {
  const config = parseConfig({
    place,
    align: [{ bearing: 237, name: "the street" }],
    feeds: { f: { past: 0, ...feedConfig } },
  });
  return render(feedEventList(config, config.feeds.f!, "secret", utc(now), clouds), place.tz);
}

const bergamo = { name: "Bergamo", lat: 45.69, lon: 9.67, tz: "Europe/Rome" };

describe("golden feeds", () => {
  it("Bergamo, a week of every kind, one overcast night and one clear", (t) => {
    t.assert.snapshot(feed(bergamo, { events: ["all"], days: 6 }, "2026-12-09T06:00:00Z", forecast), asText);
  });

  it("Bergamo, daily events summing up the sun, the moon and the planets", (t) => {
    t.assert.snapshot(
      feed(
        bergamo,
        { daily: ["sun", "twilight", "moon", "moonup", "planets"], days: 2 },
        "2026-12-09T06:00:00Z",
        forecast,
      ),
      asText,
    );
  });

  it("Bergamo, the weekend the clocks go forward", (t) => {
    t.assert.snapshot(
      feed(
        bergamo,
        { events: ["sun", "twilight", "daylight", "night", "clocks", "progress"], days: 2 },
        "2027-03-27T06:00:00Z",
      ),
      asText,
    );
  });

  it("Tromsø in polar night", (t) => {
    const tromso = { name: "Tromsø", lat: 69.6492, lon: 18.9553, tz: "Europe/Oslo" };
    t.assert.snapshot(
      feed(
        tromso,
        { events: ["sun", "twilight", "daylight", "night", "moon", "facts"], days: 2 },
        "2026-12-09T06:00:00Z",
      ),
      asText,
    );
  });

  it("Sydney, the southern hemisphere in summer", (t) => {
    const sydney = { name: "Sydney", lat: -33.8688, lon: 151.2093, tz: "Australia/Sydney" };
    t.assert.snapshot(feed(sydney, { events: ["all"], days: 2 }, "2026-12-09T06:00:00Z"), asText);
  });

  it("the iCalendar a calendar fetches, unfolded, DTSTAMP aside", (t) => {
    const config = parseConfig({
      place: bergamo,
      feeds: { f: { events: ["civil-dusk", "sunrise", "phases", "progress"], past: 0, days: 1 } },
    });
    const ics = buildFeed(config, config.feeds.f!, "secret", utc("2026-12-09T06:00:00Z"), forecast);
    t.assert.snapshot(
      ics
        .replace(/DTSTAMP:\d{8}T\d{6}Z/g, "DTSTAMP:…")
        // Unfolded: folding is ical-generator's, and a fold may leave a line ending in a space
        .replaceAll("\r\n ", "")
        .replaceAll("\r\n", "\n"),
      asText,
    );
  });
});
