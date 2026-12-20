// The /v1 API, owner only. Each route is declared once with Zod: the same schemas validate the
// request and describe it in /v1/openapi.json, which Scalar renders at /docs.
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { Config } from "../config/config.ts";
import type { Forecast } from "../weather/forecast.ts";
import { feedEvents, planetClass, type CalEvent, type Context } from "../model/events.ts";
import { KINDS, expandKinds, type Kind } from "../model/kinds.ts";
import { moments } from "../model/timeline.ts";
import { bar } from "../render/bar.ts";
import { clock, duration } from "../render/format.ts";
import { Body, position } from "../sky/astro.ts";
import { phaseAround, QUARTERS } from "../sky/instants.ts";
import { moonEmoji, moonLit, moonPhaseName } from "../sky/moon.ts";
import { band } from "../model/bands.ts";
import { cloudLine } from "../model/blocks.ts";
import { extremes, nextTurn } from "../calendar/year.ts";
import { darkWindow } from "../sky/darkness.ts";
import { showerNights } from "../sky/showers.ts";
import { sightWeather } from "../weather/forecast.ts";
import { dayWeather } from "../weather/day.ts";
import { weatherAdvice, weatherTitle } from "../model/events/forecast.ts";
import { observerOf, type Place } from "../sky/place.ts";
import { planetsTonight } from "../sky/planets.ts";
import { sunDay } from "../sky/sun.ts";
import { clearFor, SKIES, type SightClass, type Sky } from "../sky/visibility.ts";
import { feedKey } from "./auth.ts";

const placeQuery = {
  lat: z.coerce
    .number()
    .min(-90)
    .max(90)
    .optional()
    .openapi({ description: "Latitude; the configured place by default" }),
  lon: z.coerce.number().min(-180).max(180).optional().openapi({ description: "Longitude" }),
  tz: z.string().optional().openapi({ description: "IANA time zone, e.g. Europe/Rome" }),
  elev: z.coerce.number().min(0).max(9000).optional().openapi({ description: "Metres above the ground" }),
  sky: z
    .enum(Object.keys(SKIES) as [Sky, ...Sky[]])
    .optional()
    .openapi({ description: "How dark the sky is" }),
  weather: z
    .enum(["true", "false"])
    .optional()
    .openapi({ description: "`false`: clear skies, ignoring the cloud forecast" }),
};

function realDate(s: string): boolean {
  try {
    Temporal.PlainDate.from(s, { overflow: "reject" });
    return true;
  } catch {
    return false;
  }
}

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD")
  .refine(realDate, "not a calendar date");

const eventSchema = z
  .object({
    kind: z.string(),
    shape: z.enum(["instant", "period", "day"]),
    date: z.string(),
    start: z.string().openapi({ description: "ISO 8601, UTC" }),
    end: z.string().nullable(),
    title: z.string(),
    description: z.string(),
    data: z.record(z.string(), z.unknown()),
  })
  .openapi("Event");

const errorSchema = z.object({ error: z.string() }).openapi("Error");

function iso(t: number): string {
  return new Date(Math.round(t / 60) * 60000).toISOString();
}

function serialise(e: CalEvent) {
  return {
    kind: e.kind,
    shape: e.shape,
    date: e.date.toString(),
    start: iso(e.start),
    end: e.end === null ? null : iso(e.end),
    title: e.title,
    description: e.description,
    data: JSON.parse(JSON.stringify(e.data, (_, v) => (v instanceof Temporal.PlainDate ? v.toString() : v))),
  };
}

export interface ApiDeps {
  config: Config;
  token: string;
  now: () => number;
  /** The public base URL of the server, from the request. */
  base: (url: string, headers: Headers) => string;
  /** The cloud forecast for a place: undefined with weather off, null when there is none. */
  forecast?: (place: Place) => Promise<Forecast | null | undefined>;
}

export function createApi(deps: ApiDeps) {
  const api = new OpenAPIHono();

  async function contextFrom(q: {
    lat?: number;
    lon?: number;
    tz?: string;
    elev?: number;
    sky?: Sky;
    weather?: "true" | "false";
  }): Promise<Context> {
    const place: Place =
      q.lat !== undefined && q.lon !== undefined
        ? { name: `${q.lat}, ${q.lon}`, lat: q.lat, lon: q.lon, zone: q.tz ?? "UTC", elev: q.elev ?? 0 }
        : deps.config.place;
    const forecast = q.weather === "false" ? undefined : await deps.forecast?.(place);
    return {
      place,
      sky: q.sky ?? deps.config.sky,
      align: deps.config.align,
      secret: deps.token,
      ...(forecast === undefined ? {} : { forecast }),
    };
  }

  function today(zone: string): Temporal.PlainDate {
    return Temporal.Instant.fromEpochMilliseconds(Math.floor(deps.now() * 1000))
      .toZonedDateTimeISO(zone)
      .toPlainDate();
  }

  api.openapi(
    createRoute({
      method: "get",
      path: "/day",
      summary: "A date: the sun, the 24-hour bar, the timeline and every event",
      request: { query: z.object({ date: isoDate.optional(), ...placeQuery }) },
      responses: {
        200: {
          description: "The date",
          content: {
            "application/json": {
              schema: z
                .object({
                  place: z.object({ name: z.string(), lat: z.number(), lon: z.number(), zone: z.string() }),
                  date: z.string(),
                  sun: z.object({
                    sunrise: z.string().nullable(),
                    sunset: z.string().nullable(),
                    noon: z.string(),
                    daylight: z.string(),
                    polar: z.enum(["day", "night"]).nullable(),
                  }),
                  bar: z.string(),
                  timeline: z.array(
                    z.object({ at: z.string(), end: z.string().nullable(), text: z.string() }),
                  ),
                  events: z.array(eventSchema),
                })
                .openapi("Day"),
            },
          },
        },
        400: { description: "Bad parameters", content: { "application/json": { schema: errorSchema } } },
      },
    }),
    async (c) => {
      const q = c.req.valid("query");
      const ctx = await contextFrom(q);
      const date = q.date ? Temporal.PlainDate.from(q.date) : today(ctx.place.zone);
      const sun = sunDay(ctx.place, date);
      const timeline = [
        ...moments(ctx.place, date, "morning", ctx.forecast),
        ...moments(ctx.place, date, "evening", ctx.forecast),
      ].map((m) => ({
        at: iso(m.at),
        end: m.end === undefined ? null : iso(m.end),
        text: m.text,
      }));
      const events = feedEvents(ctx, new Set(Object.keys(KINDS) as Kind[]), date, date).map(serialise);
      return c.json(
        {
          place: { name: ctx.place.name, lat: ctx.place.lat, lon: ctx.place.lon, zone: ctx.place.zone },
          date: date.toString(),
          sun: {
            sunrise: sun.sunrise === null ? null : iso(sun.sunrise),
            sunset: sun.sunset === null ? null : iso(sun.sunset),
            noon: iso(sun.day.noon),
            daylight: duration(sun.daylight),
            polar: sun.polar,
          },
          bar: bar(ctx.place, date).cells,
          timeline,
          events,
        },
        200,
      );
    },
  );

  api.openapi(
    createRoute({
      method: "get",
      path: "/events",
      summary: "Events of any kinds over a range of dates, as a feed would carry them",
      request: {
        query: z.object({
          from: isoDate.optional().openapi({ description: "First date; today by default" }),
          to: isoDate
            .optional()
            .openapi({ description: "Last date; a week after `from` by default (at most 400 days)" }),
          events: z
            .string()
            .optional()
            .openapi({ description: "Kinds or groups, comma-separated; all by default" }),
          ...placeQuery,
        }),
      },
      responses: {
        200: { description: "The events", content: { "application/json": { schema: z.array(eventSchema) } } },
        400: { description: "Bad parameters", content: { "application/json": { schema: errorSchema } } },
      },
    }),
    async (c) => {
      const q = c.req.valid("query");
      const ctx = await contextFrom(q);
      const first = q.from ? Temporal.PlainDate.from(q.from) : today(ctx.place.zone);
      const last = q.to ? Temporal.PlainDate.from(q.to) : first.add({ days: 7 });
      if (Temporal.PlainDate.compare(last, first) < 0 || first.until(last).days > 400)
        return c.json({ error: "`to` must be from `from` to 400 days after it" }, 400);
      const kinds = q.events
        ? expandKinds(q.events.split(",").map((s) => s.trim()))
        : (Object.keys(KINDS) as Kind[]);
      if (!kinds.length) return c.json({ error: "no known event kinds in `events`" }, 400);
      return c.json(feedEvents(ctx, new Set(kinds), first, last).map(serialise), 200);
    },
  );

  api.openapi(
    createRoute({
      method: "get",
      path: "/now",
      summary: "The sky now: where the sun and moon are, what's visible, what comes next",
      request: { query: z.object(placeQuery) },
      responses: {
        200: {
          description: "Now",
          content: {
            "application/json": {
              schema: z
                .object({
                  at: z.string(),
                  sun: z.object({ altitude: z.number(), azimuth: z.number(), up: z.boolean() }),
                  moon: z.object({
                    altitude: z.number(),
                    azimuth: z.number(),
                    up: z.boolean(),
                    lit: z.number(),
                    emoji: z.string(),
                    nextPhase: z.object({ name: z.string(), at: z.string() }),
                  }),
                  visible: z.array(z.string()),
                  clouds: z
                    .object({
                      total: z.number(),
                      low: z.number(),
                      mid: z.number(),
                      high: z.number(),
                      visibility: z.number(),
                    })
                    .nullable()
                    .openapi({
                      description: "The cloud forecast for this hour (percent; visibility in metres)",
                    }),
                  next: z.array(z.object({ at: z.string(), text: z.string() })),
                })
                .openapi("Now"),
            },
          },
        },
      },
    }),
    async (c) => {
      const ctx = await contextFrom(c.req.valid("query"));
      const now = deps.now();
      const o = observerOf(ctx.place);
      const sun = position(Body.Sun, o, now);
      const moon = position(Body.Moon, o, now);
      const date = today(ctx.place.zone);
      // The forecast hour nearest now, and the planets up that it doesn't hide
      const clouds = ctx.forecast?.hours.find((h) => Math.abs(h.at - now) <= 1800) ?? null;
      const visible = [
        ...planetsTonight(ctx.place, date.subtract({ days: 1 })),
        ...planetsTonight(ctx.place, date),
      ]
        .filter((w) => w.from <= now && now <= w.to)
        .filter((w) => !clouds || clearFor(clouds, planetClass(w.magnitude)))
        .map((w) => w.planet);
      const next = [
        ...moments(ctx.place, date, "morning", ctx.forecast),
        ...moments(ctx.place, date, "evening", ctx.forecast),
        ...moments(ctx.place, date.add({ days: 1 }), "morning", ctx.forecast),
      ]
        .filter((m) => m.at > now && !m.ongoing)
        // The evening's and the next morning's timelines share the small hours: once each
        .filter((m, i, all) => all.findIndex((x) => x.at === m.at && x.text === m.text) === i)
        .slice(0, 8)
        .map((m) => ({ at: iso(m.at), text: `${clock(m.at, ctx.place.zone)} ${m.text}` }));
      const { next: phase } = phaseAround(now);
      return c.json(
        {
          at: iso(now),
          sun: { altitude: sun.altitude, azimuth: sun.azimuth, up: sun.altitude > -0.833 },
          moon: {
            altitude: moon.altitude,
            azimuth: moon.azimuth,
            up: moon.altitude > 0,
            lit: moonLit(now),
            emoji: moonEmoji(now, ctx.place.lat),
            nextPhase: { name: QUARTERS[phase.kind], at: iso(phase.at) },
          },
          visible: [...new Set(visible)],
          clouds: clouds && {
            total: clouds.total,
            low: clouds.low,
            mid: clouds.mid,
            high: clouds.high,
            visibility: clouds.visibility,
          },
          next,
        },
        200,
      );
    },
  );

  api.openapi(
    createRoute({
      method: "get",
      path: "/brief",
      summary: "A date in brief, for a morning briefing: light, daylight, the moon and tonight's sky",
      request: { query: z.object({ date: isoDate.optional(), ...placeQuery }) },
      responses: {
        200: {
          description: "The brief",
          content: {
            "application/json": {
              schema: z
                .object({
                  date: z.string(),
                  light: z.object({
                    firstLight: z.string().nullable(),
                    sunrise: z.string().nullable(),
                    sunset: z.string().nullable(),
                    lastLight: z.string().nullable(),
                    dark: z.object({ from: z.string(), to: z.string() }).nullable(),
                  }),
                  daylight: z.object({
                    seconds: z.number(),
                    vsYesterday: z.number().openapi({ description: "Seconds, negative when shorter" }),
                    shortest: z.string().nullable(),
                    longest: z.string().nullable(),
                    turn: z
                      .object({ kind: z.enum(["shortest", "longest"]), date: z.string(), days: z.number() })
                      .nullable()
                      .openapi({ description: "The next shortest or longest day, and how many days away" }),
                  }),
                  moon: z.object({
                    emoji: z.string(),
                    phase: z.string(),
                    lit: z.number(),
                    nextPhase: z.object({ name: z.string(), at: z.string() }),
                  }),
                  weather: z
                    .object({
                      summary: z.string().openapi({ description: "As the weather event's title" }),
                      advice: z.string(),
                      max: z.number(),
                      min: z.number(),
                      rainChance: z.number(),
                      rainFrom: z.string().nullable(),
                      rain: z.number().openapi({ description: "Millimetres" }),
                      gusts: z.number().openapi({ description: "km/h" }),
                    })
                    .nullable()
                    .openapi({
                      description: "The day's weather, when the forecast covers it (the next 7 days)",
                    }),
                  tonight: z.object({
                    clouds: z.string().nullable().openapi({
                      description: "How the dark hours look in the cloud forecast, if it reaches them",
                    }),
                    planets: z
                      .array(z.string())
                      .openapi({ description: "Planets you can see, clouds allowing" }),
                    showers: z.array(z.string()),
                  }),
                })
                .openapi("Brief"),
            },
          },
        },
      },
    }),
    async (c) => {
      const q = c.req.valid("query");
      const ctx = await contextFrom(q);
      const place = ctx.place;
      const date = q.date ? Temporal.PlainDate.from(q.date) : today(place.zone);
      const sun = sunDay(place, date);
      const dawn = band(place, sun, "civil-dawn");
      const dusk = band(place, sun, "civil-dusk");
      const dark = darkWindow(place, date);
      const at = (t: number | null | undefined) => (t === null || t === undefined ? null : iso(t));
      const year = extremes(place, date.year, "day");
      const turn = nextTurn(place, date, "day");
      const noon = sun.day.noon;
      const { next: phase } = phaseAround(noon);
      // Tonight's sights the forecast doesn't hide (all of them when it doesn't reach tonight)
      const seen = (cls: SightClass, from: number, to: number) =>
        sightWeather(ctx.forecast, cls, from, to).state !== "hidden";
      const planets = planetsTonight(place, date)
        .filter((w) => seen(planetClass(w.magnitude), w.from, w.to))
        .map((w) => w.planet);
      const midnight = date.toZonedDateTime({ timeZone: place.zone }).epochMilliseconds / 1000;
      const showers = showerNights(place, midnight, midnight + 86400, ctx.sky)
        .filter((n) => seen("faint", n.from, n.to))
        .map((n) => n.name);
      const clouds = cloudLine(place, date, ctx.forecast)[0];
      const w = dayWeather(ctx.forecast, place, date);
      return c.json(
        {
          date: date.toString(),
          light: {
            firstLight: at(dawn?.from),
            sunrise: at(sun.sunrise),
            sunset: at(sun.sunset),
            lastLight: at(dusk?.to),
            dark: dark && { from: iso(dark.from), to: iso(dark.to) },
          },
          daylight: {
            seconds: Math.round(sun.daylight),
            vsYesterday: Math.round(sun.daylight - sunDay(place, date.subtract({ days: 1 })).daylight),
            shortest: year?.min.date.toString() ?? null,
            longest: year?.max.date.toString() ?? null,
            turn: turn && { kind: turn.kind, date: turn.date.toString(), days: turn.days },
          },
          moon: {
            emoji: moonEmoji(noon, place.lat),
            phase: moonPhaseName(noon),
            lit: Math.round(moonLit(noon)),
            nextPhase: { name: QUARTERS[phase.kind], at: iso(phase.at) },
          },
          weather: w && {
            summary: weatherTitle(ctx, w, date),
            advice: weatherAdvice(ctx, w, date),
            max: w.max,
            min: w.min,
            rainChance: w.rainChance,
            rainFrom: w.rainFrom === null ? null : iso(w.rainFrom),
            rain: w.rain,
            gusts: w.gusts,
          },
          tonight: {
            clouds: clouds ? clouds.replace(/^\S+ /, "") : null,
            planets: [...new Set(planets)],
            showers,
          },
        },
        200,
      );
    },
  );

  api.openapi(
    createRoute({
      method: "get",
      path: "/month",
      summary: "A month at a glance: daylight, the moon and the highlights of each day",
      request: {
        query: z.object({
          month: z
            .string()
            .regex(/^\d{4}-\d{2}$/)
            .optional(),
          ...placeQuery,
        }),
      },
      responses: {
        200: {
          description: "The month",
          content: {
            "application/json": {
              schema: z
                .object({
                  month: z.string(),
                  days: z.array(
                    z.object({
                      date: z.string(),
                      daylight: z.string(),
                      sunrise: z.string().nullable(),
                      sunset: z.string().nullable(),
                      moon: z.string(),
                      lit: z.number(),
                      highlights: z.array(z.string()),
                    }),
                  ),
                })
                .openapi("Month"),
            },
          },
        },
      },
    }),
    async (c) => {
      const q = c.req.valid("query");
      const ctx = await contextFrom(q);
      const first = q.month
        ? Temporal.PlainDate.from(`${q.month}-01`)
        : today(ctx.place.zone).with({ day: 1 });
      const last = first.add({ months: 1 }).subtract({ days: 1 });
      const highlightKinds = new Set<Kind>([
        "phases",
        "seasons",
        "crossquarter",
        "facts",
        "milestones",
        "lunar-eclipse",
        "solar-eclipse",
        "showers",
        "crescent",
        "clocks",
        "align",
      ]);
      const events = feedEvents(ctx, highlightKinds, first, last);
      const days = [];
      for (let d = first; Temporal.PlainDate.compare(d, last) <= 0; d = d.add({ days: 1 })) {
        const sun = sunDay(ctx.place, d);
        const evening = sun.day.end;
        days.push({
          date: d.toString(),
          daylight: duration(sun.daylight),
          sunrise: sun.sunrise === null ? null : clock(sun.sunrise, ctx.place.zone),
          sunset: sun.sunset === null ? null : clock(sun.sunset, ctx.place.zone),
          moon: moonEmoji(evening, ctx.place.lat),
          lit: Math.round(moonLit(evening)),
          highlights: events.filter((e) => e.date.equals(d)).map((e) => e.title),
        });
      }
      return c.json({ month: first.toString().slice(0, 7), days }, 200);
    },
  );

  api.openapi(
    createRoute({
      method: "get",
      path: "/feeds",
      summary: "The configured feeds and how to subscribe to each",
      responses: {
        200: {
          description: "The feeds",
          content: {
            "application/json": {
              schema: z.array(
                z
                  .object({
                    name: z.string(),
                    title: z.string(),
                    kinds: z.array(z.string()),
                    daily: z.array(z.string()),
                    mode: z.string(),
                    url: z.string(),
                    webcal: z.string(),
                    google: z.string(),
                  })
                  .openapi("Feed"),
              ),
            },
          },
        },
      },
    }),
    (c) => c.json(feedLinks(deps, deps.base(c.req.url, c.req.raw.headers)), 200),
  );

  api.doc31("/openapi.json", {
    openapi: "3.1.0",
    // The routes are mounted at /v1: "try it" requests must go there
    servers: [{ url: "/v1" }],
    info: {
      title: "almanac",
      version: "1",
      description: "The sky and the year for one place, as seen with plain eyes.",
    },
    security: [{ bearer: [] }],
  });
  api.openAPIRegistry.registerComponent("securitySchemes", "bearer", { type: "http", scheme: "bearer" });
  return api;
}

/** Each feed's URL, its webcal:// form and Google Calendar's "add by URL" link. */
export function feedLinks(deps: Pick<ApiDeps, "config" | "token">, base: string) {
  return Object.values(deps.config.feeds).map((f) => {
    const url = `${base}/feeds/${feedKey(deps.token, f.name)}/${f.name}.ics`;
    const webcal = url.replace(/^https?:/, "webcal:");
    return {
      name: f.name,
      title: f.title,
      kinds: f.kinds,
      daily: f.daily,
      mode: f.mode,
      url,
      webcal,
      google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
    };
  });
}
