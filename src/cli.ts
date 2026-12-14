// The command line, in the same image as the server. With no command it serves; the others print
// to the terminal, for checking a configuration change before deploying it.
import { serve } from "@hono/node-server";
import { parseArgs } from "node:util";
import {
  ConfigError,
  loadRawConfig,
  parseConfig,
  saveConfig,
  savedConfigFile,
  type Config,
} from "./config/config.ts";
import { feedLinks } from "./http/api.ts";
import { createApp } from "./http/app.ts";
import { buildFeed } from "./model/feed.ts";
import { summaryLine, timelineLines } from "./model/timeline.ts";
import { bar } from "./render/bar.ts";
import { day as dayName } from "./render/format.ts";
import { weatherSource } from "./weather/forecast.ts";

const HELP = `almanac: the sky and the year for one place, as seen with plain eyes

Usage:
  almanac [serve]               serve the feeds, the API and the dashboard on $PORT (8080)
  almanac day [YYYY-MM-DD]      print a date's bar and timeline
  almanac now                   print the sky now
  almanac feed <name> [--days N] print a feed's iCalendar (a week by default)
  almanac feeds --base <URL>    print each feed's subscription links
  almanac check-config          check the configuration and exit

Environment:
  ALMANAC_TOKEN        the owner's secret (required to serve; feeds and links derive from it)
  ALMANAC_CONFIG       the configuration as JSON, or
  ALMANAC_CONFIG_FILE  a path to it
  ALMANAC_DATA         a writable directory where the dashboard saves the settings,
                       read before the two above
  PORT                 the port to serve on (8080)
`;

function today(config: Config): Temporal.PlainDate {
  return Temporal.Now.zonedDateTimeISO(config.place.zone).toPlainDate();
}

function token(required: boolean): string {
  const t = process.env.ALMANAC_TOKEN;
  if (t) {
    if (t.length < 16)
      throw new ConfigError(
        "ALMANAC_TOKEN is too short: use at least 16 characters (e.g. `openssl rand -base64 24`)",
      );
    return t;
  }
  if (required)
    throw new ConfigError("set ALMANAC_TOKEN, the owner's secret (e.g. `openssl rand -base64 24`)");
  return "preview-token-without-a-secret";
}

export async function main(
  argv = process.argv.slice(2),
  out: (s: string) => void = (s) => void process.stdout.write(s),
): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: { days: { type: "string" }, base: { type: "string" }, help: { type: "boolean", short: "h" } },
    });
  } catch (e) {
    process.stderr.write(`almanac: ${(e as Error).message.split(".")[0]}\n\n${HELP}`);
    return 2;
  }
  const { positionals, values } = parsed;
  const [command = "serve", ...rest] = positionals;
  if (values.help || command === "help") {
    out(HELP);
    return 0;
  }
  try {
    const raw = loadRawConfig();
    const config = parseConfig(raw);
    switch (command) {
      case "serve": {
        const secret = token(true);
        const port = Number(process.env.PORT ?? 8080);
        const app = createApp(config, secret, {
          revision: process.env.K_REVISION ?? process.env.REVISION,
          raw,
          save: savedConfigFile() ? (next) => saveConfig(next) : undefined,
          weather: weatherSource(),
        });
        const server = serve({ fetch: app.fetch, port, hostname: "0.0.0.0" });
        console.log(
          `almanac for ${config.place.name}: ${Object.keys(config.feeds).length} feeds on port ${port}`,
        );
        // Cloud Run sends SIGTERM before stopping an instance
        for (const signal of ["SIGTERM", "SIGINT"] as const)
          process.on(signal, () => server.close(() => process.exit(0)));
        return await new Promise<number>(() => {});
      }
      case "day": {
        const date = rest[0] ? Temporal.PlainDate.from(rest[0]) : today(config);
        const forecast = config.weather ? await weatherSource().forecast(config.place) : undefined;
        const b = bar(config.place, date);
        const lines = [
          `${config.place.name}, ${dayName(date)} ${date.year}`,
          b.cells,
          "",
          ...timelineLines(config.place, date, "morning", undefined, undefined, undefined, forecast),
          summaryLine(config.place, date, "morning"),
          "",
          ...timelineLines(config.place, date, "evening", undefined, undefined, undefined, forecast),
          summaryLine(config.place, date, "evening"),
        ];
        out(lines.join("\n") + "\n");
        return 0;
      }
      case "now": {
        const app = createApp(config, token(false), { log: () => {} });
        const response = await app.request("/v1/now", {
          headers: { authorization: `Bearer ${token(false)}` },
        });
        const now = (await response.json()) as {
          sun: { altitude: number; azimuth: number };
          moon: { altitude: number; lit: number; emoji: string; nextPhase: { name: string; at: string } };
          visible: string[];
          next: { text: string }[];
        };
        out(
          [
            `Sun ${now.sun.altitude.toFixed(1)}° high, azimuth ${now.sun.azimuth.toFixed(0)}°`,
            `${now.moon.emoji} Moon ${now.moon.altitude.toFixed(1)}° high, ${now.moon.lit.toFixed(0)}% lit; ${now.moon.nextPhase.name} ${new Date(now.moon.nextPhase.at).toLocaleString()}`,
            now.visible.length ? `Visible now: ${now.visible.join(", ")}` : "No planet visible now",
            "",
            ...now.next.map((n) => n.text),
          ].join("\n") + "\n",
        );
        return 0;
      }
      case "feed": {
        const name = rest[0] ?? Object.keys(config.feeds)[0]!;
        const feed = config.feeds[name];
        if (!feed)
          throw new ConfigError(
            `no feed "${name}"; the configuration has ${Object.keys(config.feeds).join(", ")}`,
          );
        const days = values.days ? Number(values.days) : 7;
        const forecast = config.weather ? await weatherSource().forecast(config.place) : undefined;
        out(buildFeed(config, { ...feed, past: 0, days }, token(false), Date.now() / 1000, forecast));
        return 0;
      }
      case "feeds": {
        if (!values.base)
          throw new ConfigError("give the server's public URL: --base https://almanac.example");
        for (const link of feedLinks({ config, token: token(true) }, values.base.replace(/\/$/, ""))) {
          out(`${link.title}\n  ${link.url}\n  Google: ${link.google}\n`);
        }
        return 0;
      }
      case "check-config": {
        out(
          `OK: ${config.place.name} (${config.place.lat}, ${config.place.lon}, ${config.place.zone}), ${config.sky} sky\n` +
            Object.values(config.feeds)
              .map(
                (f) =>
                  `  ${f.name}: ${f.mode === "alerts" ? "alerts for " : ""}${f.kinds.join(", ") || "no events"}${f.daily.length ? `; daily: ${f.daily.join(", ")}` : ""}`,
              )
              .join("\n") +
            "\n",
        );
        return 0;
      }
      default:
        out(`unknown command "${command}"\n\n${HELP}`);
        return 2;
    }
  } catch (e) {
    if (e instanceof ConfigError || e instanceof RangeError) {
      process.stderr.write(`almanac: ${e.message}\n`);
      return 1;
    }
    throw e;
  }
}
