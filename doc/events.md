# Events

Every kind below can go in a feed's `events`, alone or through a group, to get events of its own, or in its `daily`, to be summed up in one all-day event per date (see [Daily events](#daily-events)). Each event is an instant (a timed event that ends when it starts), a period (start to end) or a day (all day). Times are local, rounded to the minute.

## Symbols

Each emoji means one thing across titles, timelines, descriptions and the dashboard. `src/render/symbols.ts` defines them with their meanings, and the dashboard's **Symbols** page lists them; the tests fail if an emoji serves two concepts or lacks a meaning. Titles open with their kind's symbol, which the dashboard's kinds table also shows.

- Lines in every event: 💡 what it means in practice, ⚠️ safety, 📡 the forecast, ℹ️ About, 👉 the event's own line, 📊 the day's bar.
- Sun: 🌅 sunrise, 🕛 solar noon, 🌇 sunset, 🔆 daylight, 🌉 night, 🏙️ civil, ⚓ nautical and 🔭 astronomical twilight, 🌃 dark sky, 🌌 dark sky with no moon, ✨ golden hour, 💠 blue hour, 🌞 midnight sun, 🌚 polar night.
- Moon: the phase emoji show how the moon looks (mirrored south of the equator); 🌛 moonrise, 🌜 moonset, 🌝 moon up, 🌙 crescent, 🔴 lunar eclipse.
- Sky: 🪐 planet, 🌠 meteor shower, 🕶️ solar eclipse.
- Year: 🌱 🌻 🍂 ❄️ the seasons, 🌡️ meteorological seasons, ⏳ cross-quarters, 🌍 Earth nearest or farthest, 🧭 the sun on a bearing, ⏰ clock changes, ⚖️ 12 hours of daylight, 📈 📉 the week's daylight, 🗓️ progress.
- Weather: ☀️ 🌤️ ⛅ ☁️ 🌫️ 💧 🌧️ 🌦️ ⛈️ 🌨️; in a timeline, ☁️ after a sight means the forecast says cloud hides it.
- Bars: 🟨 daylight and 🟦 dark-night cells; 🔵 done, 🟠 now, 🔘 to come.

## Kinds

| Group      | Kind                               | Shape   | Event                                                                                                                                                                                                                      |
| ---------- | ---------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sun`      | `sunrise`, `sunset`                | instant | `🌅 Sunrise` / `🌇 Sunset`: the time, its shift since yesterday, where the sun dazzles                                                                                                                                     |
|            | `noon`                             | instant | `🕛 Solar noon`: the sun's height and how long shadows are                                                                                                                                                                 |
|            | `daylight`                         | period  | `🔆 8h 48m daylight`, sunrise to sunset; `🌞 Midnight sun` as a day event                                                                                                                                                  |
|            | `night`                            | period  | `🌉 15h 13m night`, sunset to sunrise; `🌚 Polar night` as a day event                                                                                                                                                     |
| `twilight` | `civil-dawn`, `civil-dusk`         | period  | `🏙️ Civil twilight`: sunrise or sunset to the sun 6° down; the 💡 line opens with first or last light (`💡 Last light 17:11: …`)                                                                                           |
|            | `nautical-dawn`, `nautical-dusk`   | period  | `⚓ Nautical twilight`: 6° to 12° down; the 💡 line opens with the horizon appearing or fading, as sailors lose it at 12°                                                                                                  |
|            | `astro-dawn`, `astro-dusk`         | period  | `🔭 Astronomical twilight`: 12° to 18° down; the 💡 line opens with night ending or falling: below 18° the sky is fully dark                                                                                               |
|            | `dark`                             | period  | `🌃 Dark sky`: the sun more than 18° down                                                                                                                                                                                  |
| `photo`    | `golden-morning`, `golden-evening` | period  | `✨ Golden hour`: the sun 4° below to 6° above the horizon                                                                                                                                                                 |
|            | `blue-morning`, `blue-evening`     | period  | `💠 Blue hour`: the sun 6° to 4° below                                                                                                                                                                                     |
| `moon`     | `phases`                           | instant | `🌑 New Moon` and the other principal phases, with supermoon, micromoon, blue and black moon notes and the week's moons                                                                                                    |
|            | `lunar-eclipse`                    | period  | `🔴 Total lunar eclipse` / `🔴 Partial lunar eclipse` while the moon is up; penumbral eclipses are left out                                                                                                                |
|            | `moonrise`, `moonset`              | instant | how much of the moon is lit and how much light it gives                                                                                                                                                                    |
|            | `moonup`                           | period  | `🌝 Moon up, 78%`, moonrise to moonset                                                                                                                                                                                     |
|            | `crescent`                         | period  | `🌙 First crescent` / `🌙 Last crescent`: the first evening and last morning a crescent is easy to see (Yallop class A)                                                                                                    |
| `sky`      | `solar-eclipse`                    | period  | `🕶️ Partial solar eclipse, 38%`, with the eye-safety line first; under 10% covered is left out                                                                                                                             |
|            | `showers`                          | period  | `🌠 Geminids, ~30 an hour`: a peak night when at least 20 meteors an hour can be seen from the place's sky                                                                                                                 |
|            | `planets`                          | period  | `🪐 Jupiter`: each night a planet brighter than magnitude 0 can be seen: Venus and Jupiter, Mars near its best, Saturn and Mercury rarely                                                                                  |
|            | `moonless`                         | period  | `🌌 Dark sky, no moon`: the dark hours with the moon down                                                                                                                                                                  |
| `year`     | `seasons`                          | instant | equinoxes and solstices named by the local season; perihelion and aphelion                                                                                                                                                 |
|            | `crossquarter`                     | instant | `⏳ Halfway through spring` and the other midpoints between them                                                                                                                                                           |
|            | `clocks`                           | instant | `⏰ Clocks go back 1 h`, at the change                                                                                                                                                                                     |
|            | `facts`                            | day     | sunrises or sunsets turning earlier or later, 12 hours of daylight, meteorological seasons, midnight sun, polar night, nights that stop or start getting fully dark, twilight all night, the days daylight changes fastest |
|            | `milestones`                       | day     | `🌇 First sunset after 17:00` and each whole hour of sunrise, sunset and daylight, both ways                                                                                                                               |
| —          | `align`                            | instant | `🧭 Sunset along Via Roma`: the sun on a configured bearing, half its disc on the skyline                                                                                                                                  |
| —          | `week`                             | day (7) | `📉 6m less daylight this week`, Sunday to Saturday                                                                                                                                                                        |
| —          | `progress`                         | day     | `🗓️ W50, Day 343, 93%`: day-of-year-calendar's week, month, quarter and year, with the days to the next solstice or equinox                                                                                                |
| `weather`  | `weather`                          | day     | `🌧️ 12° / 4°, rain 80% from 14:00`: the forecast for each of the next 7 days, its morning, afternoon and evening, and what it means (umbrella, frost, wind, heat)                                                          |

`all` takes every kind.

## Daily events

A feed's `daily` kinds share one all-day event per date. Its title lists what the date holds, rarest first, with times, as much as a month view shows (about 40 characters, an emoji counting as two): `🌓 First Quarter 06:43 · 🔆 07:57–16:38`, `🔆 07:52–16:37 · 🪐 Jupiter, Venus`. After the rare events come the sun's span (or first to last light), the planets, the moon and the day's length, each only if it fits. Its description holds what the timeline doesn't show (eclipses, showers, seasons, clock changes, crescents, alignments), then the 📊 bar and the whole day's timeline, morning and evening, with the feed's kinds marked 👉. A feed that sums up everything marks nothing.

A date without any of the feed's kinds gets no event. Day kinds (`facts`, `milestones`, `week`, `progress`) are all-day events already: listed under `daily`, they stay events of their own. A feed with neither `events` nor `daily` sums up every timed kind.

## Descriptions

A description opens with a 💡 line on what the event means in practice. Timed events then carry:

- `📊` and the date, then the bar: twelve 2-hour cells, 🟨 for daylight, the moon's phase emoji where it is up and at least 20% lit at night, 🟦 for a dark night; a legend follows when the bar shows moonlit cells;
- the timeline of the event's half of the day, its own line marked 👉, with a note under each twilight and photo line. Morning events cover solar midnight to noon, evening events noon to the end of the dark sky; Night runs to the next sunrise. Moments past midnight sit under the next date;
- the day's or the night's numbers (below), or a one-line summary of them;
- `ℹ️` and a paragraph on what the event is, why its times fall where they do and what it's good for. All-day facts, milestones, progress and the weekly summary have none; every other kind does.

Daylight and night titles carry their share of the day: `🔆 8h 44m daylight (36%)`, `🌉 15h 16m night (64%)`.

### The day's and the night's numbers

```
🔆 8h 44m daylight (36%)
49s shorter than yesterday
Year: 8h 41m ●––––––––– 15h 43m
Shortest Dec 21, in 9 days: −3m 38s
As long as Dec 31
```

The track places the length between the year's shortest (left) and longest (right). The next line looks ahead to the turn the days are heading for, with the difference while it is under an hour; on the day itself it reads `The shortest day of the year`. The last line names the date on the other side of the solstice with the same daylight, to the minute, except within three days of the turn. Polar years keep only the track. The night's block has the same lines, against last night and the year's nights, and ends with what the moon does to the dark hours (`Moon 13% lit: it barely brightens the dark hours.`).

The Daylight and Night events carry these blocks. In a feed without them, the event nearest sunrise carries the day's (sunrise, else civil, golden, blue, nautical or astronomical morning twilight, else noon) and the event nearest sunset the night's; the others end with a one-line summary. Daily events carry both.

## What counts as visible

almanac lists only what anyone sees easily, without equipment and without knowing where to look. The rules live in `src/sky/visibility.ts`:

- a planet must be brighter than magnitude 0, brighter than all but a handful of stars: Venus and Jupiter always qualify, Mars near its best, Saturn and Mercury seldom. It must stand 5° up if brilliant (Venus, Jupiter), 10° otherwise, with the sun 3° to 8° down depending on its brightness;
- a meteor shower counts at 20 meteors an hour or more (one every three minutes), from the IMO rate formula with the sky's limiting magnitude, lowered by moonlight, and the radiant at least 20° up. From a suburb that leaves the Perseids, the Geminids and the Quadrantids in a good year;
- the moon is too thin to see below 5% lit;
- a crescent needs Yallop class A, "easily visible"; class B, "visible under perfect conditions", is left out.

The Milky Way isn't listed: from most places it isn't easy to see. A configuration that still names `milkyway` loads, and the name is ignored.

## Weather

With `weather` on (the default), almanac fetches Open-Meteo's hourly forecast for the next seven days, at most once an hour. It serves two purposes.

**Weather events** (the `weather` kind, one all-day event per day for the next seven days): the title gives the day's highest and lowest temperatures, the weather that marks it (the worst that lasts two hours of the daytime) and when rain becomes likely (50% or more). The description gives the 💡 line (thunderstorms, snow, an umbrella, heat over 32°, gusts over 60 km/h, frost, fog, or the warmest hour of a dry day), then the morning, afternoon and evening, the day's rain and gusts, and how the night sky looks. Units are °C, km/h and mm.

**Sights** need a sky clear enough to see them, and the cloud forecast decides that over the next three days, after which cloud forecasts are worth little:

- **Faint sights** (meteor showers, moonless hours, the crescent, planets fainter than magnitude −1) need total cloud at most 30% and 10 km of visibility.
- **Bright sights** (Venus, Jupiter, a bright Mars, golden and blue hour) need low and mid cloud each at most 60% and 3 km of visibility: they shine through thin high cloud.

A sight with no clear hour drops out of the feeds and the API. One with some clear hours says when (`📡 Clear 23:30–00:49, cloud otherwise`), and one with all clear says `📡 Forecast: clear sky (issued 14:00)`. Past the forecast, sights stay with `📡 Needs a clear sky; no forecast yet`. Sun alignments are sights too, dropped when cloud hides the sun. Eclipses and moonrise, moonset and moon up are never dropped, but carry the same forecast line.

Twilights are transitions in the light, and under thick cloud nobody sees them: a twilight the forecast says cloud will hide drops out, and the calendar's sunrise or sunset says it instead. Under cloud the light comes later and goes sooner than first and last light. Sunrise and sunset give the time the sun is 4° down, a rule of thumb: `📡 Overcast: no glare, dark by 16:58`. A calendar with a twilight but no sunrise or sunset keeps the twilight, with a 📡 line (`📡 Forecast: overcast, darkens sooner`), so it doesn't lose the day's end.

Noon and the dark sky keep their events, with a 📡 line under their 💡 line: `📡 Forecast: overcast, soft shadows` and `📡 Forecast: cloudy, no stars to see`.

Phases, seasons, clock changes, facts, milestones and progress don't change: they are dates and moments, not sights.

Timelines mark a sight the forecast hides with `☁️` (`22:43 🪐 Jupiter, S ☁️`). The night's numbers end with how the night looks: clear all night, cloudy all night, or its clear spells.

Google fetches a feed every few hours, so a calendar can lag the forecast by that much. The forecast's issue time on each line shows how fresh it is. The thresholds are in `src/sky/visibility.ts`; fetching and caching are in `src/weather/forecast.ts`.
