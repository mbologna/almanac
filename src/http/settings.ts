// The dashboard's settings form: the place, the sky and each calendar's kinds, applied to the saved
// configuration document. Fields the form doesn't show (alignments, alarms, alerts feeds, windows)
// are kept as they were.
import tzlookup from "@photostructure/tz-lookup";
import { ConfigError, type Config } from "../config/config.ts";
import { ALIASES, KINDS, type Kind } from "../model/kinds.ts";

/** The form's groups of kinds, in the catalog's order. */
export const KIND_GROUPS: [string, Kind[]][] = [
  ["Sun", ["sunrise", "sunset", "noon", "daylight", "night"]],
  [
    "Twilight",
    ["civil-dawn", "civil-dusk", "nautical-dawn", "nautical-dusk", "astro-dawn", "astro-dusk", "dark"],
  ],
  ["Photography", ["golden-morning", "golden-evening", "blue-morning", "blue-evening"]],
  ["Moon", ["phases", "lunar-eclipse", "moonrise", "moonset", "moonup", "crescent"]],
  ["Night sky", ["solar-eclipse", "showers", "planets", "moonless"]],
  ["Year", ["seasons", "crossquarter", "align", "clocks", "facts", "milestones", "week", "progress"]],
  ["Weather", ["weather"]],
];

/** What a new calendar starts with. */
export const PRESETS: Record<string, { label: string; feed: Record<string, string[]> }> = {
  everything: { label: "Everything, one all-day event a day", feed: {} },
  sun: {
    label: "Sun: civil twilight, sunrise and sunset",
    feed: { events: ["civil-dawn", "civil-dusk", "sun"] },
  },
  moon: { label: "Moon: phases and eclipses, all day", feed: { daily: ALIASES.moon! } },
  sky: {
    label: "Night sky: eclipses, showers, planets",
    feed: { events: ["solar-eclipse", "showers", "planets"] },
  },
  year: {
    label: "Year: seasons, clocks, facts, milestones, progress",
    feed: { events: ["year", "progress"] },
  },
};

type Form = Record<string, string | File | (string | File)[]>;
type RawFeed = Record<string, unknown> & {
  mode?: string;
  title?: string;
  events?: string[];
  daily?: string[];
};
type Raw = Record<string, unknown> & { place?: Record<string, unknown>; feeds?: Record<string, RawFeed> };

function text(form: Form, key: string): string {
  const v = form[key];
  return typeof v === "string" ? v.trim() : "";
}

function number(form: Form, key: string): number {
  const v = text(form, key);
  return v === "" ? NaN : Number(v);
}

/** The zone at a place, from its coordinates. */
export function zoneAt(lat: number, lon: number): string {
  return tzlookup(lat, lon);
}

/** The configuration document after the form's changes; parseConfig checks it before it's saved. */
export function applySettings(raw: unknown, config: Config, form: Form): Raw {
  const next = structuredClone((raw ?? {}) as Raw);
  const lat = number(form, "place.lat");
  const lon = number(form, "place.lon");
  const tz = text(form, "place.tz");
  const auto = tz === "" || tz === "auto";
  if (auto && !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180))
    throw new ConfigError("place: a latitude and a longitude are needed to find the time zone");
  next.place = {
    ...next.place,
    name: text(form, "place.name") || "Home",
    lat,
    lon,
    tz: auto ? zoneAt(lat, lon) : tz,
    // The ground's height above the land around, plus about 3 m a floor
    elev: Math.round((number(form, "place.ground") || 0) + 3 * (number(form, "place.floor") || 0)),
  };
  if (text(form, "sky")) next.sky = text(form, "sky");
  next.weather = text(form, "weather") === "1";
  // Descriptions are always complete now: an older configuration's detail level goes
  delete next.detail;
  for (const feed of Object.values(next.feeds ?? {})) delete feed.detail;

  const feeds: Record<string, RawFeed> = {};
  for (const name of Object.keys(config.feeds)) {
    if (text(form, `feed.${name}.remove`)) continue;
    const feed: RawFeed = { ...next.feeds?.[name] };
    const title = text(form, `feed.${name}.title`);
    if (title) feed.title = title;
    else delete feed.title;
    if (feed.mode !== "alerts") {
      // Each kind's choice: off, its own event, a line in the daily event, or both
      const chosen = (Object.keys(KINDS) as Kind[]).map(
        (k) => [k, text(form, `feed.${name}.kind.${k}`)] as const,
      );
      const events = chosen.filter(([, v]) => v === "event" || v === "both").map(([k]) => k);
      const daily = chosen.filter(([, v]) => v === "daily" || v === "both").map(([k]) => k);
      // Nothing ticked: the feed sums up everything, which the configuration says by omission
      delete feed.events;
      delete feed.daily;
      if (events.length || daily.length) Object.assign(feed, { events, daily });
    }
    feeds[name] = feed;
  }
  const added = text(form, "new.name").toLowerCase();
  if (added) {
    if (feeds[added]) throw new ConfigError(`feeds.${added}: there is a calendar with that name already`);
    feeds[added] = { ...structuredClone(PRESETS[text(form, "new.preset")]?.feed ?? {}) };
    if (text(form, "new.title")) feeds[added].title = text(form, "new.title");
  }
  if (!Object.keys(feeds).length) throw new ConfigError("feeds: keep at least one calendar");
  next.feeds = feeds;
  return next;
}
