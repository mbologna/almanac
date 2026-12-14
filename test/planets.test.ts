import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { planetsTonight } from "../src/sky/planets.ts";
import { brightness, compass, height, meteorRate, yallopClass } from "../src/sky/visibility.ts";
import { place } from "./fixtures.ts";

const bergamo = place({ name: "Bergamo", lat: 45.69, lon: 9.67, zone: "Europe/Rome" });
const hhmm = (t: number) =>
  Temporal.Instant.fromEpochMilliseconds(Math.round(t / 60) * 60000)
    .toZonedDateTimeISO("Europe/Rome")
    .toPlainTime()
    .toString()
    .slice(0, 5);

describe("planets visible to the naked eye", () => {
  it("lists only the unmistakable ones: Jupiter and Venus on Dec 8-9 2026, not Saturn or Mars", () => {
    const windows = planetsTonight(bergamo, Temporal.PlainDate.from("2026-12-08"));
    // Saturn (+0.6) and Mars (+0.3) are up too, but no brighter than many stars
    assert.deepEqual(
      windows.map((w) => [w.planet, hhmm(w.from), hhmm(w.to)]),
      [
        ["Jupiter", "22:43", "07:29"],
        ["Venus", "04:31", "07:35"],
      ],
    );
    const jupiter = windows[0]!;
    assert.equal(hhmm(jupiter.highest.at), "05:08");
    assert.equal(compass(jupiter.highest.azimuth), "S");
    assert.equal(brightness(jupiter.magnitude), "very bright");
    assert.equal(brightness(windows[1]!.magnitude), "brilliant");
  });

  it("brings Mars back near its opposition, brighter than magnitude 0", () => {
    const mars = planetsTonight(bergamo, Temporal.PlainDate.from("2027-02-19")).find(
      (w) => w.planet === "Mars",
    )!;
    assert.ok(mars.magnitude < -1, String(mars.magnitude));
    assert.equal(hhmm(mars.highest.at), "00:40");
  });

  it("leaves out Mercury while it stands too close to the sun", () => {
    const windows = planetsTonight(bergamo, Temporal.PlainDate.from("2026-12-08"));
    assert.equal(
      windows.some((w) => w.planet === "Mercury"),
      false,
    );
  });
});

describe("naked-eye words and formulas", () => {
  it("names heights and directions in plain words", () => {
    assert.equal(height(8), "low");
    assert.equal(height(30), "halfway up");
    assert.equal(height(70), "high");
    assert.equal(compass(237), "WSW");
    assert.equal(compass(359), "N");
  });

  it("expects fewer meteors from a brighter sky and a lower radiant (IMO formula)", () => {
    const dark = meteorRate(150, 2.6, 6.5, 90);
    assert.equal(Math.round(dark), 150);
    assert.ok(meteorRate(150, 2.6, 5.0, 90) < dark / 3);
    assert.ok(meteorRate(150, 2.6, 6.5, 30) < dark * 0.51);
    assert.equal(meteorRate(150, 2.6, 6.5, -5), 0);
  });

  it("classes crescents by Yallop's q", () => {
    assert.equal(yallopClass(0.3), "A");
    assert.equal(yallopClass(0), "B");
    assert.equal(yallopClass(-0.1), "C");
    assert.equal(yallopClass(-0.4), "F");
  });
});
