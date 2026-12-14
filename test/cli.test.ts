import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { main } from "../src/cli.ts";

const config = JSON.stringify({
  place: { name: "Bergamo", lat: 45.69, lon: 9.67, tz: "Europe/Rome" },
  // The commands would fetch a cloud forecast: tests stay offline
  weather: false,
  feeds: {
    sun: { events: ["civil-dawn", "civil-dusk"] },
    alerts: { mode: "alerts", alerts: { sunset: 30 } },
  },
});

async function run(...argv: string[]): Promise<{ code: number; out: string; err: string }> {
  let out = "";
  let err = "";
  const write = process.stderr.write.bind(process.stderr);
  process.stderr.write = ((s: string) => ((err += s), true)) as typeof process.stderr.write;
  try {
    const code = await main(argv, (s) => (out += s));
    return { code, out, err };
  } finally {
    process.stderr.write = write;
  }
}

describe("the command line", () => {
  const saved = { ...process.env };
  before(() => {
    process.env.ALMANAC_CONFIG = config;
    process.env.ALMANAC_TOKEN = "a-test-token-that-is-long-enough";
  });
  after(() => {
    process.env = saved;
  });

  it("checks the configuration", async () => {
    const r = await run("check-config");
    assert.equal(r.code, 0);
    assert.match(r.out, /^OK: Bergamo \(45\.69, 9\.67, Europe\/Rome\), suburban sky\n/);
    assert.match(r.out, / {2}alerts: alerts for sunset$/m);
  });

  it("prints a date's bar and timeline", async () => {
    const r = await run("day", "2026-12-08");
    assert.equal(r.code, 0);
    assert.match(r.out, /^Bergamo, Tue 8 Dec 2026\n🟦🟦🟦🟦🟨🟨🟨🟨🟦🟦🟦🟦\n/);
    assert.match(r.out, /01:52 🌑 New Moon, not visible/);
  });

  it("prints the sky now", async () => {
    const r = await run("now");
    assert.equal(r.code, 0);
    assert.match(r.out, /^Sun -?\d+\.\d° high/);
  });

  it("prints a feed and its subscription links", async () => {
    const feed = await run("feed", "sun", "--days", "2");
    assert.match(feed.out, /^BEGIN:VCALENDAR/);
    const links = await run("feeds", "--base", "https://almanac.example/");
    assert.match(links.out, /https:\/\/almanac\.example\/feeds\/[\w-]{22}\/sun\.ics/);
    assert.match(links.out, /calendar\.google\.com/);
  });

  it("explains mistakes instead of crashing", async () => {
    assert.equal((await run("feed", "nope")).code, 1);
    assert.match((await run("feeds")).err, /--base/);
    assert.equal((await run("--bogus")).code, 2);
    assert.equal((await run("dance")).code, 2);
    assert.match((await run("--help")).out, /^almanac: the sky and the year/);
    process.env.ALMANAC_TOKEN = "short";
    assert.match((await run("feeds", "--base", "https://x")).err, /too short/);
    delete process.env.ALMANAC_CONFIG;
    assert.match((await run("check-config")).err, /ALMANAC_CONFIG/);
  });
});
