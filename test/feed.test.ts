import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseConfig } from "../src/config/config.ts";
import { buildFeed, feedEventList } from "../src/model/feed.ts";

const config = parseConfig({
  place: { name: "Bergamo", lat: 45.69, lon: 9.67, tz: "Europe/Rome" },
  feeds: {
    sun: { events: ["civil-dawn", "civil-dusk", "sunrise"], past: 1, days: 1 },
    moon: { events: ["phases", "progress", "facts"], past: 1, days: 1 },
    apple: { events: ["civil-dusk", "facts"], alarms: { "civil-dusk": 30, day: "09:00" }, past: 1, days: 1 },
    alerts: { mode: "alerts", alerts: { "civil-dusk": 30, phases: 0 }, past: 1, days: 1 },
    "moon-daily": { daily: ["phases", "moonup"], past: 0, days: 10 },
    everything: { past: 0, days: 1 },
  },
});
const now = Date.parse("2026-12-09T08:00:00Z") / 1000;
const events = (name: string) => feedEventList(config, config.feeds[name]!, "secret", now);
const ics = (name: string) => buildFeed(config, config.feeds[name]!, "secret", now);
const unfold = (s: string) => s.replaceAll("\r\n ", "");
const vevents = (s: string) => unfold(s).split("BEGIN:VEVENT").slice(1);

describe("the Dec 8 2026 bug that started almanac", () => {
  it("shows the new moon in the Dec 8 dusk under Wed 9 Dec, at 01:52 like Google", () => {
    const dusk = events("sun").find((e) => e.kind === "civil-dusk" && e.date.toString() === "2026-12-08")!;
    const lines = dusk.description.split("\n");
    const wed = lines.indexOf("Wed 9 Dec");
    assert.ok(wed > 0, "the next date has its header");
    assert.ok(lines.indexOf("01:52 🌑 New Moon, not visible") > wed, "the new moon sits under Wed 9 Dec");
  });

  it("makes the new moon an instant at 01:52 on Dec 9", () => {
    const phase = events("moon").find((e) => e.kind === "phases")!;
    assert.equal(phase.date.toString(), "2026-12-09");
    assert.equal(phase.shape, "instant");
    assert.equal(phase.title, "🌑 New Moon");
    assert.match(phase.description, /^💡 Not visible: the darkest nights of the month/);
    assert.match(phase.description, /\nNew Moon 01:52, 0% lit\n/);
  });
});

describe("a morning civil twilight event for someone subscribed to civil twilight only", () => {
  const dawn = events("sun").find((e) => e.kind === "civil-dawn" && e.date.toString() === "2026-12-08")!;

  it("opens with what it means in practice", () => {
    assert.equal(dawn.title, "🌅 Civil twilight");
  });

  it("opens every twilight with its moment on the dark side, like first and last light", () => {
    const config = parseConfig({
      place: { name: "Bergamo", lat: 45.69, lon: 9.67, tz: "Europe/Rome" },
      feeds: { t: { events: ["twilight"], past: 1, days: 1 } },
    });
    const heads = feedEventList(config, config.feeds.t!, "secret", now)
      .filter((e) => e.date.toString() === "2026-12-08")
      .map((e) => `${e.title}: ${e.description.split("\n")[0]}`);
    assert.deepEqual(heads, [
      "🌃 Astronomical twilight: 💡 Night ends 06:01: the faintest stars fade; the night is over for stargazing.",
      "⚓ Nautical twilight: 💡 Horizon appears 06:37: the landscape takes shape; only bright stars and planets are left.",
      "🌅 Civil twilight: 💡 First light 07:15: from now you can see outdoors without a torch.",
      "🌇 Civil twilight: 💡 Last light 17:11: after it you need a torch, and lights on bikes and cars.",
      "⚓ Nautical twilight: 💡 Horizon fades 17:49: the landscape goes dark; only bright stars and planets show.",
      "🌃 Astronomical twilight: 💡 Night falls 18:25: the sky is fully dark and the faint stars come out.",
    ]);
    assert.equal(
      dawn.description.split("\n")[0],
      "💡 First light 07:15: from now you can see outdoors without a torch.",
    );
  });

  it("carries the morning: planets, the twilights, sunrise, noon and the day's length", () => {
    const d = dawn.description;
    for (const line of [
      "📊 Tue 8 Dec",
      "🪐 Jupiter, S, until 07:28",
      "06:01–06:37 🌃 Astronomical twilight",
      "👉 07:15 🌅 Civil twilight",
      "07:49 ☀️ Sunrise ESE 123°",
      "12:13 ☀️ Noon, 22° high",
    ])
      assert.ok(d.includes(`${line}\n`), line);
    assert.match(d, /\n🔆 8h 48m daylight, 1m 07s shorter\n\nℹ️ Civil twilight is the sun/);
  });

  it("leaves the day's numbers to the sunrise, the feed's event nearest sunrise", () => {
    const sunrise = events("sun").find((e) => e.kind === "sunrise" && e.date.toString() === "2026-12-08")!;
    const d = sunrise.description;
    for (const line of [
      "🔆 8h 48m daylight (37%)",
      "1m 07s shorter than yesterday",
      "Year: 8h 41m ●––––––––– 15h 43m",
      "Shortest Dec 21, in 13 days: −7m 20s",
    ])
      assert.ok(d.includes(`\n${line}\n`), line);
    assert.match(d, /\nAs long as Jan 4\n\nℹ️ Sunrise is the moment/);
  });
});

describe("daily events", () => {
  it("sum up a date in one all-day event, the phase and its time leading the title", () => {
    const daily = events("moon-daily");
    assert.ok(daily.every((e) => e.kind === "daily" && e.shape === "day"));
    const quarter = daily.find((e) => e.date.toString() === "2026-12-17")!;
    assert.equal(quarter.title, "🌓 First Quarter 06:43");
    assert.equal(daily.find((e) => e.date.toString() === "2026-12-12")!.title, "🌒 Moon up, 11%");
  });

  it("carry the whole day's timeline, the feed's kinds marked", () => {
    const d = events("moon-daily").find((e) => e.date.toString() === "2026-12-17")!.description;
    assert.ok(d.startsWith("📊 Thu 17 Dec\n"));
    assert.ok(d.includes("\n👉 06:43 🌓 First Quarter\n"));
    assert.ok(d.includes("\n06:44–07:22 ⚓ Nautical twilight\n"), "other kinds stay, unmarked");
    assert.ok(d.includes("\n🔆 8h 42m daylight (36%)\n24s shorter than yesterday\n"), "the day's numbers");
    assert.ok(d.includes("\n🟨 day · 🟦 dark · 🌓 moonlit\n"), "a legend under a moonlit bar");
    assert.match(d, /\nLongest Dec 21, in 4 days: \+38s\n/, "the night's numbers");
  });

  it("give a feed that picks nothing one event a day with everything, nothing marked", () => {
    const [today] = events("everything");
    assert.equal(
      today!.title,
      "🌑 New Moon 01:52 · 🌅 First light 07:16 · ☀️ 07:50–16:37 · 🌇 Last light 17:11 · 🔆 8h 47m · 🪐 Saturn, Jupiter, Mars, Venus",
    );
    assert.doesNotMatch(today!.description, /👉/);
    assert.match(vevents(ics("everything"))[0]!, /DTSTART;VALUE=DATE:20261209\r\nDTEND;VALUE=DATE:20261210/);
  });
});

describe("iCalendar", () => {
  it("writes timed events in UTC to the minute, instants ending when they start, days as dates", () => {
    const blocks = vevents(ics("sun").concat(ics("moon")));
    const sunrise = blocks.find((b) => b.includes("SUMMARY:☀️ Sunrise"))!;
    assert.match(sunrise, /\r\nDTSTART:20261208T064900Z\r\n/);
    assert.match(sunrise, /DTSTART:(\d{8}T\d{6}Z)\r\nDTEND:\1/, "an instant ends when it starts");
    const dusk = blocks.find((b) => b.includes("SUMMARY:🌇 Civil twilight"))!;
    assert.match(dusk, /DTSTART:20261208T153700Z\r\nDTEND:20261208T161100Z/);
    const progress = blocks.find((b) => b.includes("SUMMARY:W50\\, Day 343"))!;
    assert.match(progress, /DTSTART;VALUE=DATE:20261209\r\nDTEND;VALUE=DATE:20261210/);
  });

  it("names the calendar and asks for a refresh every 6 hours", () => {
    const s = ics("sun");
    assert.match(s, /X-WR-CALNAME:Almanac · Sun\r\n/);
    assert.match(s, /REFRESH-INTERVAL;VALUE=DURATION:PT6H/);
  });

  it("keys UIDs by a hash of the place, never its coordinates", () => {
    const s = ics("sun");
    assert.match(s, /UID:civil-dusk-20261208-[0-9a-f]{8}@almanac/);
    assert.doesNotMatch(s, /45\.68|9\.56/);
  });

  it("adds alarms only where the feed asks: 30 minutes before dusk, 9:00 on all-day events", () => {
    const blocks = vevents(ics("apple"));
    const dusk = blocks.find((b) => b.includes("SUMMARY:🌇 Civil twilight"))!;
    assert.match(dusk, /BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-PT30M/);
    assert.doesNotMatch(ics("sun"), /VALARM/);
  });

  it("turns events into reminders before them in an alerts feed", () => {
    const blocks = vevents(ics("alerts"));
    const dusk = blocks.find((b) => b.includes("SUMMARY:🌇 Civil twilight in 30 min"))!;
    assert.match(dusk, /DTSTART:20261208T150700Z/);
    assert.match(dusk, /DTSTART:(\d{8}T\d{6}Z)\r\nDTEND:\1/);
    assert.ok(blocks.some((b) => b.includes("SUMMARY:🌑 New Moon now")));
  });
});
