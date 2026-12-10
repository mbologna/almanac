// The owner's dashboard, rendered on the server with Hono's escaping `html` templates and styled by
// Pico CSS: the feeds with a week's preview and subscribe helpers, a day's timeline as SVG, a
// month at a glance. The only script is /assets/app.js (copy buttons); the strict CSP holds.
import { html, raw } from "hono/html";
import type { HtmlEscapedString } from "hono/utils/html";
import { renderSVG } from "uqr";
import type { Config } from "../config/config.ts";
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
              <li><strong>🌅 almanac</strong></li>
            </ul>
            ${
              nav
                ? html`<ul>
                    <li><a href="/">Feeds</a></li>
                    <li><a href="/day">Day</a></li>
                    <li><a href="/month">Month</a></li>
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
  detail: string;
  mode: string;
  url: string;
  webcal: string;
  google: string;
}

export function feedsPage(config: Config, links: FeedLink[], token: string, now: number): Html {
  const cards = links.map((link) => {
    const feed = config.feeds[link.name]!;
    const preview = feedEventList(config, { ...feed, past: 0, days: 6 }, token, now).slice(0, 40);
    const zone = config.place.zone;
    const alarms = Object.entries(feed.alarms);
    return html`<article>
      <header>
        <h3>${link.title}</h3>
        <p>${link.kinds.map((k) => html`<kbd>${k}</kbd> `)}</p>
      </header>
      <div class="subscribe">
        <div class="qr">${raw(renderSVG(link.webcal, { border: 1 }))}</div>
        <div>
          <p>
            <a role="button" href="${link.google}" target="_blank" rel="noopener noreferrer"
              >Add to Google Calendar</a
            >
            <a role="button" class="secondary" href="${link.webcal}">Subscribe (Apple, Outlook)</a>
          </p>
          <fieldset role="group">
            <input readonly value="${link.url}" aria-label="Feed URL" />
            <button class="outline" data-copy="${link.url}">Copy</button>
          </fieldset>
          ${
            feed.mode === "alerts"
              ? html`<p>
                  <small
                    >An alerts feed: in Google Calendar, set this calendar's notification to "at time of
                    event".</small
                  >
                </p>`
              : alarms.length || feed.dayAlarm
                ? html`<p>
                    <small
                      >Has alarms
                      (${alarms.map(([k, m]) => `${k} ${m} min before`).join(", ")}${feed.dayAlarm ? `, all-day events at ${feed.dayAlarm}` : ""}).
                      Google ignores them: subscribe in Apple Calendar → File → New Calendar Subscription,
                      location iCloud, with Remove Alerts off.</small
                    >
                  </p>`
                : ""
          }
        </div>
      </div>
      <details>
        <summary>The next 7 days</summary>
        ${preview.map(
          (e) =>
            html`<details class="event">
              <summary>
                ${dayName(localDate(e.start, zone))} ${e.shape === "day" ? "" : clock(e.start, zone)}
                ${e.title}
              </summary>
              <pre>${e.description}</pre>
            </details>`,
        )}
      </details>
    </article>`;
  });
  return layout(
    "Feeds",
    html`<hgroup>
        <h2>${config.place.name}</h2>
        <p>${config.place.lat}, ${config.place.lon} · ${config.place.zone} · ${config.sky} sky</p>
      </hgroup>
      ${cards}`,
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

function daySvg(place: Place, date: Temporal.PlainDate, now: number): string {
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
        ? `<text x="${(left + 4).toFixed(1)}" y="${y + 12}">${label}</text>`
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
    rows.push(labelled("planet", w.from, w.to, w.planet));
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

export function dayPage(config: Config, date: Temporal.PlainDate, now: number): Html {
  const place = config.place;
  const sun = sunDay(place, date);
  const lines = [...moments(place, date, "morning"), ...moments(place, date, "evening")];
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
      <figure>${raw(daySvg(place, date, now))}</figure>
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
:root { --sun-day: #f5c542; --sun-civil: #e8a35a; --sun-nautical: #6c7fb8; --sun-astro: #3a4a80; --sun-night: #1c2546;
  --golden: #f0a030; --blue: #4a78c9; --moon: #c9cdd6; --planet: #b48ead; }
svg.day { width: 100%; height: auto; font: 12px system-ui, sans-serif; }
svg.day .sun-day { fill: var(--sun-day); } svg.day .sun-civil { fill: var(--sun-civil); }
svg.day .sun-nautical { fill: var(--sun-nautical); } svg.day .sun-astro { fill: var(--sun-astro); }
svg.day .sun-night { fill: var(--sun-night); } svg.day .golden { fill: var(--golden); } svg.day .blue { fill: var(--blue); }
svg.day .moon { fill: var(--moon); } svg.day .planet { fill: var(--planet); }
svg.day text { fill: #222; } svg.day text.beside { fill: currentColor; } svg.day .hour { fill: currentColor; text-anchor: middle; }
svg.day .tick { stroke: currentColor; stroke-opacity: 0.25; } svg.day .now { stroke: #d33; stroke-width: 2; }
.subscribe { display: flex; gap: 1.5rem; align-items: flex-start; flex-wrap: wrap; }
.subscribe .qr svg { width: 9rem; height: 9rem; background: #fff; padding: 0.3rem; border-radius: 0.4rem; }
.subscribe > div:last-child { flex: 1; min-width: 16rem; }
details.event pre { white-space: pre-wrap; font-size: 0.85rem; }
table.month td { vertical-align: top; min-width: 7rem; }
table.timeline td:first-child { white-space: nowrap; font-variant-numeric: tabular-nums; width: 8rem; }
`;

export const APP_JS = `
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-copy]");
  if (!button) return;
  event.preventDefault();
  navigator.clipboard.writeText(button.dataset.copy).then(() => {
    const label = button.textContent;
    button.textContent = "Copied";
    setTimeout(() => (button.textContent = label), 1500);
  });
});
`;
