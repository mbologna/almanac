# AGENTS.md: almanac

Calendar feeds and an API for the sky and the year at one place, as seen with plain eyes. User-facing docs: `README.md`; every event kind: `doc/events.md`; running it: `doc/deploy.md`; the plan and the evidence behind its choices: `doc/plan.md`.

## Layout

- `src/sky/`: astronomy for a place, in Unix seconds and degrees. `astro.ts` is the only file that calls Astronomy Engine. `solar-day.ts` assigns crossings to dates (the transit nearest local noon); `sun.ts`, `moon.ts`, `planets.ts`, `eclipses.ts`, `darkness.ts`, `crescent.ts`, `showers.ts`; `instants.ts` reads `tables/instants.json` (DE442 phases, seasons, cross-quarters, lunar eclipse peaks). `visibility.ts` holds every naked-eye threshold, each with its source, cloud thresholds included.
- `src/weather/forecast.ts`: Open-Meteo's cloud forecast, fetched and cached by the server; the only outside call it makes.
- `src/calendar/`: date-level facts: `facts.ts` (sunsets turning, 12 h of daylight, polar periods, meteorological seasons), `milestones.ts`, `clocks.ts`, `progress.ts` (day-of-year-calendar's text).
- `src/model/`: `kinds.ts` (the catalog and its aliases), `bands.ts` (twilight and photo bands), `timeline.ts`, `blocks.ts` (the day's and night's numbers), `events.ts` (`feedEvents` and UIDs) with `events/` holding each family's events, titles and descriptions (`sun.ts`, `sky.ts`, `moon.ts`, `days.ts`, `range.ts`, `daily.ts`, `weather.ts`, and `common.ts` for what they share), `feed.ts`.
- `src/render/`: `texts.ts` (every user-facing string), `symbols.ts` (one meaning per emoji, each written in `SYMBOL_MEANINGS` for the dashboard's Symbols page), `format.ts`, `bar.ts`, `width.ts`, `ical.ts`.
- `src/http/`: `app.ts` (Hono: routes, auth, headers), `api.ts` (`@hono/zod-openapi`), `page.ts` (the dashboard), `settings.ts` (the form: `CALENDARS`, the ready-made calendars, and `applySettings`), `auth.ts`.
- `src/cli.ts`, `src/main.ts` (the entry point), `src/smoke.ts` (the image's smoke test).
- `test/`: `node:test`. `fixtures/` holds reference values: the old projects' recorded events and facts, USNO times, Google's and USNO's phase minutes, the width table, day-of-year-calendar's texts. `sample.ts` builds the feeds the width test measures.
- `tools/`: `gen-instants.py` (the DE442 table, run once), `export-reference.py` (fixtures from the old projects, run once), `fetch-usno.ts`, `measure-widths.ts` (macOS), `research/` (the scripts behind the plan's measurements).

## Conventions

- Conventional Commits, header at most 72 characters. The commit subjects that reach main are the changelog: `feat`/`fix`/`perf`/`revert` release, `refactor`, `test`, `docs`, `ci`, `chore` don't. CI lints every commit with [commitlint-config-mbologna](https://github.com/mbologna/commitlint-config) and rejects `fixup!` commits; pull requests merge with a merge commit.
- Commit with the noreply address `530992+mbologna@users.noreply.github.com`: GitHub refuses pushes carrying the Gmail one.
- `npm run check` must pass: `tsc --noEmit`, ESLint, Prettier, then the tests. Coverage may not drop below the gate in `.github/workflows/ci.yml` (95% of lines).
- TypeScript runs directly on Node 26 (type stripping): import paths end in `.ts`; no enums, namespaces or parameter properties; no JSX. Dates and zones use the built-in `Temporal`.
- Reuse maintained, widely used libraries over new code; check a package's licence, last release and adoption before adding it. Install with `npm install --before=<a week ago> --save-exact`. Runtime dependencies stay few: what only the browser needs (Scalar, Pico) is a dev dependency copied into the image.
- The image: Node 26 Alpine, no package managers, uid 1000, nothing written at run time but the dashboard's settings, to `$ALMANAC_DATA/config.json`. Every push to main that changes it publishes `latest` and `sha-<commit>` to ghcr.io and deploys it by digest to the Cloud Run service `almanac` (project `almanac-gcp`, infra's `terraform/almanac`), served at <https://almanac.michelebologna.net> through the feeds Worker.

## Events and text

- Naked eye only: an object appears only while someone without equipment can see it. The rules are in `src/sky/visibility.ts`.
- Every event opens with a 💡 line on what it changes in practice. Titles use the exact name in plain words: a period is `🏙️ Civil twilight`, and civil dawn and dusk are its moments, first and last light.
- Subscribing to fewer kinds loses no facts: each timed event's timeline covers its half of the day, unsubscribed moments included. A moment on another date shows it.
- Times are rounded to the minute, as Google and USNO round.
- Every data line fits macOS Calendar's popover (274.4 pt of the 15 pt system font). `test/width.test.ts` measures six places, every kind, for a year; a character missing from `test/fixtures/widths.json` fails it, and `node tools/measure-widths.ts` (macOS) measures it.
- Google is the only client that fetches the owner's feeds: it drops alarms and polls every few hours. Feeds carry no alarms; reminders are the calendar app's.

## Versioning

Plain SemVer, per the [versioning standard](https://github.com/mbologna/.github/blob/main/VERSIONING.md): `vX.Y.Z` tags with a GitHub Release each, a changelog of what main already deployed. A tag builds no image.

- Never create, move or delete tags, and never edit a version number to cut a release: auto-release tags from the commit types (`feat` minor; `fix`, `perf`, `revert` patch; `!` or a `BREAKING CHANGE:` footer major).
- Write Conventional Commit subjects; they decide the next version.
- `version` in `package.json` is a placeholder and stays `0.0.0`.
