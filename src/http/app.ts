// The web service: /health, the feeds, the /v1 API with its Scalar reference at /docs, and the
// owner's dashboard, where the settings are changed. Everything but /health needs the owner: a
// feed's own key, the token as a Bearer, or a session cookie from logging in with it.
import { readFileSync } from "node:fs";
import { Scalar } from "@scalar/hono-api-reference";
import { Hono, type Context as HonoContext, type Next } from "hono";
import { compress } from "hono/compress";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import { etag } from "hono/etag";
import { logger } from "hono/logger";
import { secureHeaders } from "hono/secure-headers";
import { ConfigError, type Config } from "../config/config.ts";
import type { Place } from "../sky/place.ts";
import type { Forecast, WeatherSource } from "../weather/forecast.ts";
import { buildFeed } from "../model/feed.ts";
import { createApi, feedLinks } from "./api.ts";
import { feedKey, pause, same, SESSION_DAYS, sessionSecret } from "./auth.ts";
import {
  APP_CSS,
  APP_JS,
  dayPage,
  feedsPage,
  loginPage,
  monthPage,
  symbolsPage,
  NOMINATIM,
  OPEN_METEO,
  type MonthDay,
} from "./page.ts";
import { applySettings } from "./settings.ts";

export interface AppOptions {
  /** Unix seconds now; tests pin it. */
  now?: () => number;
  revision?: string;
  /** Log lines go here (feed keys masked). */
  log?: (line: string) => void;
  /** The configuration document the settings form edits. */
  raw?: unknown;
  /** Checks and stores a changed configuration document; without it the settings are read-only. */
  save?: (raw: unknown) => Config;
  /** The cloud forecast, when the configuration's `weather` is on; without it, clear skies. */
  weather?: WeatherSource;
}

/** A browser file: from the image's /app/assets, or from node_modules in development (read by path:
 * packages' exports don't open their dist folders to require). */
function asset(packagePath: string, name: string): string | null {
  for (const url of [`../../assets/${name}`, `../../node_modules/${packagePath}`])
    try {
      return readFileSync(new URL(url, import.meta.url), "utf8");
    } catch {
      // try the next place
    }
  return null;
}

/** The URL the owner reaches the server at, behind proxies (Cloudflare, Cloud Run). */
export function publicBase(url: string, headers: Headers): string {
  const u = new URL(url);
  const host = headers.get("x-forwarded-host") ?? headers.get("host") ?? u.host;
  const local = /^(localhost|127\.|\[::1\])/.test(host);
  const proto = headers.get("x-forwarded-proto") ?? (local ? u.protocol.replace(":", "") : "https");
  return `${proto}://${host}`;
}

export function createApp(initial: Config, token: string, options: AppOptions = {}) {
  // The settings form replaces both at run time
  let config = initial;
  let raw = options.raw ?? null;
  const now = options.now ?? (() => Date.now() / 1000);
  const log = options.log ?? ((line: string) => console.log(line));
  const secret = sessionSecret(token);
  const app = new Hono();

  const pico = asset("@picocss/pico/css/pico.min.css", "pico.min.css");
  const scalar = asset("@scalar/api-reference/dist/browser/standalone.js", "scalar.js");

  app.use(logger((line) => log(line.replace(/\/feeds\/[^/\s]+\//, "/feeds/…/"))));
  const strict = secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", "data:"],
      styleSrc: ["'self'"],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"],
    },
    referrerPolicy: "no-referrer",
  });
  // The dashboard looks places up on Nominatim and heights on Open-Meteo from the browser
  const dashboard = secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", "data:"],
      styleSrc: ["'self'"],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'", NOMINATIM, OPEN_METEO],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
    },
    referrerPolicy: "no-referrer",
  });
  // Every page but /docs, which sets its own (a later middleware would override it)
  app.use((c, next) =>
    c.req.path === "/docs"
      ? next()
      : c.req.path === "/" || c.req.path === "/settings"
        ? dashboard(c, next)
        : strict(c, next),
  );
  app.use(compress());

  // --- Open
  app.get("/health", (c) => c.json({ status: "ok", revision: options.revision ?? "dev" }));
  app.get("/assets/pico.min.css", (c) =>
    pico
      ? c.body(pico, 200, { "content-type": "text/css; charset=utf-8", "cache-control": "max-age=86400" })
      : c.notFound(),
  );
  app.get("/assets/app.css", (c) => c.body(APP_CSS, 200, { "content-type": "text/css; charset=utf-8" }));
  app.get("/assets/app.js", (c) => c.body(APP_JS, 200, { "content-type": "text/javascript; charset=utf-8" }));

  /** The forecast for a place: undefined with weather off (nothing changes), null when there is
   * none to be had (sights say they need a clear sky). */
  const forecastFor = async (place: Place): Promise<Forecast | null | undefined> =>
    config.weather && options.weather ? options.weather.forecast(place) : undefined;

  // --- Feeds: the key in the path is the feed's own secret
  const cache = new Map<string, { day: string; body: string }>();
  app.get("/feeds/:key/:file", etag(), async (c) => {
    const match = /^([a-z0-9-]+)\.ics$/.exec(c.req.param("file"));
    const feed = match ? config.feeds[match[1]!] : undefined;
    if (!feed || !same(c.req.param("key"), feedKey(token, feed.name))) {
      await pause();
      return c.text("Not found", 404);
    }
    log(`feed ${feed.name} fetched by ${c.req.header("user-agent") ?? "an unnamed client"}`);
    // Built once a day and for each new forecast: the window and DTSTAMP move with the date, the
    // sights with the forecast (about hourly)
    const t = now();
    const forecast = await forecastFor(config.place);
    const day = `${Temporal.Instant.fromEpochMilliseconds(Math.floor(t * 1000))
      .toZonedDateTimeISO(config.place.zone)
      .toPlainDate()
      .toString()}|${forecast?.issued ?? forecast}`;
    let hit = cache.get(feed.name);
    if (!hit || hit.day !== day) {
      hit = { day, body: buildFeed(config, feed, token, Math.floor(t / 86400) * 86400, forecast) };
      cache.set(feed.name, hit);
    }
    return c.body(hit.body, 200, {
      "content-type": "text/calendar; charset=utf-8",
      "cache-control": "private, max-age=3600",
    });
  });

  // --- The owner: a Bearer token or a session cookie
  async function owner(c: HonoContext): Promise<boolean> {
    const auth = c.req.header("authorization");
    if (auth?.startsWith("Bearer ")) return same(auth.slice(7), token);
    const session = await getSignedCookie(c, secret, "session");
    return typeof session === "string" && Number(session) > now();
  }
  const ownerOnly = (page: boolean) => async (c: HonoContext, next: Next) => {
    if (await owner(c)) return next();
    if (page) return c.redirect("/login");
    await pause();
    return c.json({ error: "this almanac belongs to its owner: send the token as a Bearer, or log in" }, 401);
  };

  app.get("/login", (c) => c.html(loginPage(false)));
  app.post("/login", async (c) => {
    const form = await c.req.parseBody();
    if (typeof form.token !== "string" || !same(form.token, token)) {
      await pause();
      return c.html(loginPage(true), 401);
    }
    await setSignedCookie(c, "session", String(Math.floor(now() + SESSION_DAYS * 86400)), secret, {
      httpOnly: true,
      secure: !/^(localhost|127\.)/.test(new URL(c.req.url).hostname),
      sameSite: "Strict",
      path: "/",
      maxAge: SESSION_DAYS * 86400,
    });
    return c.redirect("/");
  });
  app.get("/logout", (c) => {
    deleteCookie(c, "session", { path: "/" });
    return c.redirect("/login");
  });

  const api = createApi({
    get config() {
      return config;
    },
    token,
    now,
    base: publicBase,
    forecast: forecastFor,
  });
  app.use("/v1/*", ownerOnly(false));
  app.route("/v1", api);

  app.use("/docs", ownerOnly(true));
  app.get("/assets/scalar.js", ownerOnly(false), (c) =>
    scalar
      ? c.body(scalar, 200, {
          "content-type": "text/javascript; charset=utf-8",
          "cache-control": "max-age=86400",
        })
      : c.notFound(),
  );
  app.get(
    "/docs",
    // Scalar boots from an inline script and styles itself inline: allowed on this page only,
    // its code still served from here, never from a CDN
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", "data:"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        connectSrc: ["'self'"],
        fontSrc: ["'self'", "data:"],
      },
      referrerPolicy: "no-referrer",
    }),
    // No telemetry, AI agent, MCP or developer tools: they reach outside services, and the CSP
    // blocks them anyway
    Scalar({
      url: "/v1/openapi.json",
      cdn: "/assets/scalar.js",
      withDefaultFonts: false,
      pageTitle: "almanac API",
      telemetry: false,
      showDeveloperTools: "never",
      agent: { disabled: true },
      mcp: { disabled: true },
      hideClientButton: true,
    }),
  );

  const dashboardPage = async (c: HonoContext, state: { saved?: boolean; error?: string } = {}) =>
    feedsPage(config, feedLinks({ config, token }, publicBase(c.req.url, c.req.raw.headers)), token, now(), {
      writable: options.save !== undefined,
      raw,
      forecast: await forecastFor(config.place),
      ...state,
    });
  app.use("/", ownerOnly(true));
  app.get("/", async (c) => c.html(await dashboardPage(c, { saved: c.req.query("saved") !== undefined })));
  app.use("/settings", ownerOnly(true));
  app.post("/settings", async (c) => {
    // The session cookie is SameSite=Strict; a form the browser says came from another site is
    // refused as well (with no-referrer, Chrome sends "Origin: null", so the origin can't tell)
    const site = c.req.header("sec-fetch-site");
    if (site && site !== "same-origin") return c.text("Forbidden", 403);
    if (!options.save)
      return c.html(await dashboardPage(c, { error: "This server can't save settings." }), 409);
    try {
      const next = applySettings(raw, config, await c.req.parseBody({ all: true }));
      config = options.save(next);
      raw = next;
      cache.clear();
      log("settings saved");
      return c.redirect("/?saved");
    } catch (e) {
      if (!(e instanceof ConfigError)) throw e;
      return c.html(await dashboardPage(c, { error: e.message }), 400);
    }
  });
  app.use("/day", ownerOnly(true));
  app.get("/day", async (c) => {
    const q = c.req.query("date");
    const today = Temporal.Instant.fromEpochMilliseconds(Math.floor(now() * 1000))
      .toZonedDateTimeISO(config.place.zone)
      .toPlainDate();
    let date = today;
    try {
      if (q) date = Temporal.PlainDate.from(q);
    } catch {
      return c.text("date: YYYY-MM-DD", 400);
    }
    return c.html(dayPage(config, date, now(), await forecastFor(config.place)));
  });
  app.use("/symbols", ownerOnly(true));
  app.get("/symbols", (c) => c.html(symbolsPage()));
  app.use("/month", ownerOnly(true));
  app.get("/month", async (c) => {
    const month = c.req.query("month");
    const response = await api.request(`/month${month ? `?month=${encodeURIComponent(month)}` : ""}`);
    if (!response.ok) return c.text("month: YYYY-MM", 400);
    const data = (await response.json()) as { days: MonthDay[] };
    return c.html(monthPage(config.place, data.days));
  });

  return app;
}
