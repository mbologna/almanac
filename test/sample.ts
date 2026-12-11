// Sample feeds that exercise every kind and every kind of place, for the width and snapshot tests
// and tools/measure-widths.ts: a year from 2026-12-09, lean and full.
import { parseConfig, type Config } from "../src/config/config.ts";
import { ALIASES } from "../src/model/kinds.ts";
import { feedEventList } from "../src/model/feed.ts";
import type { CalEvent } from "../src/model/events.ts";

export const PLACES = [
  { name: "Bergamo", lat: 45.69, lon: 9.67, tz: "Europe/Rome", elev: 0 },
  { name: "Tromsø", lat: 69.6492, lon: 18.9553, tz: "Europe/Oslo", elev: 0 },
  { name: "Sydney", lat: -33.8688, lon: 151.2093, tz: "Australia/Sydney", elev: 0 },
  { name: "Quito", lat: -0.1807, lon: -78.4678, tz: "America/Guayaquil", elev: 2850 },
  { name: "Reykjavik", lat: 64.1466, lon: -21.9426, tz: "Atlantic/Reykjavik", elev: 0 },
  { name: "Longyearbyen", lat: 78.2232, lon: 15.6267, tz: "Arctic/Longyearbyen", elev: 0 },
];

export const NOW = Date.parse("2026-12-09T08:00:00Z") / 1000;

export function sampleConfig(place: (typeof PLACES)[number], detail: "lean" | "full"): Config {
  return parseConfig({
    place,
    sky: "dark",
    detail,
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

/** Every event of every sample place, lean and full. */
export function sampleEvents(): CalEvent[] {
  const out: CalEvent[] = [];
  for (const place of PLACES)
    for (const detail of ["lean", "full"] as const) {
      const config = sampleConfig(place, detail);
      for (const feed of Object.values(config.feeds)) out.push(...feedEventList(config, feed, "secret", NOW));
    }
  return out;
}
