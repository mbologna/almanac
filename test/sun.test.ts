import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sunDay, type SunDay } from "../src/sky/sun.ts";
import { localTime, OLD_KINDS, oldEvents, place, plainDate, usno } from "./fixtures.ts";

// The bounds of each old event kind, as fields of a SunDay ("next" reads the following day)
type Bound = (d: SunDay, next: () => SunDay) => number | null;
const BOUNDS: Record<(typeof OLD_KINDS)[number], [Bound, Bound]> = {
  "morning-astronomical-twilight": [(d) => d.angles.astro.begin, (d) => d.angles.nautical.begin],
  "morning-nautical-twilight": [(d) => d.angles.nautical.begin, (d) => d.angles.civil.begin],
  "morning-civil-twilight": [(d) => d.angles.civil.begin, (d) => d.sunrise],
  daylight: [(d) => d.sunrise, (d) => d.sunset],
  "evening-civil-twilight": [(d) => d.sunset, (d) => d.angles.civil.end],
  "evening-nautical-twilight": [(d) => d.angles.civil.end, (d) => d.angles.nautical.end],
  "evening-astronomical-twilight": [(d) => d.angles.nautical.end, (d) => d.angles.astro.end],
  night: [(d) => d.sunset, (_d, next) => next().sunrise],
};

describe("sun against sunrise-sunset-calendar's recorded events (46 places, every 7th day)", () => {
  for (const old of oldEvents()) {
    it(old.name, () => {
      const p = place(old);
      const polarPlace = Math.abs(old.lat) > 60;
      const pole = Math.abs(old.lat) > 89;
      let worst = 0;
      const problems: string[] = [];
      for (const [kind, start, end, date] of old.events) {
        const d = plainDate(date);
        const day = sunDay(p, d);
        const next = () => sunDay(p, d.add({ days: 1 }));
        const name = OLD_KINDS[kind]!;
        const bounds = BOUNDS[name];
        for (const [i, oldValue] of [start, end].entries()) {
          const ours = bounds[i]!(day, next);
          // The old feed put solar midnight at noon ± 12 h, ours halfway between transits: seconds apart
          const n = next().day;
          const turn = [
            day.day.start,
            day.day.noon,
            day.day.end,
            n.noon,
            n.end,
            day.day.noon - 43200,
            day.day.noon + 43200,
            n.noon + 43200,
          ].some((t) => Math.abs(t - oldValue) <= 10);
          if (ours === null) {
            // The old feed bounded the event by solar noon or midnight where the sun never crossed
            if (!turn && !pole) problems.push(`${date} ${name}[${i}]: old ${oldValue}, ours none`);
            continue;
          }
          if (pole) continue; // at the poles a 0.3′ model difference moves a grazing crossing by hours
          const diff = Math.abs(ours - oldValue);
          worst = Math.max(worst, diff);
          if (diff > (polarPlace ? 65 : 5))
            problems.push(`${date} ${name}[${i}]: old ${oldValue}, ours ${ours}`);
        }
      }
      assert.deepEqual(
        problems.slice(0, 5),
        [],
        `${problems.length} mismatches, worst ${worst.toFixed(0)} s`,
      );
    });
  }
});

describe("sun against the US Naval Observatory", () => {
  const records = usno().filter((r) => Math.abs(r.lat) < 89);
  it(`matches every USNO sunrise, sunset, solar noon and civil twilight within a minute (${records.length} place-dates)`, () => {
    const problems: string[] = [];
    for (const r of records) {
      const p = place(r);
      const d = plainDate(r.date);
      // USNO lists events by civil date; ours by solar day, so look in the neighbouring days too
      const days = [d.subtract({ days: 1 }), d, d.add({ days: 1 })].map((x) => sunDay(p, x));
      const ours = {
        rise: days.map((x) => x.sunrise),
        set: days.map((x) => x.sunset),
        transit: days.map((x) => x.day.noon),
        civilBegin: days.map((x) => x.angles.civil.begin),
        civilEnd: days.map((x) => x.angles.civil.end),
      };
      for (const [key, hhmm] of Object.entries(r.sun)) {
        const expected = localTime(r.date, hhmm, r.offset);
        const values: (number | null)[] = ours[key as keyof typeof ours];
        const candidates = values.filter((x): x is number => x !== null);
        const best = Math.min(...candidates.map((x) => Math.abs(x - expected)));
        if (!(best <= 60))
          problems.push(`${r.name} ${r.date} ${key}: USNO ${hhmm}, off by ${best.toFixed(0)} s`);
      }
    }
    assert.deepEqual(problems, []);
  });
});

describe("solar-day assignment", () => {
  it("gives Reykjavik's midsummer sunset after midnight to the day it ends", () => {
    const reykjavik = place({ name: "Reykjavik", lat: 64.1466, lon: -21.9426, zone: "Atlantic/Reykjavik" });
    const jun21 = sunDay(reykjavik, Temporal.PlainDate.from("2026-06-21"));
    const local = (t: number) => Temporal.Instant.fromEpochMilliseconds(t * 1000).toZonedDateTimeISO("UTC");
    assert.equal(local(jun21.sunrise!).toPlainDate().toString(), "2026-06-21");
    assert.equal(local(jun21.sunset!).toPlainDate().toString(), "2026-06-22");
    assert.equal(local(jun21.sunset!).hour, 0);
  });

  it("measures a date's daylight across a DST change in local time", () => {
    const rome = place({ name: "Rome", lat: 41.9, lon: 12.5, zone: "Europe/Rome" });
    const day = sunDay(rome, Temporal.PlainDate.from("2026-03-29"));
    assert.equal(day.day.offset, 7200);
    assert.ok(day.daylight > 12 * 3600 && day.daylight < 13 * 3600);
  });

  it("marks polar day and night", () => {
    const tromso = place({ name: "Tromsø", lat: 69.6492, lon: 18.9553, zone: "Europe/Oslo" });
    assert.equal(sunDay(tromso, Temporal.PlainDate.from("2026-06-21")).polar, "day");
    assert.equal(sunDay(tromso, Temporal.PlainDate.from("2026-12-21")).polar, "night");
    assert.equal(sunDay(tromso, Temporal.PlainDate.from("2026-03-20")).polar, null);
  });
});
