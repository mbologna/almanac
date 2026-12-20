// The owner's dashboard, rendered on the server with Hono's escaping `html` templates and styled by
// Pico CSS: the settings (the place and each calendar's kinds) with each calendar's subscribe links
// and a week's preview, a day's timeline as SVG, a month at a glance. The only script is
// /assets/app.js (copy buttons, place search); the strict CSP holds.
import { html, raw } from "hono/html";
import type { HtmlEscapedString } from "hono/utils/html";
import type { Config, FeedConfig } from "../config/config.ts";
import { sightWeather, type Forecast } from "../weather/forecast.ts";
import { planetClass } from "../model/events.ts";
import { MOON_MEANINGS, MOON_PHASES, SYMBOL_MEANINGS, SYMBOLS } from "../render/symbols.ts";
import { KINDS, type Kind } from "../model/kinds.ts";
import { KIND_LABELS, KIND_SYMBOLS } from "../render/texts.ts";
import { KIND_GROUPS, PRESETS } from "./settings.ts";
import { feedEventList } from "../model/feed.ts";
import { MOON_VISIBLE, moments } from "../model/timeline.ts";
import { bar } from "../render/bar.ts";
import { clock, day as dayName, duration, localDate } from "../render/format.ts";
import { Body, position } from "../sky/astro.ts";
import { moonEvents, moonLit } from "../sky/moon.ts";
import { observerOf, type Place } from "../sky/place.ts";
import { planetsTonight } from "../sky/planets.ts";
import { sunDay } from "../sky/sun.ts";
import { band } from "../model/bands.ts";

type Html = HtmlEscapedString | Promise<HtmlEscapedString>;

export function layout(title: string, body: Html, nav = true): Html {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <title>${title} · almanac</title>
        <link rel="stylesheet" href="/assets/pico.min.css" />
        <link rel="stylesheet" href="/assets/app.css" />
        <script src="/assets/app.js" defer></script>
      </head>
      <body>
        <header class="container">
          <nav>
            <ul>
              <li><strong>almanac</strong></li>
            </ul>
            ${
              nav
                ? html`<ul>
                    <li><a href="/">Calendars</a></li>
                    <li><a href="/day">Day</a></li>
                    <li><a href="/month">Month</a></li>
                    <li><a href="/symbols">Symbols</a></li>
                    <li><a href="/docs">API</a></li>
                    <li><a href="/logout">Log out</a></li>
                  </ul>`
                : ""
            }
          </nav>
        </header>
        <main class="container">${body}</main>
      </body>
    </html>`;
}

export function loginPage(failed: boolean): Html {
  return layout(
    "Log in",
    html`<article>
      <h2>Log in</h2>
      <p>This almanac belongs to its owner. Enter the token set in <code>ALMANAC_TOKEN</code>.</p>
      <form method="post" action="/login">
        <input
          type="password"
          name="token"
          placeholder="Token"
          autocomplete="current-password"
          required
          ${failed ? raw('aria-invalid="true"') : ""}
        />
        ${failed ? html`<small>That's not the token.</small>` : ""}
        <button type="submit">Log in</button>
      </form>
    </article>`,
    false,
  );
}

interface FeedLink {
  name: string;
  title: string;
  kinds: string[];
  mode: string;
  url: string;
  webcal: string;
  google: string;
}

export interface SettingsState {
  /** Whether the server can save: ALMANAC_DATA names a directory. */
  writable: boolean;
  /** The configuration document, shown to copy when the server can't save it. */
  raw: unknown;
  saved?: boolean;
  /** The cloud forecast the preview uses. */
  forecast?: Forecast | null;
  error?: string;
}

const ZONES = Intl.supportedValuesOf("timeZone");

/** The sky options, each by what you can see from there. */
const SKY_OPTIONS = [
  ["city", "City", "Only the brightest stars: Orion's belt, the Plough, a few planets."],
  ["suburban", "Suburban", "The main constellations; no Milky Way."],
  ["rural", "Rural", "The Milky Way overhead on moonless nights."],
  ["dark", "Dark", "The Milky Way shows structure; the sky is crowded with stars."],
] as const;

function placeFields(config: Config): Html {
  const p = config.place;
  return html`<article>
    <header><h3>Place</h3></header>
    <fieldset role="group">
      <input
        id="place-search"
        type="search"
        placeholder="Search for a town or an address"
        aria-label="Search"
      />
      <button type="button" class="secondary" data-find>Find</button>
      <button type="button" class="outline" data-locate>My location</button>
    </fieldset>
    <p><small id="place-status" aria-live="polite"></small></p>
    <div class="grid">
      <label>Name <input name="place.name" id="place-name" value="${p.name}" required /></label>
      <label
        >Latitude
        <input
          name="place.lat"
          id="place-lat"
          type="number"
          step="any"
          min="-90"
          max="90"
          value="${p.lat}"
          required
      /></label>
      <label
        >Longitude
        <input
          name="place.lon"
          id="place-lon"
          type="number"
          step="any"
          min="-180"
          max="180"
          value="${p.lon}"
          required
      /></label>
    </div>
    <label
      >Time zone
      <select name="place.tz" id="place-tz">
        <option value="auto">From the coordinates</option>
        ${ZONES.map((z) => html`<option ${z === p.zone ? raw("selected") : ""}>${z}</option>`)}
      </select>
    </label>

    <h4>Your height above the land around you</h4>
    <p>
      <small
        >The sun clears a lower horizon from higher up: every 100 m shows sunrise about 30 s earlier and keeps
        the sun 30 s later. Use 0 at street level in a plain, about 3 m a floor in a building, and on a hill
        its height above the plain below. Hills or mountains in the way are not counted.</small
      >
    </p>
    <div class="grid">
      <label
        >Ground above the land, m
        <input
          name="place.ground"
          id="place-ground"
          type="number"
          min="0"
          max="9000"
          step="1"
          value="${p.elev}"
      /></label>
      <label
        >Floor <input name="place.floor" id="place-floor" type="number" min="0" max="300" step="1" value="0"
      /></label>
      <button type="button" class="outline estimate" data-estimate>Estimate from the terrain</button>
    </div>
    <p><small id="ground-status" aria-live="polite"></small></p>

    <h4>Your sky</h4>
    <p>
      <small
        >How dark your sky gets decides which meteor showers are worth going out for.
        <a id="sky-map" href="https://www.lightpollutionmap.info/" target="_blank" rel="noopener noreferrer"
          >Check your place on a light-pollution map</a
        >.</small
      >
    </p>
    <fieldset class="sky">
      ${SKY_OPTIONS.map(
        ([v, name, what]) =>
          html`<label
            ><input type="radio" name="sky" value="${v}" ${v === config.sky ? raw("checked") : ""} />
            <strong>${name}</strong>: ${what}</label
          >`,
      )}
    </fieldset>

    <h4>Weather</h4>
    <label
      ><input type="checkbox" name="weather" value="1" ${config.weather ? raw("checked") : ""} /> Leave out
      what clouds will hide</label
    >
    <p>
      <small
        >Over the next three days, planets, meteor showers, the crescent, moonless hours and golden and blue
        hour drop out of the calendars when Open-Meteo's cloud forecast says you won't see them; the rest say
        when the clear spells are. Further ahead they show as visible if the sky is clear. Eclipses and the
        moon stay, with the forecast. The server sends your coordinates to Open-Meteo.</small
      >
    </p>
  </article>`;
}

/** Each kind's choice: "event" its own calendar events, "daily" a line in the date's all-day event. */
type SymbolKey = keyof typeof SYMBOLS;

/** The Symbols page's sections, in SYMBOLS' order. */
export const SYMBOL_GROUPS: [string, SymbolKey[]][] = [
  ["In every event", ["practical", "safety", "about", "forecast", "own", "hours"]],
  [
    "Sun and twilight",
    ["sunrise", "noon", "sunset", "daylight", "night", "civil", "nautical", "astro", "dark", "moonless"],
  ],
  ["Light for photos", ["golden", "blue"]],
  ["Far north and south", ["midnightSun", "polarNight"]],
  ["Moon", ["moonrise", "moonset", "moonUp", "crescent", "lunarEclipse"]],
  ["Night sky", ["planet", "meteor", "solarEclipse"]],
  [
    "Weather",
    ["clear", "mostlyClear", "partlyCloudy", "cloud", "fog", "drizzle", "rain", "showers", "thunder", "snow"],
  ],
  [
    "Year",
    [
      "spring",
      "summer",
      "autumn",
      "winter",
      "meteorological",
      "crossQuarter",
      "earth",
      "align",
      "clock",
      "balance",
      "rising",
      "falling",
    ],
  ],
  ["Bars", ["light", "darkCell", "progress", "done", "now", "left"]],
];

/** Every symbol in titles, descriptions and pages, with the one thing it means. */
export function symbolsPage(): Html {
  const row = (emoji: string, meaning: string) =>
    html`<tr>
      <td class="symbol">${emoji}</td>
      <td>${meaning}</td>
    </tr>`;
  return layout(
    "Symbols",
    html`<hgroup>
        <h1>Symbols</h1>
        <p>Each symbol in event titles, descriptions and these pages means one thing, and nothing else.</p>
      </hgroup>
      <div class="grid symbols">
        ${SYMBOL_GROUPS.map(
          ([group, keys]) =>
            html`<article>
              <header><strong>${group}</strong></header>
              <table>
                ${keys.map((k) => row(SYMBOLS[k], SYMBOL_MEANINGS[k]))}
              </table>
            </article>`,
        )}
        <article>
          <header><strong>The moon's look</strong></header>
          <table>
            ${MOON_PHASES.map((phase) => row(phase, MOON_MEANINGS[phase]))}
          </table>
          <footer>
            <small>Mirrored south of the equator, where the moon is lit from the other side.</small>
          </footer>
        </article>
      </div>`,
  );
}

const CHOICES = [
  ["off", "Off"],
  ["event", "Own event"],
  ["daily", "In the daily event"],
  ["both", "Both"],
] as const;

function kindTable(name: string, feed: FeedConfig): Html {
  const own = new Set(feed.kinds);
  const daily = new Set(feed.daily);
  const choice = (k: Kind) =>
    own.has(k) && daily.has(k) ? "both" : own.has(k) ? "event" : daily.has(k) ? "daily" : "off";
  return html`<details>
    <summary>Events: ${feed.kinds.length} of their own, ${feed.daily.length} in the daily event</summary>
    <p>
      <small
        ><strong>Own event</strong>: a calendar event of its own, at its time.
        <strong>In the daily event</strong>: a line in one all-day event per date that sums the day up.
        <strong>Both</strong>: its own event, and also listed and marked 👉 in the daily event. With
        everything off, the calendar gets one all-day event a day with everything.</small
      >
    </p>
    <div class="overflow-auto">
      <table class="kinds">
        ${KIND_GROUPS.map(
          ([group, kinds]) =>
            html`<tbody>
              <tr>
                <th colspan="3">${group}</th>
              </tr>
              ${kinds.map(
                (k) =>
                  html`<tr>
                    <td class="symbol" aria-hidden="true">${KIND_SYMBOLS[k]}</td>
                    <td>${KIND_LABELS[k]}</td>
                    <td>
                      <select name="feed.${name}.kind.${k}" aria-label="${KIND_LABELS[k]}">
                        ${CHOICES.filter(([v]) => KINDS[k] !== "day" || v === "off" || v === "event").map(
                          ([v, label]) =>
                            html`<option value="${v}" ${v === choice(k) ? raw("selected") : ""}>
                              ${KINDS[k] === "day" && v === "event" ? "All-day event" : label}
                            </option>`,
                        )}
                      </select>
                    </td>
                  </tr>`,
              )}
            </tbody>`,
        )}
      </table>
    </div>
  </details>`;
}

const SHAPES = { instant: "moment", period: "period", day: "all day" } as const;

/** The next week as a calendar's schedule view: dates, all-day events first, each event's type and
 * its description as calendars show it, in a box as wide as macOS Calendar's popover. */
function preview(
  config: Config,
  feed: FeedConfig,
  token: string,
  now: number,
  forecast: Forecast | null | undefined,
): Html {
  const zone = config.place.zone;
  const events = feedEventList(config, { ...feed, past: 0, days: 6 }, token, now, forecast);
  const byDate = new Map<string, typeof events>();
  for (const e of events) {
    const d = (e.shape === "day" ? e.date : localDate(e.start, zone)).toString();
    byDate.set(d, [...(byDate.get(d) ?? []), e]);
  }
  return html`<details class="preview">
    <summary>Preview: the next 7 days</summary>
    <p><button type="button" class="outline secondary" data-expand>Show all descriptions</button></p>
    ${[...byDate].map(
      ([d, list]) =>
        html`<h5>${dayName(Temporal.PlainDate.from(d))}</h5>
          ${list
            .sort((a, b) => Number(b.shape === "day") - Number(a.shape === "day") || a.start - b.start)
            .map(
              (e) =>
                html`<details class="event">
                  <summary>
                    <span class="when"
                      >${
                        e.shape === "day"
                          ? "all day"
                          : `${clock(e.start, zone)}${e.end === null ? "" : `–${clock(e.end, zone)}`}`
                      }</span
                    >
                    <span class="what">${e.title}</span>
                    <span class="badges"
                      ><mark>${e.kind === "daily" ? "Daily summary" : KIND_LABELS[e.kind]}</mark>
                      <mark class="shape">${SHAPES[e.shape]}</mark></span
                    >
                  </summary>
                  <pre class="popover">${e.description}</pre>
                </details>`,
            )}`,
    )}
  </details>`;
}

export function feedsPage(
  config: Config,
  links: FeedLink[],
  token: string,
  now: number,
  state: SettingsState,
): Html {
  const cards = links.map((link) => {
    const feed = config.feeds[link.name]!;
    const alarms = Object.entries(feed.alarms);
    return html`<article>
      <header>
        <label
          >Calendar name
          <input name="feed.${link.name}.title" value="${link.title}" />
        </label>
      </header>
      <label
        >Subscription URL: add it in your calendar app as a calendar "from URL"
        <fieldset role="group">
          <input readonly value="${link.url}" aria-label="Subscription URL" />
          <button type="button" class="outline" data-copy="${link.url}">Copy</button>
        </fieldset>
      </label>
      ${
        feed.mode === "alerts"
          ? html`<p>
              <small
                >An alerts feed (${Object.keys(feed.alerts).join(", ")}): in Google Calendar, set this
                calendar's notification to "at time of event". Its reminders are set in the
                configuration.</small
              >
            </p>`
          : html`${kindTable(link.name, feed)}${
              alarms.length || feed.dayAlarm
                ? html`<p>
                    <small
                      >Has alarms
                      (${alarms.map(([k, m]) => `${k} ${m} min before`).join(", ")}${feed.dayAlarm ? `, all-day events at ${feed.dayAlarm}` : ""}).
                      Google ignores them: subscribe in Apple Calendar → File → New Calendar Subscription,
                      location iCloud, with Remove Alerts off.</small
                    >
                  </p>`
                : ""
            }`
      }
      ${preview(config, feed, token, now, state.forecast)}
      <footer>
        <label class="remove"
          ><input type="checkbox" name="feed.${link.name}.remove" value="1" data-remove /> Remove this
          calendar when I save</label
        >
        <small
          >Its URL stops working. Calendar apps keep showing the last copy until you unsubscribe there.</small
        >
      </footer>
    </article>`;
  });
  return layout(
    "Calendars",
    html`<hgroup>
        <h2>${config.place.name}</h2>
        <p>${config.place.lat}, ${config.place.lon} · ${config.place.zone} · ${config.sky} sky</p>
      </hgroup>
      ${
        state.saved
          ? html`<p class="notice" role="status">
              Saved. The calendar URLs stay the same; Google picks up the change at its next refresh, within
              hours.
            </p>`
          : ""
      }
      ${state.error ? html`<p class="error" role="alert">${state.error}</p>` : ""}
      <form method="post" action="/settings" data-settings>
        <fieldset ${state.writable ? "" : raw("disabled")}>
          ${placeFields(config)}
          <div class="calendars-head">
            <h3>Calendars</h3>
            <details class="new">
              <summary role="button" class="outline">+ New calendar</summary>
              <article>
                <p>
                  <small
                    >Creates a new subscription URL with its own events. It appears in the list after you
                    save, where you can change its events.</small
                  >
                </p>
                <div class="grid">
                  <label
                    >Short name, for its URL
                    <input name="new.name" pattern="[a-z0-9]([a-z0-9]|-){0,30}" placeholder="e.g. planets" />
                  </label>
                  <label>Calendar name <input name="new.title" placeholder="Almanac · Planets" /></label>
                  <label
                    >Starts with
                    <select name="new.preset">
                      ${Object.entries(PRESETS).map(([k, p]) => html`<option value="${k}">${p.label}</option>`)}
                    </select>
                  </label>
                </div>
              </article>
            </details>
          </div>
          ${cards}
          <div class="savebar"><button type="submit">Save</button></div>
        </fieldset>
      </form>
      ${
        state.writable
          ? ""
          : html`<article>
              <p>
                This server can't save settings: set <code>ALMANAC_DATA</code> to a writable directory. Until
                then the configuration comes from <code>ALMANAC_CONFIG</code>:
              </p>
              <pre>${JSON.stringify(state.raw, null, 2)}</pre>
            </article>`
      }`,
  );
}

// ---------------------------------------------------------------------------------------------
// Day view: the date as a 24-hour SVG band, coloured by the sun's height, with the moon and planets

const W = 960;
const ROW = 22;

function sunClass(altitude: number): string {
  if (altitude > -0.833) return "sun-day";
  if (altitude > -6) return "sun-civil";
  if (altitude > -12) return "sun-nautical";
  if (altitude > -18) return "sun-astro";
  return "sun-night";
}

function daySvg(place: Place, date: Temporal.PlainDate, now: number, forecast?: Forecast | null): string {
  const start = date.toZonedDateTime({ timeZone: place.zone }).epochMilliseconds / 1000;
  const end = date.add({ days: 1 }).toZonedDateTime({ timeZone: place.zone }).epochMilliseconds / 1000;
  const x = (t: number) => (((Math.min(Math.max(t, start), end) - start) / (end - start)) * W).toFixed(1);
  const o = observerOf(place);
  const parts: string[] = [];
  // The sun's band, a sample every 5 minutes, merged into runs of the same colour
  let runStart = start;
  let runClass = sunClass(position(Body.Sun, o, start, null).altitude);
  for (let t = start + 300; t <= end; t += 300) {
    const cls = t >= end ? "" : sunClass(position(Body.Sun, o, t, null).altitude);
    if (cls !== runClass) {
      parts.push(
        `<rect class="${runClass}" x="${x(runStart)}" y="0" width="${(+x(t) - +x(runStart)).toFixed(1)}" height="${ROW * 2}"/>`,
      );
      runStart = t;
      runClass = cls;
    }
  }
  // A thin frame, so the day's yellow doesn't run into a white page
  parts.push(`<rect class="frame" x="0.5" y="0.5" width="${W - 1}" height="${ROW * 2 - 1}"/>`);
  const rows: string[] = [];
  let y = ROW * 2 + 6;
  // Golden and blue hours
  const sun = sunDay(place, date);
  for (const kind of ["blue-morning", "golden-morning", "golden-evening", "blue-evening"] as const) {
    const s = band(place, sun, kind);
    if (s)
      rows.push(
        `<rect class="${kind.startsWith("golden") ? "golden" : "blue"}" x="${x(s.from)}" y="${y}" width="${(+x(s.to) - +x(s.from)).toFixed(1)}" height="8"/>`,
      );
  }
  y += 14;
  // A labelled bar, the label only where it fits
  // A labelled bar: the label inside when it fits, else beside the bar where there's room
  const labelled = (cls: string, from: number, to: number, label: string) => {
    const left = +x(from);
    const right = +x(to);
    const room = label.length * 7 + 8;
    const text =
      right - left >= room
        ? `<text ${cls === "planet" ? 'class="on-planet" ' : ""}x="${(left + 4).toFixed(1)}" y="${y + 12}">${label}</text>`
        : left >= room
          ? `<text class="beside" x="${(left - 4).toFixed(1)}" y="${y + 12}" text-anchor="end">${label}</text>`
          : `<text class="beside" x="${(right + 4).toFixed(1)}" y="${y + 12}">${label}</text>`;
    return `<rect class="${cls}" x="${left.toFixed(1)}" y="${y}" width="${(right - left).toFixed(1)}" height="${ROW - 6}" rx="4"/>${text}`;
  };
  // The moon while up, if it's lit enough to see
  const events = moonEvents(place, start - 86400, end + 86400);
  let rise: number | null = events[0]?.kind === "set" ? start - 86400 : null;
  const spans: [number, number][] = [];
  for (const e of events) {
    if (e.kind === "rise") rise = e.at;
    else if (rise !== null) {
      spans.push([rise, e.at]);
      rise = null;
    }
  }
  if (rise !== null) spans.push([rise, end + 86400]);
  for (const [from, to] of spans) {
    if (to <= start || from >= end) continue;
    const lit = moonLit(Math.min(Math.max((from + to) / 2, start), end));
    if (lit >= MOON_VISIBLE) rows.push(labelled("moon", from, to, `Moon ${Math.round(lit)}%`));
  }
  y += ROW;
  // Planets visible tonight and this morning
  for (const w of [...planetsTonight(place, date.subtract({ days: 1 })), ...planetsTonight(place, date)]) {
    if (w.to < start || w.from > end) continue;
    const cls = planetClass(w.magnitude);
    const hidden = sightWeather(forecast, cls, w.from, w.to).state === "hidden";
    rows.push(labelled("planet", w.from, w.to, hidden ? `${w.planet} ${SYMBOLS.cloud}` : w.planet));
    y += ROW;
  }
  // The cloud forecast: an hour's cell as grey as the sky is cloudy, where it reaches
  const hours = (forecast?.hours ?? []).filter((h) => h.at + 1800 > start && h.at - 1800 < end);
  if (hours.length) {
    for (const h of hours)
      rows.push(
        `<rect class="cloud" x="${x(h.at - 1800)}" y="${y}" width="${(+x(h.at + 1800) - +x(h.at - 1800)).toFixed(1)}" height="${ROW - 6}" fill-opacity="${(h.total / 100).toFixed(2)}"><title>${h.total}% cloud</title></rect>`,
      );
    rows.push(`<text class="beside" x="4" y="${y + 12}">Cloud</text>`);
    y += ROW;
  }
  // Hours, every 3
  const ticks: string[] = [];
  for (let h = 0; h <= 24; h += 3) {
    const t = start + h * 3600;
    ticks.push(
      `<line class="tick" x1="${x(t)}" x2="${x(t)}" y1="0" y2="${y}"/><text class="hour" x="${x(t)}" y="${y + 14}">${String(h % 24).padStart(2, "0")}</text>`,
    );
  }
  const marker =
    now >= start && now < end ? `<line class="now" x1="${x(now)}" x2="${x(now)}" y1="0" y2="${y}"/>` : "";
  return `<svg class="day" viewBox="0 0 ${W} ${y + 20}" role="img" aria-label="The day's light, moon and planets">${parts.join("")}${rows.join("")}${ticks.join("")}${marker}</svg>`;
}

export function dayPage(
  config: Config,
  date: Temporal.PlainDate,
  now: number,
  forecast?: Forecast | null,
): Html {
  const place = config.place;
  const sun = sunDay(place, date);
  const lines = [...moments(place, date, "morning", forecast), ...moments(place, date, "evening", forecast)];
  const prev = date.subtract({ days: 1 });
  const next = date.add({ days: 1 });
  return layout(
    dayName(date),
    html`<hgroup>
        <h2>${dayName(date)} ${date.year}</h2>
        <p>${place.name} · ${duration(sun.daylight)} of daylight · ${bar(place, date).cells}</p>
      </hgroup>
      <nav>
        <ul>
          <li><a href="/day?date=${prev}">← ${dayName(prev)}</a></li>
        </ul>
        <ul>
          <li><a href="/day?date=${next}">${dayName(next)} →</a></li>
        </ul>
      </nav>
      <figure>${raw(daySvg(place, date, now, forecast))}</figure>
      <table class="timeline">
        <tbody>
          ${lines.map((m, i) => {
            // A moment past midnight starts the next date's rows, as in the feeds
            const d = localDate(m.at, place.zone);
            const before = i ? localDate(lines[i - 1]!.at, place.zone) : date;
            const next =
              !m.ongoing &&
              Temporal.PlainDate.compare(d, before) > 0 &&
              Temporal.PlainDate.compare(d, date) > 0;
            return html`${
                next
                  ? html`<tr>
                      <th colspan="2">${dayName(d)}</th>
                    </tr>`
                  : ""
              }
              <tr>
                <td>
                  ${m.ongoing ? "" : clock(m.at, place.zone)}${m.end !== undefined ? `–${clock(m.end, place.zone)}` : ""}
                </td>
                <td>${m.text}</td>
              </tr>`;
          })}
        </tbody>
      </table>`,
  );
}

export interface MonthDay {
  date: string;
  daylight: string;
  sunrise: string | null;
  sunset: string | null;
  moon: string;
  lit: number;
  highlights: string[];
}

export function monthPage(place: Place, days: MonthDay[]): Html {
  const first = Temporal.PlainDate.from(days[0]!.date);
  const blanks = first.dayOfWeek - 1;
  const cells = [...Array<null>(blanks).fill(null), ...days];
  const weeks: (MonthDay | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const prev = first.subtract({ months: 1 }).toString().slice(0, 7);
  const next = first.add({ months: 1 }).toString().slice(0, 7);
  const name = first.toLocaleString("en-GB", { month: "long", year: "numeric" });
  return layout(
    name,
    html`<hgroup>
        <h2>${name}</h2>
        <p>${place.name}</p>
      </hgroup>
      <nav>
        <ul>
          <li><a href="/month?month=${prev}">← ${prev}</a></li>
        </ul>
        <ul>
          <li><a href="/month?month=${next}">${next} →</a></li>
        </ul>
      </nav>
      <div class="overflow-auto">
        <table class="month">
          <thead>
            <tr>
              ${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => html`<th>${d}</th>`)}
            </tr>
          </thead>
          <tbody>
            ${weeks.map(
              (week) =>
                html`<tr>
                  ${week.map((d) =>
                    d
                      ? html`<td>
                          <a href="/day?date=${d.date}"><strong>${+d.date.slice(8)}</strong></a>
                          <span title="${d.lit}% lit">${d.moon}</span>
                          <br /><small>${d.daylight}</small>
                          ${d.highlights.map((h) => html`<br /><small>${h}</small>`)}
                        </td>`
                      : html`<td></td>`,
                  )}
                </tr>`,
            )}
          </tbody>
        </table>
      </div>`,
  );
}

export const APP_CSS = `
/* Checked with the dataviz validator (2026-12-18): rows in their order (golden, blue, moon, planet,
   cloud) clear the colour-blind and normal-vision separation floors on both themes; moon and golden
   sit under 3:1 on white, so their bars are labelled and the timeline lists them. Moon and cloud
   are neutral on purpose. */
:root { --sun-day: #f5c542; --sun-civil: #e8a35a; --sun-nautical: #6c7fb8; --sun-astro: #3a4a80; --sun-night: #1c2546;
  --golden: #d98a00; --blue: #4a78c9; --moon: #939aa4; --planet: #a65a17; --cloud: #565d6b; }
@media (prefers-color-scheme: dark) { :root { --golden: #f0a030; --moon: #c9cdd6; --cloud: #7b8291; } }
svg.day { width: 100%; height: auto; font: 12px system-ui, sans-serif; }
svg.day .sun-day { fill: var(--sun-day); } svg.day .sun-civil { fill: var(--sun-civil); }
svg.day .sun-nautical { fill: var(--sun-nautical); } svg.day .sun-astro { fill: var(--sun-astro); }
svg.day .sun-night { fill: var(--sun-night); } svg.day .golden { fill: var(--golden); } svg.day .blue { fill: var(--blue); }
svg.day .moon { fill: var(--moon); } svg.day .planet { fill: var(--planet); } svg.day .cloud { fill: var(--cloud); stroke: currentColor; stroke-opacity: 0.15; }
svg.day .frame { fill: none; stroke: currentColor; stroke-opacity: 0.3; } svg.day text.on-planet { fill: #fff; }
svg.day text { fill: #222; } svg.day text.beside { fill: currentColor; } svg.day .hour { fill: currentColor; text-anchor: middle; }
svg.day .tick { stroke: currentColor; stroke-opacity: 0.25; } svg.day .now { stroke: #d33; stroke-width: 2; }
table.kinds td:last-child { width: 14rem; } table.kinds select { margin: 0; padding-block: 0.3rem; }
table.kinds tbody th { padding-top: 1rem; }
body > header nav { flex-wrap: wrap; } body > header nav ul { flex-wrap: wrap; } body > header nav a { white-space: nowrap; }
.symbol { white-space: nowrap; } table.kinds td.symbol { width: 6rem; padding-inline-end: 0; }
.grid.symbols { grid-template-columns: repeat(auto-fill, minmax(19rem, 1fr)); align-items: start; }
.symbols article { margin: 0; } .symbols table { margin: 0; }
.symbols td.symbol { width: 2.5rem; font-size: 1.3rem; text-align: center; }
fieldset.sky label { margin-bottom: 0.4rem; }
button.estimate { align-self: end; }
.calendars-head { display: flex; align-items: baseline; gap: 1rem; flex-wrap: wrap; }
.calendars-head details.new { flex: 1; } .calendars-head summary[role=button] { width: auto; display: inline-block; }
details.preview h5 { margin: 1rem 0 0.3rem; }
details.event { margin: 0; border-bottom: 1px solid var(--pico-muted-border-color); }
details.event summary { display: flex; gap: 0.75rem; align-items: baseline; flex-wrap: wrap; padding: 0.3rem 0; }
details.event .when { font-variant-numeric: tabular-nums; min-width: 7.5rem; color: var(--pico-muted-color); }
details.event .what { flex: 1; min-width: 12rem; }
details.event mark { font-size: 0.75rem; padding: 0.05rem 0.4rem; border-radius: 0.3rem; }
details.event mark.shape { background: var(--pico-muted-border-color); color: inherit; }
pre.popover { white-space: pre-wrap; width: 366px; max-width: 100%; font: 15px -apple-system, system-ui, sans-serif;
  padding: 0.75rem; border-radius: 0.6rem; }
article footer small { display: block; }
.notice { padding: 0.75rem 1rem; border-left: 4px solid var(--pico-primary); }
.error { padding: 0.75rem 1rem; border-left: 4px solid var(--pico-del-color); white-space: pre-wrap; }
.savebar { position: sticky; bottom: 0; z-index: 1; padding: 0.75rem 0; background: var(--pico-background-color);
  border-top: 1px solid var(--pico-muted-border-color); }
.savebar button { width: auto; margin: 0; padding-inline: 3rem; }
table.month td { vertical-align: top; min-width: 7rem; }
table.timeline td:first-child { white-space: nowrap; font-variant-numeric: tabular-nums; width: 8rem; }
`;

// Copy buttons, the place search, the browser's location, the terrain estimate and the preview.
// Addresses go from the browser to OpenStreetMap's Nominatim
// (https://operations.osmfoundation.org/policies/nominatim/) and heights to Open-Meteo's elevation
// API (https://open-meteo.com/en/docs/elevation-api), the only outside services the page talks to;
// the server finds the time zone from the coordinates when it saves.
export const NOMINATIM = "https://nominatim.openstreetmap.org/";
export const OPEN_METEO = "https://api.open-meteo.com/";

export const APP_JS = `
const $ = (id) => document.getElementById(id);
const say = (id, text) => ($(id).textContent = text);
async function nominatim(endpoint, params) {
  const response = await fetch("${NOMINATIM}" + endpoint + "?" + new URLSearchParams({ ...params, format: "json" }));
  if (!response.ok) throw new Error("Nominatim answered " + response.status);
  return response.json();
}
function skyMap() {
  const lat = $("place-lat").value;
  const lon = $("place-lon").value;
  if (lat && lon) $("sky-map").href = "https://www.lightpollutionmap.info/#zoom=10&lat=" + lat + "&lon=" + lon;
}
// Coordinates as precise as their source: Nominatim's as given, the browser's to 6 decimals (0.1 m)
function setPlace(lat, lon, name) {
  $("place-lat").value = lat;
  $("place-lon").value = lon;
  if (name) $("place-name").value = name;
  $("place-tz").value = "auto";
  skyMap();
}
async function find() {
  const q = $("place-search").value.trim();
  if (!q) return say("place-status", "Type a town or an address first.");
  say("place-status", "Searching…");
  try {
    const [place] = await nominatim("search", { q, limit: 1 });
    if (!place) return say("place-status", "Nothing found for " + q + ".");
    setPlace(place.lat, place.lon, place.name || place.display_name.split(",")[0]);
    say("place-status", "Found " + place.display_name + ". Save to use it.");
  } catch (e) {
    say("place-status", "The search failed: " + e.message);
  }
}
function locate() {
  if (!navigator.geolocation) return say("place-status", "This browser can't tell its location.");
  say("place-status", "Asking the browser for its most precise location…");
  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const { latitude, longitude, accuracy } = position.coords;
      setPlace(latitude.toFixed(6), longitude.toFixed(6));
      try {
        const a = (await nominatim("reverse", { lat: latitude, lon: longitude, zoom: 10 })).address || {};
        const name = a.city || a.town || a.village || a.municipality;
        if (name) $("place-name").value = name;
      } catch {}
      say("place-status", "Location found, to within " + Math.round(accuracy) + " m. Save to use it.");
    },
    (error) => say("place-status", "No location: " + error.message),
    { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
  );
}
// A point km away on a bearing, on a sphere
function away(lat, lon, km, bearing) {
  const r = Math.PI / 180, d = km / 6371, b = bearing * r, p1 = lat * r;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
  const l2 = lon * r + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return [p2 / r, l2 / r];
}
// The ground's height above the land to the east and west, where the sun rises and sets: the place
// against the median of 18 points 5, 15 and 30 km away
async function estimate() {
  const lat = +$("place-lat").value;
  const lon = +$("place-lon").value;
  if (!$("place-lat").value || !$("place-lon").value) return say("ground-status", "Set the place first.");
  say("ground-status", "Asking Open-Meteo for the terrain…");
  const points = [[lat, lon]];
  for (const km of [5, 15, 30]) for (const b of [60, 90, 120, 240, 270, 300]) points.push(away(lat, lon, km, b));
  try {
    const query = new URLSearchParams({
      latitude: points.map((p) => p[0].toFixed(5)).join(","),
      longitude: points.map((p) => p[1].toFixed(5)).join(","),
    });
    const response = await fetch("${OPEN_METEO}v1/elevation?" + query);
    if (!response.ok) throw new Error("Open-Meteo answered " + response.status);
    const [ground, ...around] = (await response.json()).elevation;
    around.sort((a, b) => a - b);
    const land = around[Math.floor(around.length / 2)];
    const above = Math.max(0, Math.round(ground - land));
    $("place-ground").value = above;
    say("ground-status", "Ground " + Math.round(ground) + " m above sea level, the land to the east and west about " +
      Math.round(land) + " m: " + above + " m above it. Add your floor, then save.");
  } catch (e) {
    say("ground-status", "The estimate failed: " + e.message);
  }
}
document.addEventListener("click", (event) => {
  if (event.target.closest("[data-find]")) return find();
  if (event.target.closest("[data-locate]")) return locate();
  if (event.target.closest("[data-estimate]")) return estimate();
  const expand = event.target.closest("[data-expand]");
  if (expand) {
    const all = expand.closest("details.preview").querySelectorAll("details.event");
    const open = expand.dataset.open !== "1";
    all.forEach((d) => (d.open = open));
    expand.dataset.open = open ? "1" : "0";
    expand.textContent = open ? "Hide all descriptions" : "Show all descriptions";
    return;
  }
  const button = event.target.closest("[data-copy]");
  if (!button) return;
  event.preventDefault();
  navigator.clipboard.writeText(button.dataset.copy).then(() => {
    const label = button.textContent;
    button.textContent = "Copied";
    setTimeout(() => (button.textContent = label), 1500);
  });
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.id === "place-search") {
    event.preventDefault();
    find();
  }
});
document.addEventListener("input", (event) => {
  if (event.target.id === "place-lat" || event.target.id === "place-lon") skyMap();
});
document.addEventListener("submit", (event) => {
  const removed = event.target.querySelectorAll("[data-remove]:checked").length;
  if (removed && !confirm("Remove " + removed + (removed > 1 ? " calendars" : " calendar") +
      "? Their URLs stop working, and calendar apps keep the last copy until you unsubscribe there."))
    event.preventDefault();
});
document.addEventListener("DOMContentLoaded", () => $("sky-map") && skyMap());
`;
