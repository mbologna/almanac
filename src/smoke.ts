// The image's smoke test, which CI runs inside the built image (no network): serve a one-feed
// almanac on a free local port through the real HTTP server, then ask for /health and the feed.
//
//   node src/smoke.ts
import { serve } from "@hono/node-server";
import { parseConfig } from "./config/config.ts";
import { createApp } from "./http/app.ts";
import { feedKey } from "./http/auth.ts";

const token = "smoke-test-token-0123456789";
const config = parseConfig({
  place: { name: "Smoke test", lat: 45.69, lon: 9.67, tz: "Europe/Rome" },
  feeds: { sun: { events: ["civil-dusk"], past: 0, days: 7 } },
});

const server = serve(
  { fetch: createApp(config, token, { log: () => {} }).fetch, port: 0, hostname: "127.0.0.1" },
  async ({ port }) => {
    const base = `http://127.0.0.1:${port}`;
    let ok = false;
    try {
      const health = (await (await fetch(`${base}/health`)).json()) as { status: string };
      const feed = await (await fetch(`${base}/feeds/${feedKey(token, "sun")}/sun.ics`)).text();
      ok =
        health.status === "ok" &&
        feed.includes("SUMMARY:🏙️ Civil twilight") &&
        feed.trimEnd().endsWith("END:VCALENDAR");
    } catch (e) {
      console.error(e);
    }
    console.log(ok ? "smoke test passed" : "smoke test failed");
    server.close();
    process.exitCode = ok ? 0 : 1;
  },
);
