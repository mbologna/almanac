import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bestTime, crescents, yallop, yallopQ } from "../src/sky/crescent.ts";
import { phasesBetween } from "../src/sky/instants.ts";
import { moonEvents } from "../src/sky/moon.ts";
import type { Place } from "../src/sky/place.ts";
import { sunDay } from "../src/sky/sun.ts";
import { yallopClass } from "../src/sky/visibility.ts";
import { place } from "./fixtures.ts";

const utc = (iso: string) => Date.parse(iso) / 1000;
const near = (actual: number, expected: number, tolerance: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual} vs ${expected}`);

const bergamo = place({ name: "Bergamo", lat: 45.69, lon: 9.67, zone: "Europe/Rome" });
const sydney = place({ name: "Sydney", lat: -33.87, lon: 151.21, zone: "Australia/Sydney" });

/** Yallop's class at the best time of an evening, or "-" when the moon is down at sunset. */
function evening(p: Place, date: string): string {
  const sunset = sunDay(p, Temporal.PlainDate.from(date)).sunset!;
  const [next] = moonEvents(p, sunset, sunset + 86400);
  return next?.kind === "set" ? yallopClass(yallop(p, bestTime(sunset, next.at)).q) : "-";
}

function youngIn(p: Place, from: string, to: string) {
  return crescents(p, utc(from), utc(to)).filter((c) => c.kind === "young");
}

describe("Yallop's q-test (NAO Technical Note 69, 1997)", () => {
  // https://webspace.science.uu.nl/~gent0113/islam/downloads/naotn_69.pdf
  it("gives Table 4's q from its ARCV and W'", () => {
    // [observation, ARCV °, W' ′, q], to the paper's rounding (0.1°, 0.01′)
    const rows: [number, number, number, number][] = [
      [278, 8.5, 0.18, -0.222],
      [86, 10.3, 0.26, -0.001],
      [210, 17.1, 0.87, 1.024],
      [166, 8.3, 0.25, -0.205],
      [207, 18.6, 0.84, 1.158],
    ];
    for (const [no, arcv, width, q] of rows) near(yallopQ(arcv, width), q, 0.008, `No ${no}`);
  });

  it("puts the A, D and E limits where section 6 derives them (DAZ 0, Bruin's W = 15′ (1 − cos ARCL))", () => {
    const limit = (arcl: number) => yallopQ(arcl, 15 * (1 - Math.cos((arcl * Math.PI) / 180)));
    near(limit(12), 0.216, 0.001, "A: ARCL 12°");
    near(limit(8.5), -0.232, 0.001, "D: ARCL 8.5°");
    near(limit(8), -0.293, 0.001, "E: ARCL 8°");
  });

  it("reproduces Table 4's best-time ARCL, ARCV, DAZ, age, lag, parallax, W' and q, evening and morning", () => {
    // [No, local date, E/M, JD of new moon − 2 400 000, lat, lon, zone, ARCL, ARCV, DAZ, Age h, Lag min, π ′, W' ′, q]
    const rows: [number, string, "E" | "M", number, number, number, string, ...number[]][] = [
      [
        278,
        "1990-02-25",
        "E",
        47947.872,
        35.6,
        -83.5,
        "Etc/GMT+6",
        8.5,
        8.5,
        -0.6,
        14.8,
        38.3,
        59.4,
        0.18,
        -0.222,
      ],
      [
        251,
        "1990-05-24",
        "E",
        48035.993,
        34.2,
        -118.1,
        "Etc/GMT+8",
        10.1,
        10.1,
        0.7,
        15.4,
        51.9,
        61.2,
        0.26,
        -0.014,
      ],
      [
        86,
        "1913-11-28",
        "E",
        20099.57,
        -33.9,
        18.5,
        "Etc/GMT-1",
        10.3,
        10.3,
        0,
        16.4,
        53.1,
        58.7,
        0.26,
        -0.001,
      ],
      [
        232,
        "1988-05-15",
        "M",
        47297.425,
        37.2,
        -84.1,
        "Etc/GMT+6",
        7.7,
        7.1,
        -2.8,
        -12,
        -34.8,
        58.2,
        0.14,
        -0.383,
      ],
      [
        166,
        "1981-07-30",
        "M",
        44816.662,
        42.3,
        -71.3,
        "Etc/GMT+5",
        10.1,
        8.3,
        -5.8,
        -18.6,
        -45.2,
        59,
        0.25,
        -0.205,
      ],
      [
        210,
        "1933-09-18",
        "M",
        27335.264,
        48.6,
        7.7,
        "Etc/GMT-1",
        19.3,
        17.1,
        -9.1,
        -37.9,
        -101.3,
        56.6,
        0.87,
        1.024,
      ],
    ];
    for (const [no, date, when, jd, lat, lon, zone, arcl, arcv, daz, age, lag, parallax, width, q] of rows) {
      const p = place({ name: `No ${no}`, lat, lon, zone });
      const day = sunDay(p, Temporal.PlainDate.from(date));
      const sun = when === "E" ? day.sunset! : day.sunrise!;
      const events =
        when === "E" ? moonEvents(p, sun, sun + 86400) : moonEvents(p, sun - 86400, sun).reverse();
      const moon = events.find((e) => e.kind === (when === "E" ? "set" : "rise"))!.at;
      const at = bestTime(sun, moon);
      const y = yallop(p, at);
      const newMoon = (jd! - 40587.5) * 86400;
      near(y.arcl, arcl!, 0.11, `No ${no} ARCL`);
      near(y.arcv, arcv!, 0.11, `No ${no} ARCV`);
      near(y.daz, daz!, 0.11, `No ${no} DAZ`);
      near((at - newMoon) / 3600, age!, 0.11, `No ${no} age`);
      near((moon - sun) / 60, lag!, 0.2, `No ${no} lag`);
      near(y.parallax, parallax!, 0.06, `No ${no} parallax`);
      near(y.width, width!, 0.006, `No ${no} W'`);
      near(y.q, q!, 0.003, `No ${no} q`);
    }
  });
});

describe("young crescents against HM Nautical Almanac Office's 2026 predictions", () => {
  // HMNAO's monthly summaries tabulate, per city and evening, Yallop's class at the best time:
  // A "Easily Visible", B "Visible in perfect conditions", C "May need optical aid", D "Will need
  // optical aid", E "Not visible with a conventional telescope", "-" "Not Visible" (F or the moon
  // already set). The first A or B evening is the young crescent.
  const cities = {
    Mecca: place({ name: "Mecca", lat: 21.4225, lon: 39.8262, zone: "Asia/Riyadh" }),
    Rabat: place({ name: "Rabat", lat: 34.0209, lon: -6.8416, zone: "Africa/Casablanca" }),
    London: place({ name: "London", lat: 51.5074, lon: -0.1278, zone: "Europe/London" }),
    Glasgow: place({ name: "Glasgow", lat: 55.8642, lon: -4.2518, zone: "Europe/London" }),
    "New York": place({ name: "New York", lat: 40.7128, lon: -74.006, zone: "America/New_York" }),
    "Los Angeles": place({ name: "Los Angeles", lat: 34.0522, lon: -118.2437, zone: "America/Los_Angeles" }),
    Jakarta: place({ name: "Jakarta", lat: -6.2088, lon: 106.8456, zone: "Asia/Jakarta" }),
    Dhaka: place({ name: "Dhaka", lat: 23.8103, lon: 90.4125, zone: "Asia/Dhaka" }),
    Cairo: place({ name: "Cairo", lat: 30.0444, lon: 31.2357, zone: "Africa/Cairo" }),
    Istanbul: place({ name: "Istanbul", lat: 41.0082, lon: 28.9784, zone: "Europe/Istanbul" }),
    Lagos: place({ name: "Lagos", lat: 6.5244, lon: 3.3792, zone: "Africa/Lagos" }),
    "Cape Town": place({ name: "Cape Town", lat: -33.9249, lon: 18.4241, zone: "Africa/Johannesburg" }),
  };
  type City = keyof typeof cities;
  // [month, source, first evening, { city: classes from the first evening on }]
  const months: [string, string, string, Partial<Record<City, string>>][] = [
    [
      "February",
      "https://assets.publishing.service.gov.uk/media/699c463931713b50fd49c022/Crescent_Moon_Visibility_summary_for_February_2026.pdf",
      "2026-02-17",
      {
        Mecca: "-A",
        London: "-A",
        Glasgow: "-A",
        "New York": "-A",
        Jakarta: "-BA",
        Dhaka: "-A",
        Istanbul: "-A",
        "Cape Town": "-CA",
      },
    ],
    [
      "March",
      "https://assets.publishing.service.gov.uk/media/699c45df31713b50fd49c020/Crescent_Moon_Visibility_summary_for_March_2026.pdf",
      "2026-03-19",
      {
        Mecca: "-A",
        Rabat: "CA",
        London: "CA",
        Glasgow: "CA",
        "New York": "A",
        "Los Angeles": "A",
        Jakarta: "-A",
        Cairo: "EA",
        Istanbul: "DA",
        Lagos: "EA",
        "Cape Town": "-A",
      },
    ],
    [
      "May",
      "https://assets.publishing.service.gov.uk/media/699c44d9d2b9c6ec5b6fbbb7/Crescent_Moon_Visibility_summary_for_May_2026.pdf",
      "2026-05-16",
      {
        Mecca: "-A",
        London: "-A",
        Glasgow: "-A",
        "Los Angeles": "-A",
        Jakarta: "--A",
        Dhaka: "-BA",
        Cairo: "-A",
        "Cape Town": "--A",
      },
    ],
  ];

  for (const [month, source, first, expected] of months) {
    it(`gives HMNAO's classes and first easy evening for ${month} 2026 (${source})`, () => {
      for (const [city, classes] of Object.entries(expected) as [City, string][]) {
        const p = cities[city];
        const start = Temporal.PlainDate.from(first);
        [...classes].forEach((grade, i) => {
          const date = start.add({ days: i }).toString();
          const ours = evening(p, date);
          // HMNAO's "Not Visible" covers class F as well as a moon already down
          assert.ok(
            grade === "-" ? ours === "-" || ours === "F" : ours === grade,
            `${city} ${date}: ${ours}`,
          );
        });
        // almanac lists only class A, "easily visible": the first evening HMNAO rates A
        const [young] = youngIn(p, `${first}T00:00:00Z`, `${start.add({ days: 6 })}T00:00:00Z`);
        const easy = classes.search(/A/);
        assert.equal(
          young?.date.toString() ?? null,
          easy < 0 ? null : start.add({ days: easy }).toString(),
          city,
        );
        if (young) assert.equal(young.best.class, "A", city);
      }
    });
  }
});

describe("crescents in Bergamo around the 2026-12-09 new moon", () => {
  const [newMoon] = phasesBetween(utc("2026-12-08T00:00:00Z"), utc("2026-12-10T00:00:00Z"));
  const found = crescents(bergamo, utc("2026-12-01T00:00:00Z"), utc("2026-12-20T00:00:00Z"));
  const old = found.find((c) => c.kind === "old")!;
  const young = found.find((c) => c.kind === "young")!;

  it("finds the old crescent on Dec 7 and the young one on Dec 11, both easily visible (class A)", () => {
    assert.deepEqual(
      found.map((c) => [c.kind, c.date.toString(), c.best.class]),
      [
        ["old", "2026-12-07", "A"],
        ["young", "2026-12-11", "A"],
      ],
    );
    // Dec 10's young crescent is class B, visible only in perfect conditions: left out
    assert.equal(evening(bergamo, "2026-12-10"), "B");
    for (const c of found) assert.equal(c.newMoon, newMoon!.at);
  });

  it("keeps both within three days of the new moon, at a plausible age for the naked eye", () => {
    const day = Temporal.PlainDate.from("2026-12-09");
    for (const c of found) assert.ok(Math.abs(c.date.since(day).days) <= 3, c.date.toString());
    assert.ok(young.age > 20 && young.age < 72, `young age ${young.age}`);
    assert.ok(old.age < -20 && old.age > -72, `old age ${old.age}`);
    assert.ok(young.lit > 0.5 && young.lit < 10, `young lit ${young.lit}`);
  });

  it("spans sunset to moonset and moonrise to sunrise, with the moon low in the SW and SE", () => {
    assert.equal(young.from, sunDay(bergamo, young.date).sunset);
    assert.equal(old.to, sunDay(bergamo, old.date).sunrise);
    for (const c of found) {
      assert.ok(c.from < c.best.at && c.best.at < c.to);
      assert.ok(c.best.altitude > 0 && c.best.altitude < 15, `${c.kind} altitude ${c.best.altitude}`);
    }
    assert.ok(young.best.azimuth > 200 && young.best.azimuth < 250, `young azimuth ${young.best.azimuth}`);
    assert.ok(old.best.azimuth > 110 && old.best.azimuth < 160, `old azimuth ${old.best.azimuth}`);
  });

  it("returns only crescents whose period starts in the range", () => {
    assert.deepEqual(crescents(bergamo, young.from, young.from + 1), [young]);
    assert.deepEqual(crescents(bergamo, old.from + 1, young.from), []);
  });
});

describe("crescents in the southern hemisphere (Sydney)", () => {
  it("waits for Mar 21 2026, as HMNAO says for south-eastern Australia", () => {
    // HMNAO, March 2026: easy sightings on Mar 20 except "New Zealand, the south-eastern part of
    // Australia and the southernmost part of South America", which see it on Mar 21
    assert.equal(evening(sydney, "2026-03-20"), "C");
    const [young] = youngIn(sydney, "2026-03-19T00:00:00Z", "2026-03-25T00:00:00Z");
    assert.equal(young?.date.toString(), "2026-03-21");
  });

  it("finds one old and one young crescent a lunation, the young one in the west, the old one in the east", () => {
    const year = crescents(sydney, utc("2026-01-01T00:00:00Z"), utc("2027-01-01T00:00:00Z"));
    const newMoons = phasesBetween(utc("2026-01-01T00:00:00Z"), utc("2027-01-01T00:00:00Z")).filter(
      (p) => p.kind === 0,
    );
    for (const kind of ["old", "young"] as const) {
      const ones = year.filter((c) => c.kind === kind);
      assert.ok(Math.abs(ones.length - newMoons.length) <= 1, `${kind}: ${ones.length}`);
      for (const c of ones) {
        assert.ok(kind === "young" ? c.age > 12 && c.age < 72 : c.age < -12 && c.age > -72, `${c.date}`);
        assert.ok(kind === "young" ? c.best.azimuth > 180 : c.best.azimuth < 180, `${c.date}`);
      }
    }
  });
});
