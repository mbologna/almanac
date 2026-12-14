// The owner's configuration: the place, the sky, the alignments and the named feeds. One JSON
// document, checked at startup (a bad field stops the server with its path): the copy the dashboard
// saved in $ALMANAC_DATA if there is one, else ALMANAC_CONFIG (inline) or ALMANAC_CONFIG_FILE (a
// mounted file or secret).
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { ALIASES, DEFAULT_KINDS, isKind, KINDS, type Kind } from "../model/kinds.ts";
import type { Place } from "../sky/place.ts";
import { SKIES, type Sky } from "../sky/visibility.ts";

function isZone(name: string): boolean {
  try {
    Temporal.Now.zonedDateTimeISO(name);
    return true;
  } catch {
    return false;
  }
}

/** Kinds almanac no longer makes (the Milky Way isn't easy to see from most places): accepted so
 * older configurations parse, and dropped. */
const RETIRED = new Set(["milkyway"]);

const kindName = z
  .string()
  .refine((name) => isKind(name) || Object.hasOwn(ALIASES, name) || RETIRED.has(name), {
    message: "not an event kind or group",
  });

const minutes = z.number().int().min(0).max(1440);

const feedSchema = z
  .object({
    title: z.string().min(1).max(100).optional(),
    /** Kinds that get calendar events of their own. */
    events: z.array(kindName).optional(),
    /** Kinds summed up in one all-day event per date. A feed with neither sums up every timed kind. */
    daily: z.array(kindName).optional(),
    /** No longer used (descriptions are always complete); accepted so older configurations parse. */
    detail: z.enum(["lean", "full"]).optional(),
    /** "alerts": shifted reminder instants for Google, which ignores a feed's alarms. */
    mode: z.enum(["events", "alerts"]).default("events"),
    /** Minutes before each kind's start for an alarm (Apple honours them); `day` is a clock time for all-day events. */
    alarms: z.record(z.string(), z.union([minutes, z.string().regex(/^\d\d:\d\d$/)])).optional(),
    /** For `mode: alerts`: minutes of warning per kind. */
    alerts: z.record(kindName, minutes).optional(),
    past: z.number().int().min(0).max(366).optional(),
    days: z.number().int().min(1).max(800).optional(),
  })
  .strict();

const configSchema = z
  .object({
    place: z
      .object({
        name: z.string().min(1).max(100).default("Home"),
        lat: z.number().min(-90).max(90),
        lon: z.number().min(-180).max(180),
        tz: z.string().refine(isZone, { message: "not an IANA time zone" }),
        elev: z.number().min(0).max(9000).default(0),
      })
      .strict(),
    sky: z.enum(Object.keys(SKIES) as [Sky, ...Sky[]]).default("suburban"),
    /** Leave out the sights Open-Meteo's cloud forecast says clouds will hide (the server sends it
     * the place's coordinates). False: no outside calls, clear skies assumed. */
    weather: z.boolean().default(true),
    /** No longer used, as in a feed. */
    detail: z.enum(["lean", "full"]).optional(),
    align: z
      .array(
        z
          .object({
            bearing: z.number().min(0).lt(360),
            name: z.string().min(1).max(60).optional(),
            horizon: z.number().min(0).max(30).default(0),
          })
          .strict(),
      )
      .default([]),
    past: z.number().int().min(0).max(366).default(30),
    days: z.number().int().min(1).max(800).default(400),
    feeds: z
      .record(z.string(), feedSchema)
      // Checked here rather than on the key schema, whose error Zod reports only as "Invalid key"
      .superRefine((feeds, check) => {
        for (const name of Object.keys(feeds))
          if (!/^[a-z0-9][a-z0-9-]{0,30}$/.test(name))
            check.addIssue({
              code: "custom",
              path: [name],
              message: "feed names are lowercase letters, digits and dashes",
            });
      })
      .default({ almanac: feedSchema.parse({ events: DEFAULT_KINDS }) }),
  })
  .strict();

export type RawConfig = z.input<typeof configSchema>;

export interface FeedConfig {
  name: string;
  title: string;
  /** Kinds with events of their own. */
  kinds: Kind[];
  /** Timed kinds summed up in a daily all-day event. */
  daily: Kind[];
  mode: "events" | "alerts";
  alarms: Partial<Record<Kind, number>>;
  dayAlarm: string | null;
  alerts: Partial<Record<Kind, number>>;
  past: number;
  days: number;
}

export interface Config {
  place: Place;
  sky: Sky;
  weather: boolean;
  align: { bearing: number; name?: string; horizon: number }[];
  feeds: Record<string, FeedConfig>;
}

export class ConfigError extends Error {}

function expand(names: string[]): Kind[] {
  const out = new Set<Kind>();
  for (const n of names) for (const k of isKind(n) ? [n] : (ALIASES[n] ?? [])) out.add(k);
  return [...out];
}

/** Validates a configuration document and resolves its defaults and aliases. */
export function parseConfig(input: unknown): Config {
  const result = configSchema.safeParse(input);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
    throw new ConfigError(`invalid configuration:\n  ${issues.join("\n  ")}`);
  }
  const c = result.data;
  const place: Place = {
    name: c.place.name,
    lat: c.place.lat,
    lon: c.place.lon,
    zone: c.place.tz,
    elev: c.place.elev,
  };
  const feeds: Record<string, FeedConfig> = {};
  for (const [name, f] of Object.entries(c.feeds)) {
    const alarms: Partial<Record<Kind, number>> = {};
    let dayAlarm: string | null = null;
    for (const [k, v] of Object.entries(f.alarms ?? {})) {
      if (k === "day") {
        if (typeof v !== "string")
          throw new ConfigError(`feeds.${name}.alarms.day: a clock time like "09:00"`);
        dayAlarm = v;
      } else if (typeof v === "number") {
        for (const kind of expand([k])) alarms[kind] = v;
        if (!expand([k]).length)
          throw new ConfigError(`feeds.${name}.alarms.${k}: not an event kind or group`);
      } else throw new ConfigError(`feeds.${name}.alarms.${k}: minutes before the event`);
    }
    const alerts: Partial<Record<Kind, number>> = {};
    for (const [k, v] of Object.entries(f.alerts ?? {})) for (const kind of expand([k])) alerts[kind] = v;
    if (f.mode === "alerts" && !Object.keys(alerts).length)
      throw new ConfigError(`feeds.${name}: an alerts feed needs "alerts": { kind: minutes }`);
    // A feed that picks nothing sums up every timed kind; day kinds are all-day events already
    const own = new Set(expand(f.events ?? []));
    const daily = new Set(
      f.events?.length || f.daily?.length
        ? expand(f.daily ?? [])
        : (Object.keys(KINDS) as Kind[]).filter((k) => KINDS[k] !== "day"),
    );
    for (const k of daily)
      if (KINDS[k] === "day") {
        own.add(k);
        daily.delete(k);
      }
    feeds[name] = {
      name,
      title:
        f.title ?? (name === "almanac" ? "Almanac" : `Almanac · ${name[0]!.toUpperCase()}${name.slice(1)}`),
      kinds: f.mode === "alerts" ? (Object.keys(alerts) as Kind[]) : [...own],
      daily: f.mode === "alerts" ? [] : [...daily],
      mode: f.mode,
      alarms,
      dayAlarm,
      alerts,
      past: f.past ?? c.past,
      days: f.days ?? c.days,
    };
  }
  return { place, sky: c.sky, weather: c.weather, align: c.align, feeds };
}

/** Where the dashboard saves the configuration, if ALMANAC_DATA names a writable directory. */
export function savedConfigFile(env: NodeJS.ProcessEnv = process.env): string | null {
  return env.ALMANAC_DATA ? join(env.ALMANAC_DATA, "config.json") : null;
}

/** The configuration document: the dashboard's saved copy, else ALMANAC_CONFIG or ALMANAC_CONFIG_FILE. */
export function loadRawConfig(env: NodeJS.ProcessEnv = process.env): unknown {
  const saved = savedConfigFile(env);
  const inline = env.ALMANAC_CONFIG;
  const file = saved && existsSync(saved) ? saved : env.ALMANAC_CONFIG_FILE;
  if (!inline && !file)
    throw new ConfigError("set ALMANAC_CONFIG (JSON) or ALMANAC_CONFIG_FILE (a path) with at least a place");
  try {
    return JSON.parse(file === saved || !inline ? readFileSync(file!, "utf8") : inline);
  } catch (e) {
    throw new ConfigError(`the configuration isn't valid JSON: ${(e as Error).message}`);
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return parseConfig(loadRawConfig(env));
}

/** Checks a configuration and saves it where loadRawConfig looks first; the old copy stays until
 * the new one is whole. */
export function saveConfig(raw: unknown, env: NodeJS.ProcessEnv = process.env): Config {
  const file = savedConfigFile(env);
  if (!file) throw new ConfigError("set ALMANAC_DATA to a writable directory to save the configuration");
  const config = parseConfig(raw);
  writeFileSync(`${file}.tmp`, `${JSON.stringify(raw, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
  return config;
}
