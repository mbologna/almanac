import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { progress } from "../src/calendar/progress.ts";
import { SYMBOLS } from "../src/render/symbols.ts";
import { progressDays } from "./fixtures.ts";

describe("progress against day-of-year-calendar's recorded events", () => {
  it("matches the title (behind its 🗓️) and description of every recorded date", () => {
    const days = Object.entries(progressDays());
    const mismatches: string[] = [];
    for (const [date, [title, description]] of days) {
      const ours = progress(Temporal.PlainDate.from(date));
      if (ours.title !== `${SYMBOLS.progress} ${title}` || ours.description !== description)
        mismatches.push(date);
    }
    assert.ok(days.length >= 1220, `only ${days.length} recorded dates`);
    assert.deepEqual(
      mismatches,
      [],
      `${mismatches.length} of ${days.length} dates differ, first: ${mismatches.slice(0, 5).join(", ")}`,
    );
  });
});

describe("progress", () => {
  it("counts today as done and rounds down", () => {
    const { title, description } = progress(Temporal.PlainDate.from("2026-12-09"));
    assert.equal(title, "🗓️ W50, Day 343, 93%");
    assert.ok(description.startsWith("Week 50: 42% done, 4 days left\n🔵🔵🟠🔘🔘🔘🔘\n\n"), description);
  });

  it("names the ISO week year when it differs from the calendar year", () => {
    const { title, description } = progress(Temporal.PlainDate.from("2027-01-01"));
    assert.equal(title, "🗓️ W53, Day 1, 0%");
    assert.ok(description.startsWith("First day of 2027\n\nWeek 53 (2026): 71% done, 2 days left\n"));
  });

  it("marks the leap day", () => {
    const { title, description } = progress(Temporal.PlainDate.from("2028-02-29"));
    assert.equal(title, "🗓️ W9, Day 60, 16%");
    assert.ok(description.startsWith("Leap day\n\nWeek 9: 28% done, 5 days left\n"));
    assert.ok(description.includes("\nFebruary: 100% done, last day\n"));
  });

  it("marks the halfway day, day 183 in both year lengths", () => {
    assert.ok(
      progress(Temporal.PlainDate.from("2026-07-02")).description.startsWith(
        "Halfway through 2026\n\nWeek 27: 57% done, 3 days left\n",
      ),
    );
    assert.ok(
      progress(Temporal.PlainDate.from("2028-07-01")).description.startsWith("Halfway through 2028\n"),
    );
  });

  it("says last day rather than 0 days left", () => {
    const lines = progress(Temporal.PlainDate.from("2026-12-31")).description.split("\n");
    for (const line of [
      "December: 100% done, last day",
      "Q4: 100% done, last day",
      "2026: 100% done, last day",
    ])
      assert.ok(lines.includes(line), line);
  });
});
