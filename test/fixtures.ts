// Loads the recorded reference values in test/fixtures (see tools/export-reference.py and
// tools/fetch-usno.ts for where each comes from).
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import type { Place } from "../src/sky/place.ts";

const dir = new URL("./fixtures/", import.meta.url);

function json<T>(name: string): T {
  const raw = readFileSync(new URL(name, dir));
  return JSON.parse((name.endsWith(".gz") ? gunzipSync(raw) : raw).toString()) as T;
}

/** The old feed's timed event kinds, in the order old-events.json.gz numbers them. */
export const OLD_KINDS = [
  "morning-astronomical-twilight",
  "morning-nautical-twilight",
  "morning-civil-twilight",
  "daylight",
  "evening-civil-twilight",
  "evening-nautical-twilight",
  "evening-astronomical-twilight",
  "night",
] as const;

export interface OldPlace {
  name: string;
  lat: number;
  lon: number;
  zone: string;
  /** [kind index, start, end, solar-day date YYYYMMDD] */
  events: [number, number, number, string][];
}

export const oldEvents = (): OldPlace[] => json<{ places: OldPlace[] }>("old-events.json.gz").places;
export const oldFacts = (): [string, string, string][] =>
  json<{ facts: [string, string, string][] }>("old-facts.json").facts;

export interface UsnoRecord {
  name: string;
  lat: number;
  lon: number;
  zone: string;
  date: string;
  /** Hours east of UTC the times are in (the offset at local noon). */
  offset: number;
  sun: Partial<Record<"civilBegin" | "rise" | "transit" | "set" | "civilEnd", string>>;
  moon: Partial<Record<"rise" | "transit" | "set", string>>;
}

export const usno = (): UsnoRecord[] => json<{ records: UsnoRecord[] }>("usno.json").records;

export const accuracy = () =>
  json<{
    seasons: { events: [number, string, number][] };
    moonRiseSet: { cases: [number, number, string, string, [string, string][]][] };
  }>("accuracy.json");

export const phases = () =>
  json<{ google: { events: number[] }; usno2026: { events: number[] } }>("phases.json");

export const progressDays = () => json<{ days: Record<string, [string, string]> }>("progress.json.gz").days;

export const widths = () => json<{ digit: number; widths: Record<string, number> }>("widths.json");

export function place(p: { name: string; lat: number; lon: number; zone: string }, elev = 0): Place {
  return { name: p.name, lat: p.lat, lon: p.lon, zone: p.zone, elev };
}

/** A local HH:MM on a date, in a fixed UTC offset in hours, as Unix seconds. */
export function localTime(date: string, hhmm: string, offsetHours: number): number {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return (
    Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), h, m) / 1000 - offsetHours * 3600
  );
}

export function plainDate(yyyymmdd: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(
    yyyymmdd.includes("-")
      ? yyyymmdd
      : `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6)}`,
  );
}
