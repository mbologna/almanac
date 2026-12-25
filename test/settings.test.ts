import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { loadConfig, parseConfig, saveConfig } from "../src/config/config.ts";
import { createApp } from "../src/http/app.ts";
import { feedKey } from "../src/http/auth.ts";
import { applySettings, isStandard } from "../src/http/settings.ts";

const raw = {
  place: { name: "Bergamo", lat: 45.69, lon: 9.67, tz: "Europe/Rome" },
  feeds: {
    sun: { title: "Almanac · Sun", events: ["civil-dawn", "civil-dusk"], past: 7 },
    year: { events: ["seasons"] },
    walks: { title: "Walks", events: ["civil-dusk"] },
  },
};
const config = parseConfig(raw);
const place = {
  "place.name": "Bergamo",
  "place.lat": "45.69",
  "place.lon": "9.67",
  "place.tz": "Europe/Rome",
  // The ready-made calendars that are on: the form sends each switch that stays on
  "cal.sun": "1",
  "cal.year": "1",
};

/** The form with some switches off. */
const without = (...keys: string[]) =>
  Object.fromEntries(Object.entries(place).filter(([k]) => !keys.includes(k)));

describe("the settings form", () => {
  it("moves the place and finds its time zone from the coordinates", () => {
    const next = applySettings(raw, config, {
      ...place,
      "place.name": "Reykjavik",
      "place.lat": "64.1466",
      "place.lon": "-21.9426",
      "place.tz": "auto",
      "feed.sun.kind.civil-dawn": "event",
      "feed.sun.kind.civil-dusk": "event",
    });
    assert.deepEqual(next.place, {
      name: "Reykjavik",
      lat: 64.1466,
      lon: -21.9426,
      tz: "Atlantic/Reykjavik",
      elev: 0,
    });
  });

  it("sets each calendar's own and daily kinds, keeping what the form doesn't show", () => {
    const next = applySettings(raw, config, {
      ...place,
      "feed.sun.title": "Sun",
      "feed.sun.kind.sunrise": "event",
      "feed.sun.kind.sunset": "event",
      "feed.sun.kind.phases": "daily",
      "feed.sun.kind.planets": "off",
      "feed.sun.kind.not-a-kind": "event",
    });
    assert.deepEqual(next.feeds!.sun, {
      title: "Sun",
      events: ["sunrise", "sunset"],
      daily: ["phases"],
      past: 7,
    });
    parseConfig(next);
  });

  it("adds 3 m a floor to the ground's height, and drops what almanac no longer reads", () => {
    const old = {
      ...raw,
      detail: "lean",
      align: [{ bearing: 237 }],
      feeds: { ...raw.feeds, sun: { ...raw.feeds.sun, alarms: { "civil-dusk": 30 }, mode: "events" } },
    };
    const next = applySettings(old, config, {
      ...place,
      "place.ground": "40",
      "place.floor": "4",
      "feed.sun.kind.sunrise": "event",
    });
    assert.equal(next.place!.elev, 52);
    assert.equal(next.detail, undefined);
    assert.equal(next.align, undefined);
    assert.deepEqual(next.feeds!.sun, { events: ["sunrise"], daily: [], past: 7 });
    assert.equal(
      parseConfig({ ...raw, detail: "full" }).place.name,
      "Bergamo",
      "older configurations still parse",
    );
  });

  it("leaves a calendar with nothing ticked to sum up everything", () => {
    const next = applySettings(raw, config, place);
    assert.equal(next.feeds!.sun!.events, undefined);
    assert.equal(next.feeds!.sun!.daily, undefined);
    assert.ok(parseConfig(next).feeds.sun!.daily.includes("planets"));
  });

  it("switches ready-made calendars on and off, keeping your own", () => {
    const yearOff = without("cal.year");
    const next = applySettings(raw, config, { ...yearOff, "cal.weather": "1", "feed.walks.title": "Walks" });
    assert.deepEqual(Object.keys(next.feeds!), ["sun", "weather", "walks"]);
    assert.deepEqual(next.feeds!.weather, { title: "Almanac · Weather", events: ["weather"], daily: [] });
    assert.deepEqual(next.feeds!.walks, { title: "Walks" });
    assert.deepEqual(applySettings(raw, config, { ...place, "cal.day": "1" }).feeds!.day, {
      title: "Almanac · Day in brief",
    });
  });

  it("puts a customised calendar back to its standard set", () => {
    const next = applySettings(raw, config, {
      ...place,
      "feed.sun.title": "Sun",
      "feed.sun.kind.planets": "event",
      "feed.sun.reset": "1",
    });
    assert.deepEqual(next.feeds!.sun, {
      title: "Sun",
      past: 7,
      events: ["sunrise", "sunset", "civil-dawn", "civil-dusk"],
      daily: [],
    });
    assert.ok(isStandard("sun", parseConfig(next).feeds.sun!));
    assert.ok(!isStandard("sun", config.feeds.sun!));
    assert.ok(!isStandard("walks", config.feeds.walks!));
  });

  it("adds and removes your own calendars, but keeps one", () => {
    const next = applySettings(raw, config, {
      ...place,
      "feed.walks.remove": "1",
      "new.name": "Planets",
      "new.preset": "sky",
    });
    assert.deepEqual(Object.keys(next.feeds!), ["sun", "year", "planets"]);
    assert.deepEqual(next.feeds!.planets, {
      events: ["solar-eclipse", "showers", "planets", "moonless"],
      daily: [],
    });
    const none = without("cal.sun", "cal.year");
    assert.throws(
      () => applySettings(raw, config, { ...none, "feed.walks.remove": "1" }),
      /at least one calendar/,
    );
    assert.throws(() => applySettings(raw, config, { ...place, "new.name": "walks" }), /already/);
    assert.throws(() => applySettings(raw, config, { ...place, "new.name": "moon" }), /ready-made/);
  });
});

describe("saving the settings", () => {
  const dir = mkdtempSync(join(tmpdir(), "almanac-"));
  after(() => rmSync(dir, { recursive: true }));
  const token = "a-test-token-that-is-long-enough";
  const env = { ALMANAC_DATA: dir, ALMANAC_CONFIG: JSON.stringify(raw) };
  const app = createApp(config, token, { raw, save: (next) => saveConfig(next, env), log: () => {} });
  const form = (fields: Record<string, string>, headers: Record<string, string> = {}) => ({
    method: "POST",
    body: new URLSearchParams(fields),
    headers: { "content-type": "application/x-www-form-urlencoded", ...headers },
  });
  const login = async () =>
    (await app.request("/login", form({ token }))).headers.get("set-cookie")!.split(";")[0]!;

  it("needs the owner, and a form from this site", async () => {
    assert.equal((await app.request("/settings", form(place))).status, 302);
    const cookie = await login();
    const response = await app.request("/settings", form(place, { cookie, "sec-fetch-site": "cross-site" }));
    assert.equal(response.status, 403);
  });

  it("stores the configuration, serves it at once and reads it first at the next start", async () => {
    const cookie = await login();
    const response = await app.request(
      "/settings",
      form({ ...place, "place.name": "Città Alta", "feed.sun.kind.phases": "daily" }, { cookie }),
    );
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/?saved");
    const page = await (await app.request("/?saved", { headers: { cookie } })).text();
    assert.match(page, /Città Alta/);
    assert.match(page, /Saved\./);
    const feed = await (await app.request(`/feeds/${feedKey(token, "sun")}/sun.ics`)).text();
    assert.match(feed, /DTSTART;VALUE=DATE:/, "the sun calendar now has daily events, at the same URL");
    assert.equal(loadConfig(env).place.name, "Città Alta");
    assert.equal(JSON.parse(readFileSync(join(dir, "config.json"), "utf8")).feeds.sun.daily[0], "phases");
  });

  it("shows what's wrong and keeps the old settings", async () => {
    const cookie = await login();
    const response = await app.request(
      "/settings",
      form({ ...place, "place.lat": "91", "place.tz": "auto" }, { cookie }),
    );
    assert.equal(response.status, 400);
    assert.match(await response.text(), /latitude and a longitude/);
    assert.equal(loadConfig(env).place.name, "Città Alta");
  });

  it("is read-only without somewhere to save", async () => {
    const readOnly = createApp(config, token, { raw, log: () => {} });
    const cookie = (await readOnly.request("/login", form({ token }))).headers
      .get("set-cookie")!
      .split(";")[0]!;
    const page = await (await readOnly.request("/", { headers: { cookie } })).text();
    assert.match(page, /<fieldset disabled>/);
    assert.match(page, /ALMANAC_DATA/);
    assert.equal((await readOnly.request("/settings", form(place, { cookie }))).status, 409);
  });
});
