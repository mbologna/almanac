# almanac

[![CI](https://github.com/mbologna/almanac/actions/workflows/ci.yml/badge.svg)](https://github.com/mbologna/almanac/actions/workflows/ci.yml)
[![coverage gate](https://img.shields.io/badge/coverage%20gate-%E2%89%A595%25-brightgreen)](.github/workflows/ci.yml)
[![release](https://img.shields.io/github/v/release/mbologna/almanac?sort=semver)](https://github.com/mbologna/almanac/releases)
[![Node](https://img.shields.io/badge/node-%E2%89%A526-blue?logo=node.js&logoColor=white)](package.json)
[![image](https://img.shields.io/badge/image-ghcr.io%2Fmbologna%2Falmanac-blue?logo=docker&logoColor=white)](https://github.com/mbologna/almanac/pkgs/container/almanac)

Calendar feeds and an API for the sky and the year at one place: sunrise, twilight, the moon, planets, eclipses, meteor showers, the seasons and progress through the year. Everything it lists can be seen with plain eyes. Over the next three days that includes the weather: sights the cloud forecast says you won't see drop out. A `weather` calendar adds the daily forecast for the next seven days, with what it means for your day. Every event says what it means in practice ("Last light 17:12: after it you need a torch").

Each deployment belongs to one owner. You run your own, set your place once, and subscribe to as many named feeds as you like in Google Calendar, Apple Calendar or Outlook.

## What a feed holds

Every event is an instant (sunrise at 07:49), a period (evening civil twilight, 16:37–17:11) or a day (the first sunset after 17:00). A timed event carries the timeline of its half of the day, including kinds you didn't subscribe to: a morning event lists the planets still up, the twilights, golden hour, sunrise, noon and the day's length; an evening event lists the night through to the end of the dark sky, with moments after midnight under the next date. The event nearest sunrise or sunset adds the day's or the night's numbers, and every event ends with what it is and what it's good for.

```
💡 Last light 17:11: after it you need a torch, and lights on bikes and cars.
📊 Tue 8 Dec
🟦🟦🟦🟦🟨🟨🟨🟨🟦🟦🟦🟦
15:48–16:58 ✨ Golden hour
  Warm, low light, long shadows
16:37 🌇 Sunset WSW 237°
👉 16:37 🏙️ Civil twilight
16:58–17:11 💠 Blue hour
  Deep, even blue sky
17:11–17:49 ⚓ Nautical twilight
  Horizon fades, more stars appear
17:11–00:49 🪐 Saturn, S
17:49–18:25 🔭 Astronomical twilight
  The last glow fades to full dark
18:25–06:02 🌌 Dark sky, no moon
22:43 🪐 Jupiter, S
23:48 🪐 Mars, S
Wed 9 Dec
01:52 🌑 New Moon, not visible
04:31 🪐 Venus, SSE
🌉 15h 13m night (63%)
1m 05s longer than last night
Year: 8h 18m –––––––––● 15h 20m
Longest Dec 21, in 13 days: +6m 52s
As long as the night of Jan 3
No moon in the dark hours: the night gets fully dark.

ℹ️ Civil twilight is the sun between the horizon and 6° below it. In the evening it runs from sunset to last light, when lamps become necessary and the first bright planets show. Good for evening walks.
```

The 📊 bar is the date in 2-hour cells: 🟨 daylight, the moon's phase where moonlight fills the night, 🟦 where the night is dark. [doc/events.md](doc/events.md) lists every kind of event and what its description holds.

## Accuracy

Rise, set and twilight times come from [Astronomy Engine](https://github.com/cosinekitty/astronomy). Against the JPL DE442 ephemeris they agree within 2 seconds below 60° of latitude and within a minute on polar grazing days (291,868 event times at 46 places, measured on 2026-12-10). Moon phases, equinoxes, solstices and lunar eclipse peaks come from a table generated once from DE442: Astronomy Engine puts phases about 35 seconds late. The tests check the results against the US Naval Observatory for 191 place-dates and against Google's "Phases of the Moon" calendar, whose minute almanac matches for 135 of 148 phases. All times are rounded to the minute.

## Running it

almanac reads one secret and one JSON document from the environment:

```sh
docker run -p 8080:8080 \
  -e ALMANAC_TOKEN="$(openssl rand -base64 24)" \
  -e ALMANAC_CONFIG='{"place":{"name":"Bergamo","lat":45.69,"lon":9.67,"tz":"Europe/Rome"}}' \
  ghcr.io/mbologna/almanac
```

Open <http://localhost:8080> and log in with the token. The dashboard offers ready-made calendars (Sun, Moon, Night sky, Year, Weather, Photo light and Day in brief), each switched on or off, with Add to Google and Add to Apple buttons; under Customise you pick each kind, and you can add calendars of your own. It also sets the place; to keep its changes, give it a directory in `ALMANAC_DATA`. Feed URLs carry a key derived from the token, not the token itself, so a feed URL stored in a calendar opens nothing else. [doc/deploy.md](doc/deploy.md) covers the configuration, Cloud Run and alarms.

A configuration with named feeds:

```json
{
  "place": { "name": "Bergamo", "lat": 45.69, "lon": 9.67, "tz": "Europe/Rome" },
  "sky": "suburban",
  "feeds": {
    "sun": { "title": "Almanac · Sun", "events": ["sunrise", "sunset", "civil-dawn", "civil-dusk"] },
    "moon": { "title": "Almanac · Moon", "events": ["phases", "lunar-eclipse", "moonup", "crescent"] },
    "sky": { "title": "Almanac · Sky", "events": ["solar-eclipse", "showers", "planets", "moonless"] },
    "year": {
      "title": "Almanac · Year",
      "events": ["seasons", "crossquarter", "clocks", "facts", "milestones", "progress"]
    }
  }
}
```

Changing a feed's events and redeploying keeps its URL, so the calendar picks up the change at its next refresh without a new subscription.

## API and command line

The owner's API lives under `/v1`: `/v1/day`, `/v1/events`, `/v1/now`, `/v1/brief` (a date in brief, for a morning briefing), `/v1/month` and `/v1/feeds`, with a Bearer token. `/docs` is an interactive reference generated from the same schemas that validate the requests, and `/v1/openapi.json` is the OpenAPI 3.1 document.

The image's command line works without the server:

```sh
almanac day 2026-12-08        # a date's bar and timeline
almanac now                   # the sky now
almanac feed sun --days 7     # a feed's iCalendar, to check a change before deploying
almanac feeds --base https://almanac.example   # subscription links
almanac check-config
```

## Development

```sh
npm ci
npm run check        # tsc, ESLint, Prettier, then the tests
npm start            # serves on $PORT (8080); needs ALMANAC_TOKEN and ALMANAC_CONFIG
```

Node 26 runs the TypeScript directly: there is no build step. [AGENTS.md](AGENTS.md) describes the layout, the tests and the conventions.

## Why not an existing tool

Sun and moon apps answer for one moment; almanac puts the year into the calendar people already read, for any coordinates, polar days and nights included, and leaves out what the naked eye can't see. It replaces two earlier projects of the same author, sunrise-sunset-calendar and day-of-year-calendar, and Google's "Phases of the Moon" calendar.

## Versioning

Every push to main that changes the image publishes it as `latest` and `sha-<commit>`. The `sha-*` images are the rollback window.

Releases are the git tags `vX.Y.Z` and their GitHub Releases, a changelog of what main already deployed. They follow SemVer: [auto-release](https://github.com/mbologna/auto-release) tags them from the Conventional Commit types (`feat` minor; `fix`, `perf`, `revert` patch; a breaking change major). A weekly CI run (Monday 06:00 UTC) tags the next version when such a commit landed, or a maintenance patch when dependency updates are waiting; a CVE fix releases on the push that brings it. A tag builds no image. `version` in `package.json` is a placeholder and stays `0.0.0`. See the [versioning standard](https://github.com/mbologna/.github/blob/main/VERSIONING.md).

## Licence

MIT: see [LICENSE](LICENSE).
