import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { glyphs, isProse, points, WIDTH } from "../src/render/width.ts";
import { widths } from "./fixtures.ts";
import { sampleEvents } from "./sample.ts";

const table = widths();

describe("line widths in macOS Calendar's popover", () => {
  it("measures like the old projects did", () => {
    assert.deepEqual(
      glyphs("☀️ Sun"),
      ["☀️", " ", "S", "u", "n"],
      "the sun with its variation selector is one emoji",
    );
    assert.equal(points("🟦".repeat(12), table), 252, "an emoji is 21 pt");
    assert.ok(points("00 🟦🟦🟦🟦🟨🟨🟨🟨🟦🟦🟦🟦 24", table) > WIDTH, "the bar with hour labels wrapped");
    assert.ok(Math.abs(points("Moonless from 18:25 to moonrise 00:44", table) - 278.9) < 0.1);
  });

  it("fits every data line of every sample feed (six places, every kind, lean and full, a year)", () => {
    const tooWide = new Set<string>();
    const unmeasured = new Set<string>();
    for (const e of sampleEvents())
      for (const line of e.description.split("\n")) {
        if (isProse(line)) continue;
        try {
          if (points(line, table) > WIDTH) tooWide.add(line);
        } catch (missing) {
          unmeasured.add((missing as RangeError).message);
        }
      }
    assert.deepEqual([...unmeasured].sort(), [], "measure them with `node tools/measure-widths.ts` (macOS)");
    assert.deepEqual([...tooWide].sort().slice(0, 20), []);
  });
});
