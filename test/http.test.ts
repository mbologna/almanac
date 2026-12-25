import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
import { describe, it } from "node:test";
import { parseConfig } from "../src/config/config.ts";
import { createApp } from "../src/http/app.ts";
import { feedKey } from "../src/http/auth.ts";

const token = "a-test-token-that-is-long-enough";
const config = parseConfig({
  place: { name: "Bergamo", lat: 45.69, lon: 9.67, tz: "Europe/Rome" },
  feeds: {
    sun: { events: ["civil-dawn", "civil-dusk"], past: 1, days: 3 },
    year: { events: ["phases", "progress"], past: 1, days: 3 },
  },
});
const logs: string[] = [];
const app = createApp(config, token, {
  now: () => Date.parse("2026-12-09T08:00:00Z") / 1000,
  log: (l) => logs.push(l),
  revision: "test",
});
const bearer = { authorization: `Bearer ${token}` };

async function session(): Promise<string> {
  const response = await app.request("/login", {
    method: "POST",
    body: new URLSearchParams({ token }),
    headers: { "content-type": "application/x-www-form-urlencoded" },
  });
  assert.equal(response.status, 302);
  return response.headers.get("set-cookie")!.split(";")[0]!;
}

describe("open to anyone", () => {
  it("answers /health", async () => {
    const response = await app.request("/health");
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "ok", revision: "test" });
  });
});

describe("feeds", () => {
  it("serves a feed at its key, as iCalendar", async () => {
    const response = await app.request(`/feeds/${feedKey(token, "sun")}/sun.ics`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "text/calendar; charset=utf-8");
    const body = await response.text();
    assert.match(body, /^BEGIN:VCALENDAR\r\n/);
    assert.match(body, /SUMMARY:🏙️ Civil twilight\r\n/);
    assert.ok(response.headers.get("etag"));
  });

  it("refuses a wrong key, and another feed's key", async () => {
    assert.equal((await app.request("/feeds/wrong/sun.ics")).status, 404);
    assert.equal((await app.request(`/feeds/${feedKey(token, "year")}/sun.ics`)).status, 404);
    assert.equal((await app.request(`/feeds/${feedKey(token, "sun")}/nope.ics`)).status, 404);
  });

  it("gzips for clients that accept it", async () => {
    const response = await app.request(`/feeds/${feedKey(token, "sun")}/sun.ics`, {
      headers: { "accept-encoding": "gzip" },
    });
    assert.equal(response.headers.get("content-encoding"), "gzip");
    assert.match(gunzipSync(Buffer.from(await response.arrayBuffer())).toString(), /BEGIN:VCALENDAR/);
  });

  it("keeps feed keys out of the logs, and says who fetched", async () => {
    await app.request(`/feeds/${feedKey(token, "sun")}/sun.ics`, {
      headers: { "user-agent": "Google-Calendar-Importer" },
    });
    assert.ok(logs.some((l) => l.includes("/feeds/…/sun.ics")));
    assert.ok(logs.some((l) => l === "feed sun fetched by Google-Calendar-Importer"));
    assert.ok(!logs.some((l) => l.includes(feedKey(token, "sun"))));
  });
});

describe("the API", () => {
  it("needs the owner", async () => {
    assert.equal((await app.request("/v1/now")).status, 401);
    assert.equal((await app.request("/v1/now", { headers: { authorization: "Bearer nope" } })).status, 401);
    assert.equal((await app.request("/v1/now", { headers: bearer })).status, 200);
  });

  it("sums a date up for a morning briefing", async () => {
    const brief = (await (await app.request("/v1/brief?date=2026-12-12", { headers: bearer })).json()) as {
      light: { firstLight: string; sunrise: string; lastLight: string; dark: { from: string } };
      daylight: {
        seconds: number;
        vsYesterday: number;
        shortest: string;
        turn: { kind: string; date: string; days: number };
      };
      moon: { phase: string; lit: number; nextPhase: { name: string } };
      tonight: { clouds: string | null; planets: string[] };
    };
    assert.equal(brief.light.firstLight, "2026-12-12T06:18:00.000Z");
    assert.equal(brief.light.sunrise, "2026-12-12T06:53:00.000Z");
    assert.equal(brief.light.lastLight, "2026-12-12T16:11:00.000Z");
    assert.ok(brief.daylight.vsYesterday < 0 && brief.daylight.vsYesterday > -60);
    assert.equal(brief.daylight.shortest, "2026-12-21");
    assert.deepEqual(brief.daylight.turn, { kind: "shortest", date: "2026-12-21", days: 9 });
    assert.equal(brief.moon.phase, "Waxing Crescent");
    assert.equal(brief.moon.nextPhase.name, "First Quarter");
    assert.deepEqual(brief.tonight, { clouds: null, planets: ["Jupiter", "Venus"], showers: [] });
  });

  it("describes a day: bar, timeline and events", async () => {
    const day = (await (await app.request("/v1/day?date=2026-12-08", { headers: bearer })).json()) as {
      bar: string;
      timeline: { text: string }[];
      events: { kind: string; title: string }[];
    };
    assert.equal(day.bar, "🟦🟦🟦🟦🟨🟨🟨🟨🟦🟦🟦🟦");
    assert.ok(day.timeline.some((m) => m.text === "🌑 New Moon, not visible"));
    assert.ok(day.events.some((e) => e.kind === "civil-dusk" && e.title === "🏙️ Civil twilight"));
  });

  it("lists events of chosen kinds over a range, and rejects nonsense", async () => {
    const events = (await (
      await app.request("/v1/events?from=2026-12-01&to=2026-12-31&events=phases", { headers: bearer })
    ).json()) as {
      title: string;
    }[];
    assert.deepEqual(
      events.map((e) => e.title),
      // Dec 24 is 2026's closest full moon (356,700 km), and Dec 31 has a second last quarter
      ["🌗 Last Quarter", "🌑 New Moon", "🌓 First Quarter", "🌕 Full Moon · supermoon", "🌗 Last Quarter"],
    );
    assert.equal((await app.request("/v1/events?events=nothing", { headers: bearer })).status, 400);
    assert.equal((await app.request("/v1/events?from=2026-13-01", { headers: bearer })).status, 400);
  });

  it("explores another place without touching the configuration", async () => {
    const day = (await (
      await app.request("/v1/day?date=2026-06-21&lat=69.65&lon=18.96&tz=Europe/Oslo", { headers: bearer })
    ).json()) as {
      sun: { polar: string };
    };
    assert.equal(day.sun.polar, "day");
  });

  it("lists the feeds with their links", async () => {
    const feeds = (await (
      await app.request("https://almanac.example/v1/feeds", { headers: bearer })
    ).json()) as {
      name: string;
      url: string;
      webcal: string;
    }[];
    assert.equal(feeds[0]!.url, `https://almanac.example/feeds/${feedKey(token, "sun")}/sun.ics`);
    assert.match(feeds[0]!.webcal, /^webcal:\/\/almanac\.example\/feeds\//);
  });

  it("publishes its OpenAPI 3.1 document", async () => {
    const doc = (await (await app.request("/v1/openapi.json", { headers: bearer })).json()) as {
      openapi: string;
      servers: { url: string }[];
      paths: Record<string, unknown>;
    };
    assert.equal(doc.openapi, "3.1.0");
    assert.deepEqual(doc.servers, [{ url: "/v1" }]);
    assert.deepEqual(Object.keys(doc.paths).sort(), [
      "/brief",
      "/day",
      "/events",
      "/feeds",
      "/month",
      "/now",
    ]);
  });
});

describe("the dashboard", () => {
  it("asks for the token, then keeps a session", async () => {
    assert.equal((await app.request("/")).status, 302);
    const wrong = await app.request("/login", {
      method: "POST",
      body: new URLSearchParams({ token: "nope" }),
      headers: { "content-type": "application/x-www-form-urlencoded" },
    });
    assert.equal(wrong.status, 401);
    const cookie = await session();
    const page = await app.request("/", { headers: { cookie } });
    assert.equal(page.status, 200);
    const body = await page.text();
    assert.match(body, /Almanac · Sun/);
    assert.doesNotMatch(body, /<svg/, "no QR codes");
    assert.match(body, /data-copy="http:\/\/localhost\/feeds\/[\w-]{22}\/sun\.ics"/, "the subscription URL");
    assert.match(body, /href="webcal:\/\/localhost\/feeds\/[\w-]{22}\/sun\.ics"/, "Add to Apple");
    assert.match(body, /href="https:\/\/calendar\.google\.com\/calendar\/r\?cid=webcal/, "Add to Google");
    assert.match(
      body,
      /name="cal\.weather"[^>]*aria-label="Weather"/,
      "a switch for each ready-made calendar",
    );
    assert.match(
      body,
      /<mark>Civil twilight, morning: first light<\/mark>/,
      "the preview names each event's type",
    );
    assert.match(
      page.headers.get("content-security-policy")!,
      /connect-src 'self' https:\/\/nominatim\.openstreetmap\.org\/ https:\/\/api\.open-meteo\.com\//,
    );
  });

  it("shows a day and a month", async () => {
    const cookie = await session();
    const day = await (await app.request("/day?date=2026-12-08", { headers: { cookie } })).text();
    assert.match(day, /class="day"/);
    assert.match(day, /New Moon, not visible/);
    const month = await (await app.request("/month?month=2026-12", { headers: { cookie } })).text();
    assert.match(month, /December 2026/);
    assert.match(month, /🌑 New Moon/);
  });

  it("lists every symbol and its meaning, to the owner only", async () => {
    assert.equal((await app.request("/symbols")).status, 302);
    const cookie = await session();
    const page = await (await app.request("/symbols", { headers: { cookie } })).text();
    assert.match(page, /<td class="symbol">🏙️<\/td>\s*<td>Civil twilight: first and last light<\/td>/);
    assert.match(page, /<td class="symbol">🌗<\/td>\s*<td>Last quarter<\/td>/);
  });

  it("serves Scalar's API reference from here, not a CDN, to the owner only", async () => {
    assert.equal((await app.request("/docs")).status, 302);
    const cookie = await session();
    const docs = await app.request("/docs", { headers: { cookie } });
    const body = await docs.text();
    assert.match(body, /\/assets\/scalar\.js/);
    assert.doesNotMatch(body, /cdn\.jsdelivr\.net/);
    assert.equal((await app.request("/assets/scalar.js")).status, 401);
    const script = await app.request("/assets/scalar.js", { headers: { cookie } });
    assert.equal(script.status, 200);
    assert.equal(script.headers.get("content-type"), "text/javascript; charset=utf-8");
    assert.match(docs.headers.get("content-security-policy")!, /script-src 'self' 'unsafe-inline'/);
    assert.equal((await app.request("/assets/pico.min.css")).status, 200);
  });

  it("sends a strict CSP and no referrer", async () => {
    const response = await app.request("/login");
    assert.match(response.headers.get("content-security-policy")!, /script-src 'self'(;|$)/);
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  });
});
