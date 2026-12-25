// The dashboard's settings form: the place, the sky and each calendar's kinds, applied to the saved
// configuration document. Fields the form doesn't show (windows) are kept as they were; fields
// almanac no longer reads (alignments, alarms, alerts) go.
import tzlookup from "@photostructure/tz-lookup";
import { ConfigError, type Config } from "../config/config.ts";
import { KINDS, type Kind } from "../model/kinds.ts";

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
  ["Year", ["seasons", "crossquarter", "clocks", "facts", "milestones", "week", "progress"]],
  ["Weather", ["weather"]],
];

/** The ready-made calendars, in the dashboard's order: each a subscription of its own, switched on
 * or off. The names are the feeds' (a feed's URL is keyed by its name, so they never change). */
export interface Ready {
  icon: string;
  title: string;
  /** What it holds, in a line. */
  blurb: string;
  events: Kind[];
  daily: Kind[];
}

export const CALENDARS: Record<string, Ready> = {
  sun: {
    icon: "🌅",
    title: "Sun",
    blurb: "First light, sunrise, sunset and last light, every day.",
    events: ["sunrise", "sunset", "civil-dawn", "civil-dusk"],
    daily: [],
  },
  moon: {
    icon: "🌕",
    title: "Moon",
    blurb: "Phases, the moon up at night, the first crescent and lunar eclipses.",
    events: ["phases", "lunar-eclipse", "moonup", "crescent"],
    daily: [],
  },
  sky: {
    icon: "🪐",
    title: "Night sky",
    blurb: "Planets you can see, meteor showers worth going out for, dark moonless hours, solar eclipses.",
    events: ["solar-eclipse", "showers", "planets", "moonless"],
    daily: [],
  },
  year: {
    icon: "🗓️",
    title: "Year",
    blurb:
      "Seasons and their midpoints, clock changes, turning points of daylight, progress through the year.",
    events: ["seasons", "crossquarter", "clocks", "facts", "milestones", "progress"],
    daily: [],
  },
  weather: {
    icon: "🌦️",
    title: "Weather",
    blurb: "The next seven days' forecast, one all-day event a day, with what it means for your day.",
    events: ["weather"],
    daily: [],
  },
  light: {
    icon: "✨",
    title: "Photo light",
    blurb: "Golden and blue hours, morning and evening.",
    events: ["golden-morning", "golden-evening", "blue-morning", "blue-evening"],
    daily: [],
  },
  day: {
    icon: "📊",
    title: "Day in brief",
    blurb: "Everything in one all-day event a day: the sun's span, the moon, planets, what's rare.",
    events: [],
    daily: (Object.keys(KINDS) as Kind[]).filter((k) => KINDS[k] !== "day"),
  },
};

/** A ready-made calendar's configuration: its kinds, as the configuration writes them. */
function readyFeed(r: Ready): RawFeed {
  return r.events.length ? { events: [...r.events], daily: [...r.daily] } : {};
}

/** Whether a feed holds exactly its ready-made calendar's kinds. */
export function isStandard(name: string, feed: { kinds: Kind[]; daily: Kind[] }): boolean {
  const r = CALENDARS[name];
  const same = (a: Kind[], b: Kind[]) => a.length === b.length && a.every((k) => b.includes(k));
  return !!r && same(feed.kinds, r.events) && same(feed.daily, r.daily);
}

type Form = Record<string, string | File | (string | File)[]>;
export type RawFeed = Record<string, unknown> & {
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
  /** A calendar as the form leaves it: its name, and each kind off, its own event or in the daily one. */
  const edited = (name: string): RawFeed => {
    const feed: RawFeed = { ...next.feeds?.[name] };
    delete feed.detail;
    delete feed.mode;
    delete feed.alarms;
    delete feed.alerts;
    const title = text(form, `feed.${name}.title`);
    if (title) feed.title = title;
    else delete feed.title;
    const chosen = (Object.keys(KINDS) as Kind[]).map(
      (k) => [k, text(form, `feed.${name}.kind.${k}`)] as const,
    );
    const events = chosen.filter(([, v]) => v === "event").map(([k]) => k);
    const daily = chosen.filter(([, v]) => v === "daily").map(([k]) => k);
    // Nothing ticked: the feed sums up everything, which the configuration says by omission
    delete feed.events;
    delete feed.daily;
    if (events.length || daily.length) Object.assign(feed, { events, daily });
    return feed;
  };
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
  delete next.align;

  const feeds: Record<string, RawFeed> = {};
  // The ready-made calendars first, in their order: a switch each, off removes the feed
  for (const [name, ready] of Object.entries(CALENDARS)) {
    if (text(form, `cal.${name}`) !== "1") continue;
    feeds[name] = config.feeds[name]
      ? edited(name)
      : { title: `Almanac · ${ready.title}`, ...readyFeed(ready) };
    if (text(form, `feed.${name}.reset`)) {
      delete feeds[name].events;
      delete feeds[name].daily;
      Object.assign(feeds[name], readyFeed(ready));
    }
  }
  for (const name of Object.keys(config.feeds))
    if (!CALENDARS[name] && !text(form, `feed.${name}.remove`)) feeds[name] = edited(name);
  const added = text(form, "new.name").toLowerCase();
  if (added) {
    if (CALENDARS[added]) throw new ConfigError(`feeds.${added}: that's a ready-made calendar: switch it on`);
    if (feeds[added]) throw new ConfigError(`feeds.${added}: there is a calendar with that name already`);
    const from = CALENDARS[text(form, "new.preset")];
    feeds[added] = from ? readyFeed(from) : {};
    if (text(form, "new.title")) feeds[added].title = text(form, "new.title");
  }
  if (!Object.keys(feeds).length) throw new ConfigError("feeds: keep at least one calendar");
  next.feeds = feeds;
  return next;
}
