import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Body, engine, position } from "../src/sky/astro.ts";
import { observerOf } from "../src/sky/place.ts";
import { SHOWERS, showerNights, showerPeak, type Shower, type ShowerNight } from "../src/sky/showers.ts";
import { sunDay } from "../src/sky/sun.ts";
import { RADIANT_MINIMUM_ALTITUDE, type Sky } from "../src/sky/visibility.ts";
import { place } from "./fixtures.ts";

const bergamo = place({ name: "Bergamo", lat: 45.69, lon: 9.67, zone: "Europe/Rome" });
const sydney = place({ name: "Sydney", lat: -33.87, lon: 151.21, zone: "Australia/Sydney" });

const utc = (iso: string) => Date.parse(iso) / 1000;
const shower = (name: string): Shower => SHOWERS.find((s) => s.name === name)!;
const year = (y: number) => [utc(`${y}-01-01T00:00Z`), utc(`${y + 1}-01-01T00:00Z`)] as const;

/** A year's shower nights; `minimum` 0 keeps the weak ones, to see the rate formula at work. */
function nights(p: typeof bergamo, y: number, sky: Sky, minimum?: number): Map<string, ShowerNight> {
  const [start, stop] = year(y);
  return new Map(showerNights(p, start, stop, sky, minimum).map((n) => [n.name, n]));
}

const hhmm = (t: number, zone: string) =>
  Temporal.Instant.fromEpochMilliseconds(Math.round(t / 60) * 60000)
    .toZonedDateTimeISO(zone)
    .toPlainTime()
    .toString()
    .slice(0, 5);

describe("meteor shower peaks", () => {
  it("puts the 2026 Perseids on the night of Aug 12-13, at the node IMO gives (Aug 13, 02h-04h UT)", () => {
    const peak = showerPeak(shower("Perseids"), 2026);
    assert.ok(
      peak >= utc("2026-08-13T02:00Z") && peak <= utc("2026-08-13T04:00Z"),
      new Date(peak * 1000).toISOString(),
    );
  });

  it("puts the 2026 Geminids on Dec 14 near 14h UT, inside IMO's Dec 13 21h - Dec 14 18h UT", () => {
    const peak = showerPeak(shower("Geminids"), 2026);
    assert.ok(Math.abs(peak - utc("2026-12-14T14:00Z")) <= 30 * 60, new Date(peak * 1000).toISOString());
  });

  it("converts IMO's J2000 solar longitude to the engine's of date (Lyrids Apr 22 19:40, Leonids Nov 17 23:45 UT)", () => {
    for (const [name, iso] of [
      ["Lyrids", "2026-04-22T19:40Z"],
      ["Leonids", "2026-11-17T23:45Z"],
      ["Quadrantids", "2026-01-03T21:00Z"],
    ] as const) {
      const peak = showerPeak(shower(name), 2026);
      assert.ok(Math.abs(peak - utc(iso)) <= 30 * 60, `${name} ${new Date(peak * 1000).toISOString()}`);
    }
  });
});

describe("meteor showers seen by eye", () => {
  it("shows the 2026 Geminids from a suburb of Bergamo, in the fully dark night with the radiant high", () => {
    const gem = nights(bergamo, 2026, "suburban").get("Geminids")!;
    assert.ok(gem);
    // The night nearest the 13:46 UT peak is the evening of Dec 14 (its solar midnight is 9.6 h away)
    assert.equal(gem.date.toString(), "2026-12-14");
    // ZHR 150 × 2.6^(5.0 − 6.5) × sin 77.3° (the radiant's culmination at 45.7°N) = 34.9 without the
    // moon; the 29% crescent sets in the evening, up for well under half the window, so at most
    // 2 × 0.29 × 0.5 magnitudes lost: 34.9 × 2.6^-0.29 = 26
    assert.ok(gem.best.rate >= 26 && gem.best.rate <= 35, `${gem.best.rate}`);
    // IMO: the radiant "culminates near 02h local time"
    assert.ok(gem.best.radiantAltitude > 75);
    assert.ok(hhmm(gem.best.at, bergamo.zone) >= "01:45" && hhmm(gem.best.at, bergamo.zone) <= "02:45");
    assert.equal(gem.moonUp, false);

    const dusk = sunDay(bergamo, gem.date).angles.astro.end!;
    const dawn = sunDay(bergamo, gem.date.add({ days: 1 })).angles.astro.begin!;
    assert.ok(gem.from >= dusk && gem.to <= dawn && gem.from < gem.best.at && gem.best.at <= gem.to);

    engine.DefineStar(Body.Star3, 112 / 15, 33, 1000);
    for (const t of [gem.from, (gem.from + gem.to) / 2, gem.to]) {
      const altitude = position(Body.Star3, observerOf(bergamo), t).altitude;
      assert.ok(altitude >= RADIANT_MINIMUM_ALTITUDE - 0.1, `${altitude} at ${hhmm(t, bergamo.zone)}`);
    }
  });

  it("lists only showers with 20 meteors an hour or more: none from a city, the big two from a suburb", () => {
    assert.deepEqual([...nights(bergamo, 2026, "city").keys()], []);
    assert.deepEqual([...nights(bergamo, 2026, "suburban").keys()], ["Perseids", "Geminids"]);
    assert.ok(!nights(bergamo, 2026, "dark").has("Lyrids"), "the Lyrids never reach 20 an hour");
    assert.ok(nights(bergamo, 2026, "dark", 0).has("Lyrids"), "though a dark sky shows a few");
  });

  it("shows a southern shower better from Sydney than from Bergamo", () => {
    // 2027 Southern Delta Aquariids under a moonless dark sky: the radiant culminates 72° up at
    // Sydney but only 28° at Bergamo
    const south = nights(sydney, 2027, "dark", 0).get("Southern Delta Aquariids")!;
    const north = nights(bergamo, 2027, "dark", 0).get("Southern Delta Aquariids")!;
    assert.ok(south.best.radiantAltitude > 70 && north.best.radiantAltitude < 30);
    assert.ok(south.best.rate > 1.5 * north.best.rate, `${south.best.rate} vs ${north.best.rate}`);
    // The Eta Aquariids' radiant only clears 20° at Bergamo after dawn has begun
    assert.ok(nights(sydney, 2026, "dark", 0).has("Eta Aquariids"));
    assert.ok(!nights(bergamo, 2026, "dark", 0).has("Eta Aquariids"));
  });

  it("counts fewer meteors when a bright moon is up", () => {
    // The Geminids under a 5% moon (2028) and an almost full one up all night (2027)
    const dark = nights(bergamo, 2028, "suburban", 0).get("Geminids")!;
    const moonlit = nights(bergamo, 2027, "suburban", 0).get("Geminids")!;
    assert.ok(dark.moonLit < 10 && !dark.moonUp);
    assert.ok(moonlit.moonLit > 90 && moonlit.moonUp);
    assert.ok(Math.abs(dark.best.radiantAltitude - moonlit.best.radiantAltitude) < 0.5);
    assert.ok(moonlit.best.rate < dark.best.rate / 4, `${moonlit.best.rate} vs ${dark.best.rate}`);
  });

  it("only returns peaks inside the range, in order", () => {
    const december = showerNights(bergamo, utc("2026-12-01T00:00Z"), utc("2027-01-01T00:00Z"), "dark");
    assert.deepEqual(
      december.map((n) => n.name),
      ["Geminids"],
    );
    const [start, stop] = year(2028);
    const all = showerNights(bergamo, start, stop, "dark");
    assert.ok(
      all.every((n, i) => n.peak >= start && n.peak < stop && (i === 0 || all[i - 1]!.peak <= n.peak)),
    );
  });
});
