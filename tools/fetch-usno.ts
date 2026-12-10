// Records the US Naval Observatory's sun and moon times for the reference places into
// test/fixtures/usno.json. Run once, or when the place list changes:
//
//   node tools/fetch-usno.ts
//
// The places are sunrise-sunset-calendar's 46 golden places (test/fixtures/old-events.json.gz) at
// the 2026 equinoxes and solstices, its timeanddate reference dates (which held wrong times for
// four places; USNO replaces them), and Bergamo on the dates of the bug that started almanac.
// Times are local, to the minute, in the UTC offset in force at local noon.
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const API = "https://aa.usno.navy.mil/api/rstt/oneday";
const fixtures = new URL("../test/fixtures/", import.meta.url);

interface Place {
  name: string;
  lat: number;
  lon: number;
  zone: string;
}

const old = JSON.parse(gunzipSync(readFileSync(new URL("old-events.json.gz", fixtures))).toString()) as {
  places: Place[];
};
const seasons = ["2026-03-20", "2026-06-21", "2026-09-23", "2026-12-21"];
const cases: [Place, string][] = old.places.flatMap((p) => seasons.map((d): [Place, string] => [p, d]));
const extra: [Place, string[]][] = [
  [{ name: "bergamo", lat: 45.69, lon: 9.67, zone: "Europe/Rome" }, ["2026-02-01"]],
  [{ name: "tromso-ref", lat: 69.6492, lon: 18.9553, zone: "Europe/Oslo" }, ["2026-03-20"]],
  [{ name: "quito-ref", lat: -0.1807, lon: -78.4678, zone: "America/Guayaquil" }, ["2026-06-21"]],
  [{ name: "sydney-ref", lat: -33.8688, lon: 151.2093, zone: "Australia/Sydney" }, ["2026-03-20"]],
  [{ name: "reykjavik-ref", lat: 64.1466, lon: -21.9426, zone: "Atlantic/Reykjavik" }, ["2026-03-20"]],
  [{ name: "bergamo", lat: 45.69, lon: 9.67, zone: "Europe/Rome" }, ["2026-12-08", "2026-12-09"]],
];
for (const [place, dates] of extra) for (const d of dates) cases.push([place, d]);

const KEYS: Record<string, string> = {
  "Begin Civil Twilight": "civilBegin",
  Rise: "rise",
  "Upper Transit": "transit",
  Set: "set",
  "End Civil Twilight": "civilEnd",
};

const records = [];
for (const [place, date] of cases) {
  const noon = Temporal.PlainDate.from(date).toZonedDateTime({
    timeZone: place.zone,
    plainTime: Temporal.PlainTime.from("12:00"),
  });
  const offset = noon.offsetNanoseconds / 3.6e12;
  const url = `${API}?date=${date}&coords=${place.lat},${place.lon}&tz=${offset}&dst=false`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const data = ((await response.json()) as { properties: { data: Record<string, unknown> } }).properties.data;
  const pick = (list: unknown) =>
    Object.fromEntries(
      ((list as { phen: string; time: string }[] | undefined) ?? [])
        .filter((e) => KEYS[e.phen])
        .map((e) => [KEYS[e.phen], e.time]),
    );
  const { name, lat, lon, zone } = place;
  records.push({ name, lat, lon, zone, date, offset, sun: pick(data.sundata), moon: pick(data.moondata) });
  await new Promise((resolve) => setTimeout(resolve, 250));
}

writeFileSync(
  new URL("usno.json", fixtures),
  JSON.stringify({ source: API, fetched: Temporal.Now.plainDateISO().toString(), records }, null, 1) + "\n",
);
console.log(`${records.length} place-dates recorded`);
