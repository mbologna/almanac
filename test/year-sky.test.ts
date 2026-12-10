import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clockChanges } from "../src/calendar/clocks.ts";
import { milestones } from "../src/calendar/milestones.ts";
import { alignmentEvents } from "../src/sky/alignments.ts";
import { darkWindow, milkyWayWindows, moonlessWindows } from "../src/sky/darkness.ts";
import { earthApsides } from "../src/sky/earth.ts";
import { place } from "./fixtures.ts";

const bergamo = place({ name: "Bergamo", lat: 45.69, lon: 9.67, zone: "Europe/Rome" });
const local = (t: number, zone = "Europe/Rome") =>
  Temporal.Instant.fromEpochMilliseconds(Math.round(t / 60) * 60000).toZonedDateTimeISO(zone);
const hhmm = (t: number, zone?: string) => local(t, zone).toPlainTime().toString().slice(0, 5);
const day = (s: string) => Temporal.PlainDate.from(s);

describe("dark hours", () => {
  it("gives Bergamo a fully dark, moonless night on Dec 8 2026 (new moon next morning)", () => {
    const dark = darkWindow(bergamo, day("2026-12-08"))!;
    assert.equal(hhmm(dark.from), "18:25");
    assert.equal(hhmm(dark.to), "06:03");
    assert.deepEqual(moonlessWindows(bergamo, day("2026-12-08")), [dark]);
  });

  it("splits the dark hours at moonrise near last quarter", () => {
    // Last quarter Jan 1 2027: the moon rises around midnight and lights the rest of the night
    const windows = moonlessWindows(bergamo, day("2026-12-31"));
    assert.equal(windows.length, 1);
    const dark = darkWindow(bergamo, day("2026-12-31"))!;
    assert.equal(windows[0]!.from, dark.from);
    assert.ok(windows[0]!.to < dark.to, "the moon rises before dawn");
  });

  it("has no dark hours on Helsinki's midsummer nights", () => {
    const helsinki = place({ name: "Helsinki", lat: 60.17, lon: 24.94, zone: "Europe/Helsinki" });
    assert.equal(darkWindow(helsinki, day("2026-06-21")), null);
  });

  it("shows the Milky Way's core only from a rural or dark sky, in summer, not December", () => {
    assert.deepEqual(milkyWayWindows(bergamo, day("2026-07-15"), "suburban"), []);
    assert.ok(milkyWayWindows(bergamo, day("2026-07-15"), "dark").length > 0);
    assert.deepEqual(milkyWayWindows(bergamo, day("2026-12-08"), "dark"), []);
  });
});

describe("sun alignments", () => {
  it("finds the AMNH's 2026 half-sun Manhattanhenge (42nd St, grid 299.1°, New Jersey skyline)", () => {
    // amnh.org/research/hayden-planetarium/manhattanhenge: May 28 8:14 pm and July 12 8:21 pm ET, the
    // sun "one degree (or slightly less)" above the horizon: at those moments it appears 0.3-0.7° up
    const manhattan = place({
      name: "42nd St & 5th Ave",
      lat: 40.7533,
      lon: -73.9819,
      zone: "America/New_York",
    });
    const events = alignmentEvents(
      manhattan,
      [{ bearing: 299.1, name: "the street grid", horizon: 0.5 }],
      day("2026-01-01"),
      day("2026-12-31"),
    ).filter((e) => e.side === "sunset");
    // Their skyline is "one degree (or slightly less)"; half a degree either way moves July a day
    const expected = [
      ["2026-05-28", 20 * 60 + 14],
      ["2026-07-12", 20 * 60 + 21],
    ] as const;
    assert.equal(events.length, 2);
    events.forEach((e, i) => {
      const [date, minutes] = expected[i]!;
      const t = local(e.at, "America/New_York");
      assert.ok(Math.abs(e.date.since(Temporal.PlainDate.from(date)).days) <= 1, `${e.date} vs ${date}`);
      assert.ok(Math.abs(t.hour * 60 + t.minute - minutes) <= 3, `${hhmm(e.at, "America/New_York")}`);
    });
  });

  it("finds a bearing twice a year on each side it can reach, and never one it can't", () => {
    const events = alignmentEvents(
      bergamo,
      [{ bearing: 260 }, { bearing: 0 }],
      day("2026-01-01"),
      day("2026-12-31"),
    );
    assert.equal(events.filter((e) => e.alignment.bearing === 260).length, 2);
    assert.equal(events.filter((e) => e.alignment.bearing === 0).length, 0);
  });
});

describe("clock changes", () => {
  it("finds Rome's 2026 changes with their wall-clock jumps", () => {
    const changes = clockChanges("Europe/Rome", Date.UTC(2026, 0, 1) / 1000, Date.UTC(2027, 0, 1) / 1000);
    assert.deepEqual(
      changes.map((c) => [c.date.toString(), c.from.toString().slice(0, 5), c.to.toString().slice(0, 5)]),
      [
        ["2026-03-29", "02:00", "03:00"],
        ["2026-10-25", "03:00", "02:00"],
      ],
    );
  });

  it("finds none where there is no daylight saving", () => {
    assert.deepEqual(
      clockChanges("Asia/Tokyo", Date.UTC(2026, 0, 1) / 1000, Date.UTC(2027, 0, 1) / 1000),
      [],
    );
  });
});

describe("milestones", () => {
  const year = milestones(bergamo, day("2026-01-01"), day("2026-12-31"));

  it("counts about two dozen thresholds a year at 45°N", () => {
    assert.ok(year.length >= 20 && year.length <= 40, `${year.length}`);
  });

  it("marks the first sunset after 17:00 in early 2026, and says since when", () => {
    const first = year.find((m) => m.kind === "sunset_after" && m.hour === 17)!;
    assert.equal(first.date.month, 1);
    assert.ok(first.since, "it was after 17:00 last autumn");
  });

  it("notes the clock change that pushes sunset past 20:00", () => {
    const jump = year.filter((m) => m.clockChange);
    assert.ok(jump.length > 0);
    assert.ok(jump.every((m) => ["2026-03-29", "2026-10-25"].includes(m.date.toString())));
  });

  it("marks each whole hour of daylight both ways", () => {
    const over = year.filter((m) => m.kind === "daylight_over").map((m) => m.hour);
    const under = year.filter((m) => m.kind === "daylight_under").map((m) => m.hour);
    assert.deepEqual(over, [9, 10, 11, 12, 13, 14, 15]);
    assert.deepEqual(under, [15, 14, 13, 12, 11, 10, 9]);
  });
});

describe("the Earth's orbit", () => {
  it("puts 2026 perihelion in early January and aphelion in early July", () => {
    const apsides = earthApsides(Date.UTC(2026, 0, 1) / 1000, Date.UTC(2027, 0, 1) / 1000);
    assert.deepEqual(
      apsides.map((a) => [a.kind, local(a.at, "UTC").month]),
      [
        ["perihelion", 1],
        ["aphelion", 7],
      ],
    );
  });
});
