import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extremes, mirror, nextTurn, shares, track } from "../src/calendar/year.ts";
import { moonLine, nightBlock } from "../src/model/blocks.ts";
import { place } from "./fixtures.ts";

const bergamo = place({ name: "Bergamo", lat: 45.69, lon: 9.67, zone: "Europe/Rome" });
const tromso = place({ name: "Tromsø", lat: 69.6492, lon: 18.9553, zone: "Europe/Oslo" });
const day = (s: string) => Temporal.PlainDate.from(s);

describe("the year around a day", () => {
  it("finds Bergamo's shortest day on Dec 21 and longest on Jun 21", () => {
    const e = extremes(bergamo, 2026, "day")!;
    assert.equal(e.min.date.toString(), "2026-12-21");
    assert.equal(e.max.date.toString(), "2026-06-21");
    assert.equal(extremes(bergamo, 2026, "night")!.max.date.toString(), "2026-12-21");
  });

  it("looks ahead to the next turn, into the next year after the solstice", () => {
    assert.deepEqual((({ kind, days }) => ({ kind, days }))(nextTurn(bergamo, day("2026-12-12"), "day")!), {
      kind: "shortest",
      days: 9,
    });
    const after = nextTurn(bergamo, day("2026-12-25"), "day")!;
    assert.equal(after.kind, "longest");
    assert.equal(after.date.toString(), "2027-06-21");
    assert.equal(nextTurn(bergamo, day("2026-12-21"), "day")!.days, 0);
  });

  it("finds the date as long on the other side of the solstice, but not next to it", () => {
    assert.equal(mirror(bergamo, day("2026-12-12"), "day")!.toString(), "2026-12-31");
    assert.equal(mirror(bergamo, day("2027-01-04"), "day")!.toString(), "2026-12-08");
    assert.equal(mirror(bergamo, day("2026-12-20"), "day"), null);
    assert.ok(mirror(bergamo, day("2026-11-12"), "day"), "found where daylight changes by minutes a day");
  });

  it("draws the length between the year's extremes", () => {
    assert.equal(track(10, 10, 20), "●–––––––––");
    assert.equal(track(20, 10, 20), "–––––––––●");
    assert.equal(track(15, 10, 20), "–––––●––––");
  });

  it("gives a polar year its track only", () => {
    assert.equal(extremes(tromso, 2026, "day"), null);
    assert.equal(mirror(tromso, day("2026-10-12"), "day"), null);
  });

  it("splits the day into shares that add up to 100", () => {
    assert.deepEqual(shares(31_680), [37, 63]);
    assert.deepEqual(shares(43_200), [50, 50]);
  });
});

describe("the night's numbers", () => {
  it("say what the moon does to the dark hours", () => {
    assert.deepEqual(moonLine(bergamo, day("2026-12-08")), [
      "No moon in the dark hours: the night gets fully dark.",
    ]);
    assert.match(
      moonLine(bergamo, day("2026-12-24"))[0]!,
      /^Moon 99% lit: while it's up, only the brighter stars show\.$/,
    );
  });

  it("head with the night's length and share, and look ahead to the longest night", () => {
    const lines = nightBlock(bergamo, day("2026-12-12"))!;
    assert.match(lines[0]!, /^🌒 15h 16m night \(64%\)$/);
    assert.equal(lines[1], "46s longer than last night");
    assert.ok(lines.some((l) => l.startsWith("Longest Dec 21, in 9 days")));
  });
});
