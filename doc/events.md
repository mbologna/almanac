# Events

Every kind below can go in a feed's `events`, alone or through a group, to get events of its own, or in its `daily`, to be summed up in one all-day event per date (see [Daily events](#daily-events)). Each event is an instant (a timed event that ends when it starts), a period (start to end) or a day (all day). Times are local, rounded to the minute.

## Kinds

| Group      | Kind                               | Shape   | Event                                                                                                                                                                                                                      |
| ---------- | ---------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sun`      | `sunrise`, `sunset`                | instant | `☀️ Sunrise`: the time, its shift since yesterday, where the sun dazzles                                                                                                                                                   |
|            | `noon`                             | instant | `☀️ Solar noon`: the sun's height and how long shadows are                                                                                                                                                                 |
|            | `daylight`                         | period  | `🔆 8h 48m daylight`, sunrise to sunset; `☀️ Midnight sun` as a day event                                                                                                                                                  |
|            | `night`                            | period  | `🌑 15h 13m night` (tonight's moon), sunset to sunrise; `✨ Polar night` as a day event                                                                                                                                    |
| `twilight` | `civil-dawn`, `civil-dusk`         | period  | `🌅 Civil twilight, first light 07:18`, `🌇 Civil twilight, last light 17:11`: sunrise or sunset to the sun 6° down                                                                                                        |
|            | `nautical-dawn`, `nautical-dusk`   | period  | `⚓ Nautical twilight`: 6° to 12° down                                                                                                                                                                                     |
|            | `astro-dawn`, `astro-dusk`         | period  | `🌃 Astronomical twilight`: 12° to 18° down                                                                                                                                                                                |
|            | `dark`                             | period  | `✨ Dark sky`: the sun more than 18° down                                                                                                                                                                                  |
| `photo`    | `golden-morning`, `golden-evening` | period  | `📷 Golden hour`: the sun 4° below to 6° above the horizon                                                                                                                                                                 |
|            | `blue-morning`, `blue-evening`     | period  | `📷 Blue hour`: the sun 6° to 4° below                                                                                                                                                                                     |
| `moon`     | `phases`                           | instant | `🌑 New Moon` and the other principal phases, with supermoon, micromoon, blue and black moon notes and the week's moons                                                                                                    |
|            | `lunar-eclipse`                    | period  | `🔴 Total lunar eclipse` / `🌘 Partial lunar eclipse` while the moon is up; penumbral eclipses are left out                                                                                                                |
|            | `moonrise`, `moonset`              | instant | how much of the moon is lit and how much light it gives                                                                                                                                                                    |
|            | `moonup`                           | period  | `🌔 Moon up, 78%`, moonrise to moonset                                                                                                                                                                                     |
|            | `crescent`                         | period  | `🌒 First crescent` / `🌘 Last crescent`: the first evening and last morning a crescent can be seen (Yallop classes A and B)                                                                                               |
| `sky`      | `solar-eclipse`                    | period  | `🕶️ Partial solar eclipse, 38%`, with the eye-safety line first; under 10% covered is left out                                                                                                                             |
|            | `showers`                          | period  | `🌠 Geminids, ~30 an hour`: a peak night when at least 5 meteors an hour can be seen from the place's sky                                                                                                                  |
|            | `planets`                          | period  | `🪐 Jupiter`: each night Mercury, Venus, Mars, Jupiter or Saturn can be seen                                                                                                                                               |
|            | `moonless`                         | period  | `✨ Dark, no moon`: the dark hours with the moon down                                                                                                                                                                      |
|            | `milkyway`                         | period  | `🌌 Milky Way core`: its bright core 10° up in moonless dark, only for `rural` and `dark` skies                                                                                                                            |
| `year`     | `seasons`                          | instant | equinoxes and solstices named by the local season; perihelion and aphelion                                                                                                                                                 |
|            | `crossquarter`                     | instant | `🌱 Halfway through spring` and the other midpoints between them                                                                                                                                                           |
|            | `clocks`                           | instant | `🕐 Clocks go back 1 h`, at the change                                                                                                                                                                                     |
|            | `facts`                            | day     | sunrises or sunsets turning earlier or later, 12 hours of daylight, meteorological seasons, midnight sun, polar night, nights that stop or start getting fully dark, twilight all night, the days daylight changes fastest |
|            | `milestones`                       | day     | `🌇 First sunset after 17:00` and each whole hour of sunrise, sunset and daylight, both ways                                                                                                                               |
| —          | `align`                            | instant | `🧭 Sunset along Via Roma`: the sun on a configured bearing, half its disc on the skyline                                                                                                                                  |
| —          | `week`                             | day (7) | `📉 6m less daylight this week`, Sunday to Saturday                                                                                                                                                                        |
| —          | `progress`                         | day     | `W50, Day 343, 93%`: day-of-year-calendar's week, month, quarter and year, with the days to the next solstice or equinox                                                                                                   |

`all` takes every kind.

## Daily events

A feed's `daily` kinds share one all-day event per date. Its title lists what the date holds, rarest first, with times: `🌓 First Quarter 06:43`, `🌠 Geminids, ~32 an hour · 🌅 First light 07:20 · ☀️ 07:54–16:37 · 🌇 Last light 17:12 · 🔆 8h 43m · 🪐 Saturn, Jupiter, Mars, Venus`. Its description holds what the timeline doesn't show (eclipses, showers, seasons, clock changes, crescents, the Milky Way, alignments), then the 📊 bar and the whole day's timeline, morning and evening, with the feed's kinds marked 👉. A feed that sums up everything marks nothing.

A date without any of the feed's kinds gets no event. Day kinds (`facts`, `milestones`, `week`, `progress`) are all-day events already: listed under `daily`, they stay events of their own. A feed with neither `events` nor `daily` sums up every timed kind.

## Descriptions

A description opens with a 💡 line on what the event means in practice. Timed events then carry:

- `📊` and the date, then the bar: twelve 2-hour cells, 🟨 for daylight, the moon's phase emoji where it is up and at least 20% lit at night, 🟦 for a dark night;
- the timeline of the event's half of the day, its own line marked 👉. Morning events cover solar midnight to noon and end with the day's length; evening events cover noon to the end of the dark sky and end with the night's length; Night runs to the next sunrise. Moments past midnight sit under the next date.

`detail: full` adds a note under each twilight and photo line and an ℹ️ About text.

## What counts as visible

The rules live in `src/sky/visibility.ts`:

- a planet needs to stand 5° up if brilliant (Venus, Jupiter at their brightest), 10° otherwise, with the sun 3° to 8° down depending on its brightness;
- a meteor shower counts at 5 meteors an hour or more, from the IMO rate formula with the sky's limiting magnitude, lowered by moonlight, and the radiant at least 20° up;
- the Milky Way's core needs a rural or dark sky and moonless dark;
- the moon is too thin to see below 5% lit;
- a crescent needs Yallop class A ("easily visible") or B ("visible under perfect conditions").
