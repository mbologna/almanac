// Sample feeds that exercise every kind and every kind of place, for the width and snapshot tests
// and tools/measure-widths.ts: a year from 2026-12-09.
import { parseConfig, type Config } from "../src/config/config.ts";
import { ALIASES } from "../src/model/kinds.ts";
import { feedEventList } from "../src/model/feed.ts";
import type { CalEvent } from "../src/model/events.ts";
import type { Forecast } from "../src/weather/forecast.ts";

export const PLACES = [
  { name: "Bergamo", lat: 45.69, lon: 9.67, tz: "Europe/Rome", elev: 0 },
  { name: "Tromsø", lat: 69.6492, lon: 18.9553, tz: "Europe/Oslo", elev: 0 },
  { name: "Sydney", lat: -33.8688, lon: 151.2093, tz: "Australia/Sydney", elev: 0 },
  { name: "Quito", lat: -0.1807, lon: -78.4678, tz: "America/Guayaquil", elev: 2850 },
  { name: "Reykjavik", lat: 64.1466, lon: -21.9426, tz: "Atlantic/Reykjavik", elev: 0 },
  { name: "Longyearbyen", lat: 78.2232, lon: 15.6267, tz: "Arctic/Longyearbyen", elev: 0 },
];

export const NOW = Date.parse("2026-12-09T08:00:00Z") / 1000;

/** Seven days of a sky that clears and clouds over every few hours, so that the sample has every
 * kind of cloud and weather line: clear, clear spells, hidden, none past the forecast, every kind of
 * weather. */
export const CLOUDS: Forecast = {
  issued: NOW,
  hours: Array.from({ length: 7 * 24 }, (_, i) => {
    const cloudy = i % 5 < 2;
    // Weather too, at its widest: storms, snow and rain, gusts, two-digit temperatures either side of 0
    const codes = [95, 73, 63, 81, 53, 45, 3, 2, 1, 0];
    return {
      at: NOW + i * 3600,
      total: cloudy ? 100 : 0,
      low: cloudy ? 100 : 0,
      mid: 0,
      high: 0,
      visibility: 30_000,
      temperature: (i % 48) - 18,
      rainChance: cloudy ? 100 : 30,
      rain: cloudy ? 12.5 : 0,
      code: codes[Math.floor(i / 6) % codes.length]!,
      gusts: cloudy ? 110 : 20,
    };
  }),
};

export function sampleConfig(place: (typeof PLACES)[number]): Config {
  return parseConfig({
    place,
    sky: "dark",
    align: [{ bearing: 260, name: "Via Roma" }, { bearing: 100 }],
    past: 0,
    days: 366,
    feeds: {
      all: { events: ALIASES.all },
      // Every timed kind but noon, summed up daily: the timeline's lines carry 👉 with their spans
      daily: { daily: ALIASES.all!.filter((k) => k !== "noon") },
    },
  });
}

/** Every event of every sample place. */
export function sampleEvents(): CalEvent[] {
  const out: CalEvent[] = [];
  for (const place of PLACES) {
    const config = sampleConfig(place);
    for (const feed of Object.values(config.feeds))
      out.push(...feedEventList(config, feed, "secret", NOW, CLOUDS));
  }
  return out;
}
