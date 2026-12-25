import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ConfigError, loadConfig, parseConfig } from "../src/config/config.ts";
import { DEFAULT_KINDS } from "../src/model/kinds.ts";

const place = { name: "Bergamo", lat: 45.69, lon: 9.67, tz: "Europe/Rome" };

describe("configuration", () => {
  it("gives a place alone one default feed, 30 days back and 400 ahead", () => {
    const c = parseConfig({ place });
    assert.deepEqual(Object.keys(c.feeds), ["almanac"]);
    const feed = c.feeds.almanac!;
    assert.deepEqual(feed.kinds, DEFAULT_KINDS);
    assert.equal(feed.title, "Almanac");
    assert.equal(feed.past, 30);
    assert.equal(feed.days, 400);
    assert.equal(c.sky, "suburban");
    assert.equal(c.place.zone, "Europe/Rome");
  });

  it("expands group aliases and names feeds", () => {
    const c = parseConfig({ place, feeds: { sun: { events: ["sun", "twilight", "sun"] } } });
    assert.deepEqual(c.feeds.sun!.kinds, [
      "sunrise",
      "sunset",
      "civil-dawn",
      "civil-dusk",
      "nautical-dawn",
      "nautical-dusk",
      "astro-dawn",
      "astro-dusk",
    ]);
    assert.equal(c.feeds.sun!.title, "Almanac · Sun");
  });

  it("accepts the retired Milky Way kind in older configurations, and ignores it", () => {
    const c = parseConfig({ place, feeds: { sky: { events: ["planets", "milkyway"] } } });
    assert.deepEqual(c.feeds.sky!.kinds, ["planets"]);
  });

  it("sums up every timed kind in daily events when a feed picks nothing", () => {
    const c = parseConfig({ place, feeds: { one: {} } });
    assert.deepEqual(c.feeds.one!.kinds, []);
    assert.ok(c.feeds.one!.daily.includes("sunrise") && c.feeds.one!.daily.includes("planets"));
    assert.ok(!c.feeds.one!.daily.includes("progress"), "day kinds are all-day events already");
  });

  it("keeps day kinds asked for daily as events of their own", () => {
    const c = parseConfig({ place, feeds: { moon: { daily: ["moon", "progress"] } } });
    assert.deepEqual(c.feeds.moon!.kinds, ["progress"]);
    assert.deepEqual(c.feeds.moon!.daily, ["phases", "lunar-eclipse"]);
  });

  it("drops what almanac no longer does, and says so", () => {
    const c = parseConfig({
      place,
      align: [{ bearing: 237 }],
      feeds: {
        a: { events: ["civil-dusk", "align"], daily: ["civil-dusk", "phases"], alarms: { "civil-dusk": 30 } },
        alerts: { mode: "alerts", alerts: { sunset: 30, planets: 0 } },
      },
    });
    assert.deepEqual(c.feeds.a!.kinds, ["civil-dusk"]);
    assert.deepEqual(c.feeds.a!.daily, ["phases"]);
    assert.deepEqual(c.feeds.alerts!.kinds.sort(), ["planets", "sunset"]);
    assert.deepEqual(c.ignored, [
      "align: sun alignments are no longer made",
      "feeds.a: align no longer made",
      "feeds.a.alarms: set reminders in the calendar app",
      "feeds.a: civil-dusk in both events and daily: kept as events",
      "feeds.alerts: alerts are no longer made; its kinds become events",
    ]);
  });

  it("names the bad field", () => {
    const bad = (input: unknown, field: RegExp) =>
      assert.throws(
        () => parseConfig(input),
        (e: unknown) => e instanceof ConfigError && field.test(e.message),
      );
    bad({ place: { ...place, lat: 95 } }, /place\.lat/);
    bad({ place: { ...place, tz: "Mars/Olympus" } }, /place\.tz: not an IANA time zone/);
    bad({ place, feeds: { sun: { events: ["sunrises"] } } }, /feeds\.sun\.events\.0: not an event kind/);
    bad({ place, feeds: { "Sun Feed": {} } }, /lowercase letters/);
    bad({ place, extra: 1 }, /extra|Unrecognized/);
  });

  it("loads from the environment, inline or from a file, and says what's missing", () => {
    assert.equal(loadConfig({ ALMANAC_CONFIG: JSON.stringify({ place }) }).place.name, "Bergamo");
    assert.throws(() => loadConfig({}), /ALMANAC_CONFIG/);
    assert.throws(() => loadConfig({ ALMANAC_CONFIG: "{" }), /valid JSON/);
  });
});
