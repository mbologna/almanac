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
    assert.ok(kinds.has("sunset"), "sunset stays");
    assert.ok(!kinds.has("civil-dusk"), "a twilight nobody can see under cloud leaves it to the sunset");
    assert.ok(
      sky(clear).some((e) => e.kind === "planets"),
      "a clear night keeps them",
    );
  });

  it("let thin high cloud hide the moonless hours but not Jupiter", () => {
    const kinds = sky(cirrus).map((e) => (e.kind === "planets" ? e.key : e.kind));
    assert.ok(kinds.includes("jupiter") && kinds.includes("venus"));
    assert.ok(!kinds.includes("moonless"));
  });

  it("say what the forecast expects, under the 💡 line", () => {
    const jupiter = sky(clear).find((e) => e.kind === "planets" && e.key === "jupiter")!;
    assert.equal(jupiter.description.split("\n")[1], "📡 Forecast: clear sky (issued 14:00)");
    const later = sky(clearing).find((e) => e.kind === "planets" && e.key === "jupiter")!;
    assert.match(later.description.split("\n")[1]!, /^📡 Clear 23:30–07:29, cloud otherwise$/);
    const unknown = sky(null).find((e) => e.kind === "planets")!;
    assert.equal(unknown.description.split("\n")[1], "📡 Needs a clear sky; no forecast yet");
  });

  it("mark hidden sights ☁️ in timelines, and say how the night looks", () => {
    const dusk = sky(overcast).find((e) => e.kind === "sunset")!.description;
    assert.match(dusk, /\n22:43 🪐 Jupiter, S ☁️\n/);
    const sunset = sky(overcast).find((e) => e.kind === "sunset")!.description;
    assert.match(sunset, /\n📡 Cloudy all night \(forecast 14:00\)\n/);
    assert.match(
      sky(clearing).find((e) => e.kind === "sunset")!.description,
      /\n📡 Clear 23:30–06:02, cloud otherwise\n/,
    );
  });

  it("leave hidden planets out of the daily title", () => {
    const daily = (f: Forecast) =>
      feedEventList(config, config.feeds.daily!, "s", now, f).find((e) => e.kind === "daily")!.title;
    assert.match(daily(clear), /🪐 Jupiter, Venus/);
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
    assert.ok(!events.some((e) => e.description.includes("☁️") || e.description.includes("📡")));
  });
});

describe("times that hold under any sky", () => {
  const all = parseConfig({
    place: { name: "Bergamo", lat: 45.69, lon: 9.67, tz: "Europe/Rome" },
    align: [{ bearing: 237, name: "the street" }, { bearing: 123 }],
    feeds: {
      t: {
        events: ["sunrise", "sunset", "noon", "civil-dawn", "civil-dusk", "astro-dusk", "dark", "align"],
        past: 0,
        days: 30,
      },
    },
  });
  const day = (f: Forecast) =>
    feedEventList(all, all.feeds.t!, "s", now, f).filter((e) => e.date.toString() === "2026-12-08");
  const head = (f: Forecast, kind: string) => {
    const lines = day(f)
      .find((e) => e.kind === kind)!
      .description.split("\n");
    return lines.slice(0, 2).join(" | ");
  };

  it("hand twilight over to sunrise and sunset under cloud, saying when it's light and dark", () => {
    assert.match(
      head(overcast, "sunrise"),
      /^💡 The sun is low in the ESE: .* \| 📡 Overcast: no glare, light from 07:2\d$/,
    );
    assert.match(head(overcast, "sunset"), / \| 📡 Overcast: no glare, dark by 16:58$/);
    assert.match(head(overcast, "noon"), / \| 📡 Forecast: overcast, soft shadows$/);
    const kinds = new Set(day(overcast).map((e) => e.kind));
    for (const k of ["civil-dawn", "civil-dusk", "astro-dusk"]) assert.ok(!kinds.has(k as never), k);
    assert.match(head(overcast, "dark"), / \| 📡 Forecast: cloudy, no stars to see$/);
  });

  it("keep a twilight under cloud when the calendar has no sunset to say it", () => {
    const twilight = parseConfig({
      place: { name: "Bergamo", lat: 45.69, lon: 9.67, tz: "Europe/Rome" },
      feeds: { t: { events: ["civil-dusk", "civil-dawn"], past: 0, days: 2 } },
    });
    const dusk = feedEventList(twilight, twilight.feeds.t!, "s", now, overcast).find(
      (e) => e.kind === "civil-dusk" && e.date.toString() === "2026-12-08",
    )!;
    assert.match(dusk.description.split("\n")[1]!, /^📡 Forecast: overcast, darkens sooner$/);
  });

  it("read as before under a clear sky, and past the forecast", () => {
    assert.match(head(clear, "sunrise"), /^💡 The sun is low in the ESE: it dazzles/);
    assert.doesNotMatch(head(clear, "civil-dusk"), /📡/);
    const later = feedEventList(all, all.feeds.t!, "s", now, overcast).find(
      (e) => e.kind === "sunrise" && e.date.toString() === "2026-12-20",
    )!;
    assert.match(later.description, /^💡 The sun is low in the ESE: it dazzles/);
  });

  it("let a cloud-hidden sun drop its alignments, a sight", () => {
    const aligned = (f: Forecast) =>
      feedEventList(all, all.feeds.t!, "s", now, f).filter(
        (e) => e.kind === "align" && e.start < clear.hours.at(-1)!.at,
      );
    const forecastRange = feedEventList(all, all.feeds.t!, "s", now, null).filter(
      (e) => e.kind === "align" && e.start < clear.hours.at(-1)!.at,
    );
    assert.ok(forecastRange.length > 0, "alignments fall inside the forecast");
    assert.equal(aligned(overcast).length, 0);
    assert.equal(aligned(clear).length, forecastRange.length);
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
    now: () => utc("2026-12-08T23:30:00Z"),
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
