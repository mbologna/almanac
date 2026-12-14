import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseConfig } from "../src/config/config.ts";
import { createApp } from "../src/http/app.ts";
import { feedEventList } from "../src/model/feed.ts";
import { clearFor, type CloudHour } from "../src/sky/visibility.ts";
import { parseForecast, sightWeather, weatherSource, type Forecast } from "../src/weather/forecast.ts";

const utc = (s: string) => Date.parse(s) / 1000;
const hour = (at: number, h: Partial<CloudHour> = {}): CloudHour => ({
  at,
  total: 0,
  low: 0,
  mid: 0,
  high: 0,
  visibility: 30_000,
  ...h,
});

/** Hourly forecast from Dec 8 00:00 UTC for three days, each hour's clouds from `sky(at)`. */
function forecast(sky: (at: number) => Partial<CloudHour>): Forecast {
  const start = utc("2026-12-08T00:00:00Z");
  return {
    issued: utc("2026-12-08T13:00:00Z"),
    hours: Array.from({ length: 72 }, (_, i) => hour(start + i * 3600, sky(start + i * 3600))),
  };
}
const overcast = forecast(() => ({ total: 100, low: 95, mid: 80 }));
const cirrus = forecast(() => ({ total: 90, high: 90 }));
const clear = forecast(() => ({}));
// Cloudy until 23:00 UTC on Dec 8 (midnight in Bergamo), clear after
const clearing = forecast((at) => (at < utc("2026-12-08T23:00:00Z") ? { total: 100, low: 100 } : {}));

const config = parseConfig({
  place: { name: "Bergamo", lat: 45.69, lon: 9.67, tz: "Europe/Rome" },
  feeds: {
    sky: {
      events: ["planets", "showers", "golden-evening", "moonless", "sunset", "civil-dusk"],
      past: 0,
      days: 1,
    },
    daily: { daily: ["planets", "sunset"], past: 0, days: 1 },
  },
});
const now = utc("2026-12-08T08:00:00Z");
const sky = (f: Forecast | null | undefined) => feedEventList(config, config.feeds.sky!, "s", now, f);

describe("what clouds hide", () => {
  it("lets bright sights through thin high cloud, not faint ones", () => {
    const h = hour(0, { total: 90, high: 90 });
    assert.equal(clearFor(h, "bright"), true);
    assert.equal(clearFor(h, "faint"), false);
    assert.equal(clearFor(hour(0, { visibility: 800 }), "bright"), false, "fog hides everything");
  });

  it("tells clear, hidden, clear spells and unknown apart", () => {
    const from = utc("2026-12-08T18:00:00Z");
    const to = utc("2026-12-09T02:00:00Z");
    assert.equal(sightWeather(clear, "faint", from, to).state, "clear");
    assert.equal(sightWeather(overcast, "faint", from, to).state, "hidden");
    assert.equal(sightWeather(null, "faint", from, to).state, "unknown");
    assert.equal(
      sightWeather(clear, "faint", utc("2026-12-12T18:00:00Z"), utc("2026-12-12T19:00:00Z")).state,
      "unknown",
    );
    const w = sightWeather(clearing, "faint", from, to);
    assert.equal(w.state, "gaps");
    assert.deepEqual(w.state === "gaps" && w.spells, [[utc("2026-12-08T22:30:00Z"), to]]);
  });

  it("reads Open-Meteo's answer", () => {
    const f = parseForecast(
      {
        hourly: {
          time: [100],
          cloud_cover: [40],
          cloud_cover_low: [10],
          cloud_cover_mid: [20],
          cloud_cover_high: [30],
          visibility: [24_000],
        },
      },
      50,
    );
    assert.deepEqual(f, {
      issued: 50,
      hours: [{ at: 100, total: 40, low: 10, mid: 20, high: 30, visibility: 24_000 }],
    });
  });
});

describe("feeds under clouds", () => {
  it("leave out the sights an overcast night hides, and keep the times", () => {
    const kinds = new Set(sky(overcast).map((e) => e.kind));
    for (const k of ["planets", "showers", "golden-evening", "moonless"])
      assert.ok(!kinds.has(k as never), k);
    assert.ok(kinds.has("sunset") && kinds.has("civil-dusk"), "sunset and twilight stay");
    assert.ok(
      sky(clear).some((e) => e.kind === "planets"),
      "a clear night keeps them",
    );
  });

  it("let thin high cloud hide Saturn but not Jupiter", () => {
    const planets = sky(cirrus)
      .filter((e) => e.kind === "planets")
      .map((e) => e.key);
    assert.ok(planets.includes("jupiter") && planets.includes("venus"));
    assert.ok(!planets.includes("saturn"));
  });

  it("say what the forecast expects, under the 💡 line", () => {
    const saturn = sky(clear).find((e) => e.kind === "planets" && e.key === "saturn")!;
    assert.equal(saturn.description.split("\n")[1], "☁️ Forecast: clear sky (issued 14:00)");
    const later = sky(clearing).find((e) => e.kind === "planets" && e.key === "saturn")!;
    assert.match(later.description.split("\n")[1]!, /^☁️ Clear 23:30–00:49, cloud otherwise$/);
    const unknown = sky(null).find((e) => e.kind === "planets")!;
    assert.equal(unknown.description.split("\n")[1], "☁️ Needs a clear sky; no forecast yet");
  });

  it("mark hidden sights ☁️ in timelines, and say how the night looks", () => {
    const dusk = sky(overcast).find((e) => e.kind === "civil-dusk")!.description;
    assert.match(dusk, /\n17:\d\d–00:\d\d 🪐 Saturn, S ☁️\n/);
    const sunset = sky(overcast).find((e) => e.kind === "sunset")!.description;
    assert.match(sunset, /\n☁️ Cloudy all night \(forecast 14:00\)\n/);
    assert.match(
      sky(clearing).find((e) => e.kind === "sunset")!.description,
      /\n☁️ Clear 23:30–06:02, cloud otherwise\n/,
    );
  });

  it("leave hidden planets out of the daily title", () => {
    const daily = (f: Forecast) =>
      feedEventList(config, config.feeds.daily!, "s", now, f).find((e) => e.kind === "daily")!.title;
    assert.match(daily(clear), /🪐 Saturn, Jupiter, Mars, Venus/);
    assert.doesNotMatch(daily(overcast), /🪐/);
  });

  it("change nothing with weather off", () => {
    const off = parseConfig({
      place: { name: "Bergamo", lat: 45.69, lon: 9.67, tz: "Europe/Rome" },
      weather: false,
    });
    assert.equal(off.weather, false);
    assert.equal(
      parseConfig({ place: { name: "Bergamo", lat: 45.69, lon: 9.67, tz: "Europe/Rome" } }).weather,
      true,
      "on by default",
    );
    const events = feedEventList({ ...config, weather: false }, config.feeds.sky!, "s", now, overcast);
    assert.ok(events.some((e) => e.kind === "planets"));
    assert.ok(!events.some((e) => e.description.includes("☁️")));
  });
});

describe("the forecast source", () => {
  const place = config.place;
  const answer = { hourly: { time: [utc("2026-12-08T13:00:00Z")], cloud_cover: [50] } };
  const ok = async () => new Response(JSON.stringify(answer));

  it("fetches at most once an hour, and serves the last one meanwhile", async () => {
    let t = utc("2026-12-08T13:00:00Z");
    let calls = 0;
    const source = weatherSource({ now: () => t, get: async () => (calls++, ok()), log: () => {} });
    assert.equal((await source.forecast(place))!.hours[0]!.total, 50);
    t += 1800;
    await source.forecast(place);
    assert.equal(calls, 1);
    t += 3600;
    assert.ok(await source.forecast(place), "the stale one serves while the next arrives");
    assert.equal(calls, 2);
  });

  it("gives no forecast when Open-Meteo fails, and says so once", async () => {
    const logs: string[] = [];
    const source = weatherSource({
      now: () => utc("2026-12-08T13:00:00Z"),
      get: async () => new Response("down", { status: 503 }),
      log: (l) => logs.push(l),
    });
    assert.equal(await source.forecast(place), null);
    await source.forecast(place);
    assert.equal(logs.length, 1);
    assert.match(logs[0]!, /503/);
  });
});

describe("the API under clouds", () => {
  const token = "a-test-token-that-is-long-enough";
  const app = createApp(config, token, {
    now: () => utc("2026-12-08T21:00:00Z"),
    log: () => {},
    weather: { forecast: async () => overcast },
  });
  const get = async (path: string) =>
    (await app.request(path, { headers: { authorization: `Bearer ${token}` } })).json() as Promise<
      Record<string, unknown>
    >;

  it("leaves out hidden sights unless asked for clear skies", async () => {
    const kinds = async (q: string) =>
      (
        (await get(`/v1/events?from=2026-12-08&to=2026-12-08&events=planets${q}`)) as unknown as {
          kind: string;
        }[]
      ).length;
    assert.equal(await kinds(""), 0);
    assert.ok((await kinds("&weather=false")) > 0);
  });

  it("gives the clouds now and hides the planets they cover", async () => {
    const now = await get("/v1/now");
    assert.deepEqual(now.clouds, { total: 100, low: 95, mid: 80, high: 0, visibility: 30_000 });
    assert.deepEqual(now.visible, []);
    assert.ok(((await get("/v1/now?weather=false")).visible as string[]).length > 0);
  });
});
