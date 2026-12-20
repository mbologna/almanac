import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseConfig } from "../src/config/config.ts";
import { createApp } from "../src/http/app.ts";
import { feedEventList } from "../src/model/feed.ts";
import type { CloudHour } from "../src/sky/visibility.ts";
import { dayWeather } from "../src/weather/day.ts";
import { parseForecast, type Forecast } from "../src/weather/forecast.ts";

const utc = (s: string) => Date.parse(s) / 1000;
const bergamo = { name: "Bergamo", lat: 45.69, lon: 9.67, tz: "Europe/Rome" };
const config = parseConfig({ place: bergamo, feeds: { w: { events: ["weather"], past: 0, days: 10 } } });
const now = utc("2026-12-09T07:00:00Z");

/** Seven days from Dec 9 00:00 in Bergamo (23:00 UTC the day before), hour by hour from `sky`. */
function forecast(sky: (localHour: number, day: number) => Partial<CloudHour>): Forecast {
  const start = utc("2026-12-08T23:00:00Z");
  return {
    issued: utc("2026-12-09T06:00:00Z"),
    hours: Array.from({ length: 7 * 24 }, (_, i) => ({
      at: start + i * 3600,
      total: 20,
      low: 0,
      mid: 0,
      high: 20,
      visibility: 30_000,
      temperature: 4 + 8 * Math.max(0, Math.sin((Math.PI * Math.max(0, (i % 24) - 6)) / 16)),
      rainChance: 0,
      rain: 0,
      code: 1,
      gusts: 15,
      ...sky(i % 24, Math.floor(i / 24)),
    })),
  };
}
// Dec 9: rain from 14:00. Dec 10: frost, then dry. Dec 11: thunderstorms from 16:00. The rest: dry.
const week = forecast((h, d) =>
  d === 0 && h >= 14
    ? { code: 63, rainChance: 80, rain: 1.5, total: 100, low: 100 }
    : d === 1
      ? { temperature: h < 9 ? -2 : 6 }
      : d === 2 && h >= 16
        ? { code: 95, rainChance: 70, rain: 3, gusts: 70 }
        : {},
);
const events = (f: Forecast | null | undefined) => feedEventList(config, config.feeds.w!, "s", now, f);
const on = (date: string, f: Forecast = week) => events(f).find((e) => e.date.toString() === date)!;

describe("weather events", () => {
  it("sum a day up: the temperatures, the weather that marks it and when rain starts", () => {
    const w = dayWeather(week, config.place, Temporal.PlainDate.from("2026-12-09"))!;
    assert.deepEqual([w.max, w.min, w.kind.words, w.rainChance], [12, 4, "rain", 80]);
    assert.equal(w.rainFrom, utc("2026-12-09T13:00:00Z"));
    assert.equal(on("2026-12-09").title, "🌧️ 12° / 4°, rain 80% from 14:00");
    assert.equal(on("2026-12-09").description.split("\n")[0], "💡 Take an umbrella: rain likely from 14:00.");
  });

  it("say what the day means: frost, storms, or a dry day's warmest hour", () => {
    assert.equal(on("2026-12-10").title, "🌤️ 6° / -2°");
    assert.match(on("2026-12-10").description, /^💡 Frost: ice on windscreens/);
    assert.equal(on("2026-12-11").title, "⛈️ 12° / 4°, storms 70% from 16:00");
    assert.match(on("2026-12-11").description, /^💡 Thunderstorms likely from 16:00: keep off ridges/);
    assert.match(on("2026-12-12").description, /^💡 Dry: 12° at its warmest, around 14:00\./);
  });

  it("break the day into morning, afternoon and evening", () => {
    const lines = on("2026-12-09").description.split("\n");
    assert.ok(lines.includes("🌤️ Morning 4°–11°, mostly clear"), lines.join("\n"));
    assert.ok(lines.some((l) => /^🌧️ Afternoon \d+°–12°, rain 80%$/.test(l)));
    assert.ok(lines.includes("Rain 15 mm · gusts 15 km/h"));
  });

  it("cover only the days the forecast does, and nothing without a forecast", () => {
    assert.equal(events(week).length, 7);
    assert.equal(events(null).length, 0);
    assert.equal(events(undefined).length, 0);
  });

  it("read Open-Meteo's weather fields", () => {
    const f = parseForecast(
      {
        hourly: {
          time: [1],
          cloud_cover: [50],
          temperature_2m: [7.4],
          precipitation_probability: [40],
          precipitation: [0.3],
          weather_code: [61],
          wind_gusts_10m: [22],
        },
      },
      0,
    );
    assert.deepEqual(
      [
        f.hours[0]!.temperature,
        f.hours[0]!.rainChance,
        f.hours[0]!.rain,
        f.hours[0]!.code,
        f.hours[0]!.gusts,
      ],
      [7.4, 40, 0.3, 61, 22],
    );
  });

  it("give /v1/brief the day's weather", async () => {
    const token = "a-test-token-that-is-long-enough";
    const app = createApp(config, token, {
      now: () => now,
      log: () => {},
      weather: { forecast: async () => week },
    });
    const brief = (await (
      await app.request("/v1/brief?date=2026-12-09", { headers: { authorization: `Bearer ${token}` } })
    ).json()) as { weather: { summary: string; advice: string; rainFrom: string } };
    assert.equal(brief.weather.summary, "🌧️ 12° / 4°, rain 80% from 14:00");
    assert.equal(brief.weather.advice, "Take an umbrella: rain likely from 14:00.");
    assert.equal(brief.weather.rainFrom, "2026-12-09T13:00:00.000Z");
  });
});
