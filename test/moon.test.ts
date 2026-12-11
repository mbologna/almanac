import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { toMinute } from "../src/sky/astro.ts";
import { lunarEclipses, solarEclipses } from "../src/sky/eclipses.ts";
import { octantsBetween, phasesBetween, QUARTERS } from "../src/sky/instants.ts";
import { moonEmoji, moonEvents, moonLit, quarterEmoji } from "../src/sky/moon.ts";
import { accuracy, localTime, phases, place, usno } from "./fixtures.ts";

const utc = (iso: string) => Date.parse(iso) / 1000;
const bergamo = place({ name: "Bergamo", lat: 45.69, lon: 9.67, zone: "Europe/Rome" });

describe("moon phases (DE442 table)", () => {
  it("puts the Dec 2026 new moon at 00:51:51 UTC, 01:52 in Bergamo like Google", () => {
    const [p] = phasesBetween(utc("2026-12-08T12:00:00Z"), utc("2026-12-10T00:00:00Z"));
    assert.equal(QUARTERS[p!.kind], "New Moon");
    assert.ok(Math.abs(p!.at - utc("2026-12-09T00:51:51Z")) < 1);
    assert.equal(toMinute(p!.at), utc("2026-12-09T00:52:00Z"));
  });

  it("matches every 2026 phase of the US Naval Observatory within a minute", () => {
    const expected = phases().usno2026.events;
    const ours = phasesBetween(utc("2025-12-25T00:00:00Z"), utc("2027-01-05T00:00:00Z")).map((p) => p.at);
    for (const t of expected) {
      const nearest = Math.min(...ours.map((o) => Math.abs(o - t)));
      assert.ok(nearest <= 60, `USNO ${new Date(t * 1000).toISOString()}: off by ${nearest} s`);
    }
  });

  it("shows Google's minute for at least 135 of its 148 phases, and the next minute for the rest", () => {
    const google = phases().google.events;
    const ours = phasesBetween(google[0]! - 86400, google.at(-1)! + 86400).map((p) => toMinute(p.at));
    let same = 0;
    for (const g of google) {
      const nearest = ours.reduce((a, b) => (Math.abs(b - g) < Math.abs(a - g) ? b : a));
      if (nearest === g) same++;
      else assert.equal(Math.abs(nearest - g), 60, `Google ${new Date(g * 1000).toISOString()}`);
    }
    assert.ok(same >= 135, `${same} of ${google.length}`);
  });
});

describe("equinoxes and solstices (DE442 table)", () => {
  it("match the old accuracy suite's 2024–2030 references within a minute", () => {
    const names = ["march_equinox", "", "june_solstice", "", "september_equinox", "", "december_solstice"];
    for (const [year, event, expected] of accuracy().seasons.events) {
      const octant = names.indexOf(event);
      const found = octantsBetween(utc(`${year}-01-01T00:00:00Z`), utc(`${year + 1}-01-01T00:00:00Z`)).find(
        (o) => o.kind === octant,
      );
      assert.ok(found && Math.abs(found.at - expected) <= 60, `${year} ${event}`);
    }
  });

  it("include the cross-quarter days between them", () => {
    const year = octantsBetween(utc("2026-01-01T00:00:00Z"), utc("2027-01-01T00:00:00Z"));
    assert.deepEqual(
      year.map((o) => o.kind),
      [7, 0, 1, 2, 3, 4, 5, 6],
    );
  });
});

describe("moonrise and moonset", () => {
  it("match the old accuracy suite's USNO cases within 30 seconds", () => {
    for (const [lat, lon, zone, date, expected] of accuracy().moonRiseSet.cases) {
      const offset = -Number(zone.replace("Etc/GMT", "")); // Etc/GMT-1 is UTC+1
      const start = localTime(date, "00:00", offset);
      const events = moonEvents(place({ name: date, lat, lon, zone: "UTC" }), start, start + 86400);
      assert.deepEqual(
        events.map((e) => e.kind),
        expected.map(([k]) => k),
        `${lat},${lon} ${date}`,
      );
      expected.forEach(([, hhmm], i) =>
        assert.ok(Math.abs(events[i]!.at - localTime(date, hhmm, offset)) <= 30, `${date} ${hhmm}`),
      );
    }
  });

  it("match every USNO moonrise and moonset of the reference places within a minute", () => {
    const problems: string[] = [];
    for (const r of usno().filter((x) => Math.abs(x.lat) < 60)) {
      const start = localTime(r.date, "00:00", r.offset);
      const events = moonEvents(place(r), start - 3600, start + 86400 + 3600);
      for (const kind of ["rise", "set"] as const) {
        const hhmm = r.moon[kind];
        if (!hhmm) continue;
        const t = localTime(r.date, hhmm, r.offset);
        const best = Math.min(...events.filter((e) => e.kind === kind).map((e) => Math.abs(e.at - t)));
        if (!(best <= 60)) problems.push(`${r.name} ${r.date} moon${kind} ${hhmm}: off by ${best}`);
      }
    }
    assert.deepEqual(problems, []);
  });

  it("finds Bergamo's Dec 9 moonrise and moonset where USNO does", () => {
    const start = utc("2026-12-08T23:00:00Z");
    const events = moonEvents(bergamo, start, start + 86400).map((e) => [e.kind, toMinute(e.at)]);
    assert.deepEqual(events, [
      ["rise", utc("2026-12-09T07:35:00Z")],
      ["set", utc("2026-12-09T15:32:00Z")],
    ]);
  });
});

describe("how the moon looks", () => {
  it("draws a waning crescent before the Dec 9 new moon and a first quarter on Dec 17", () => {
    assert.equal(moonEmoji(utc("2026-12-07T20:00:00Z"), 45.69), "🌘");
    assert.equal(moonEmoji(utc("2026-12-17T05:42:00Z"), 45.69), "🌓");
    assert.equal(quarterEmoji(1, 45.69), "🌓");
  });

  it("mirrors the crescent south of the equator", () => {
    assert.equal(moonEmoji(utc("2026-12-07T20:00:00Z"), -33.87), "🌒");
    assert.equal(quarterEmoji(1, -33.87), "🌗");
  });

  it("measures the lit share", () => {
    assert.ok(moonLit(utc("2026-12-09T00:52:00Z")) < 1);
    assert.ok(moonLit(utc("2026-12-24T01:28:00Z")) > 99);
  });
});

describe("eclipses a place can see", () => {
  it("shows Bergamo the Aug 28 2026 partial lunar eclipse, not the Mar 3 total one (moon down)", () => {
    const seen = lunarEclipses(bergamo, utc("2026-01-01T00:00:00Z"), utc("2027-01-01T00:00:00Z"));
    assert.deepEqual(
      seen.map((e) => [e.kind, new Date(e.peak * 1000).toISOString().slice(0, 10)]),
      [["partial", "2026-08-28"]],
    );
    assert.ok(seen[0]!.obscuration > 0.8 && seen[0]!.obscuration < 1);
  });

  it("shows Tokyo the Mar 3 2026 total lunar eclipse with its totality", () => {
    const tokyo = place({ name: "Tokyo", lat: 35.68, lon: 139.69, zone: "Asia/Tokyo" });
    const [e] = lunarEclipses(tokyo, utc("2026-03-01T00:00:00Z"), utc("2026-03-05T00:00:00Z"));
    assert.equal(e?.kind, "total");
    assert.ok(e!.totalBegin! < e!.peak && e!.peak < e!.totalEnd!);
  });

  it("gives Reykjavik totality on Aug 12 2026 and Bergamo a deep partial", () => {
    const from = utc("2026-08-01T00:00:00Z");
    const to = utc("2026-08-20T00:00:00Z");
    const reykjavik = place({ name: "Reykjavik", lat: 64.1466, lon: -21.9426, zone: "Atlantic/Reykjavik" });
    assert.equal(solarEclipses(reykjavik, from, to)[0]?.kind, "total");
    const [partial] = solarEclipses(bergamo, from, to);
    assert.equal(partial?.kind, "partial");
    assert.ok(partial!.obscuration > 0.5);
  });
});
