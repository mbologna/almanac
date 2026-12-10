import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dayRuns, yearFacts } from "../src/calendar/facts.ts";
import { oldEvents, oldFacts, place } from "./fixtures.ts";

// The old feed's UID kinds for the facts this module owns (equinoxes and solstices come from the DE442 table)
const OLD_TO_NEW: Record<string, string> = {
  "sunrise-earliest": "sunrise_earliest",
  "sunrise-latest": "sunrise_latest",
  "sunset-earliest": "sunset_earliest",
  "sunset-latest": "sunset_latest",
  "twelve-hours-rising": "twelve_hours_rising",
  "twelve-hours-falling": "twelve_hours_falling",
  "midnight-sun-begins": "midnight_sun_begins",
  "midnight-sun-ends": "midnight_sun_ends",
  "polar-night-begins": "polar_night_begins",
  "polar-night-ends": "polar_night_ends",
  "white-nights-begins": "white_nights_begins",
  "white-nights-ends": "white_nights_ends",
  "meteorological-spring": "meteorological_spring",
  "meteorological-summer": "meteorological_summer",
  "meteorological-autumn": "meteorological_autumn",
  "meteorological-winter": "meteorological_winter",
};

/**
 * The same date, except where the old date is fragile:
 * - at the exact poles the sun circles the horizon for days, so equinox-time dates drift a day or two;
 * - a sunrise or sunset turning point sits where the time changes by under a second a day, and 12
 *   hours of daylight goes to the nearer of two days that can both be ~36 s from it, so a 1-3
 *   second engine difference can move either a day;
 * - the old feed put the end of white nights on the evening of the first fully dark night at some
 *   places (Helsinki, Aug 22) and on the morning after at others (Dublin), as its noon-declination
 *   shortcut tipped; almanac always uses the evening, the night someone can go out and see it.
 */
function accepted(kind: string, old: Temporal.PlainDate, ours: Temporal.PlainDate, lat: number): boolean {
  const days = ours.since(old).days;
  if (Math.abs(lat) > 89) return Math.abs(days) <= 2;
  if (kind.endsWith("-earliest") || kind.endsWith("-latest") || kind.startsWith("twelve-hours"))
    return Math.abs(days) <= 1;
  if (kind === "white-nights-ends") return days === 0 || days === -1;
  return days === 0;
}

describe("all-day facts against sunrise-sunset-calendar's recorded feeds (46 places)", () => {
  const places = new Map(oldEvents().map((p) => [p.name, p]));
  const byPlace = Map.groupBy(
    oldFacts().filter(([, kind]) => kind in OLD_TO_NEW),
    ([name]) => name,
  );
  for (const [name, facts] of byPlace) {
    it(name, () => {
      const p = place(places.get(name)!);
      const missing: string[] = [];
      for (const [, kind, date] of facts) {
        const d = Temporal.PlainDate.from(date);
        const ours = yearFacts(p, d.year).filter((f) => f.kind === OLD_TO_NEW[kind]);
        if (!ours.some((f) => accepted(kind, d, f.date, p.lat)))
          missing.push(`${kind} ${date} (ours: ${ours.map((f) => f.date.toString()).join(", ") || "none"})`);
      }
      assert.deepEqual(missing, []);
    });
  }
});

describe("new facts", () => {
  const helsinki = place({ name: "Helsinki", lat: 60.17, lon: 24.94, zone: "Europe/Helsinki" });
  const bergamo = place({ name: "Bergamo", lat: 45.69, lon: 9.67, zone: "Europe/Rome" });

  it("finds Reykjavik's twilight-all-night season around midsummer, and none at Helsinki", () => {
    const reykjavik = place({ name: "Reykjavik", lat: 64.1466, lon: -21.9426, zone: "Atlantic/Reykjavik" });
    const facts = yearFacts(reykjavik, 2026);
    const begins = facts.find((f) => f.kind === "twilight_all_night_begins");
    const ends = facts.find((f) => f.kind === "twilight_all_night_ends");
    assert.ok(begins && ends, "both ends of the season");
    assert.equal(begins.date.month, 5);
    assert.ok(begins.days! > 40 && begins.days! < 90, `${begins.days} days`);
    // At 60.2°N the midsummer sun dips to -6.4° at midnight: just past civil twilight
    assert.equal(
      yearFacts(helsinki, 2026).some((f) => f.kind.startsWith("twilight_all_night")),
      false,
    );
  });

  it("finds the days daylight grows and shrinks fastest near the equinoxes", () => {
    const facts = yearFacts(bergamo, 2026);
    const grows = facts.find((f) => f.kind === "daylight_grows_fastest")!;
    const shrinks = facts.find((f) => f.kind === "daylight_shrinks_fastest")!;
    assert.equal(grows.date.month, 3);
    assert.equal(shrinks.date.month, 9);
    assert.ok(grows.change! > 150 && grows.change! < 200, `${grows.change} s`);
  });

  it("puts Bergamo's earliest sunset in December, before the solstice", () => {
    const earliest = yearFacts(bergamo, 2026).find((f) => f.kind === "sunset_earliest")!;
    assert.equal(earliest.date.month, 12);
    assert.ok(earliest.date.day < 21);
  });

  it("keeps a run across New Year whole", () => {
    assert.deepEqual(dayRuns([true, false, false, true, true]), [[3, 0]]);
    assert.deepEqual(dayRuns([false, true, true, false]), [[1, 2]]);
  });
});
