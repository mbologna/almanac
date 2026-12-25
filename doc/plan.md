# almanac: one calendar and API for the sky and the year

The examples use Bergamo (45.69, 9.67). Times measured before the examples moved there may differ from Bergamo's by a minute; the tests and the README hold Bergamo's own.

## Context

The Dec 8 2026 civil dusk event for Bergamo said `New Moon at 01:51`. The
instant was right (2026‑12‑09 00:51:51 UTC), but the event sits on Dec 8 and
the line had no date, so it read as "the new moon was on Dec 8". Google's
"Phases of the Moon" said 01:52 on Dec 9. That started a broader review, and
the user decided to build one new project, **almanac**:
- an API plus a calendar subscription, single owner, self-hostable;
- it replaces **sunrise-sunset-calendar**, **day-of-year-calendar** and the
  Google **"Phases of the Moon"** calendar;
- every event type is selectable, and each event takes the shape of what it
  is: an instant, a period or a day;
- it reuses what both old projects learned (widths, polar and DST rules, how
  Google treats feeds);
- after the cutover, everything related to the two old projects is deleted.

The in-place plan made before this decision is kept, superseded, in the
appendix.

## Decisions

| Topic | Decision |
|---|---|
| Name | **almanac**: repo `mbologna/almanac` (free), `almanac.michelebologna.net`, calendar name "Almanac", UID suffix `@almanac`, env prefix `ALMANAC_`. GCP project ID `almanac` if free, else `almanac-gcp` |
| Approach | Greenfield. **Delete** sunrise-sunset-calendar and day-of-year-calendar entirely after cutover (M5) |
| Library | [Astronomy Engine](https://github.com/cosinekitty/astronomy) 2.x (MIT, no dependencies, tested against NOVAS/JPL Horizons, rise/set held to USNO within 1.18 min) for everything that depends on the place |
| Global instants | Moon phases, equinoxes, solstices, lunar eclipse contacts, perihelion and aphelion come from a **table generated from JPL DE442** (2000–2150) shipped with the app. Astronomy Engine's phases run 34–40 s late (lunar model bias, not ΔT) and would disagree with Google on 97 of 148 phases at minute resolution |
| Language | TypeScript on Node 26 LTS (native type stripping, no build step; native Temporal for dates), `node --test`, `tsc --noEmit`; the shared `node-ci.yml` (coverage gate) + `docker-ci.yml` + `auto-release.yml` |
| Horizon dip for `elev` | Astronomy Engine's model (`metersAboveGround`, ground at sea level). It includes the extra refraction of a ray below eye level, so it is more correct than the old 1.76′·√h (about 25 s earlier at 100 m) |
| Times | **Rounded to the nearest minute**, event start and end included, as Google and USNO do |
| Event shapes | **Instant**: a timed event with no DTEND (zero length, RFC 5545 §3.6.1). **Period**: a timed event from start to end. **Day**: an all-day event (DATE) for facts about a date |
| Selection | Every kind is selectable, with group aliases, **per named feed in the config** (`ALMANAC_CONFIG`). Feed URLs are stable, so changing a feed's events needs no re-subscribe. The API accepts any mix for exploring |
| Descriptions | `detail: lean` (default) or `full`, per feed or global |
| Timeline | Inside every timed event: the 📊 bar plus the date's moments in time order; moments on another date carry it |
| Lunar eclipse size | Obscuration (share of the disk in shadow) |
| Feed window | As before: 30 days back, 400 ahead (`past`, `days` in config) |
| Users and access | Single owner per deployment. Everything but `/health` is gated by `ALMANAC_TOKEN`: feeds by an HMAC key in the path (`/feeds/<key>/<name>.ics`, no token in Google), the API by Bearer, the page by a signed session cookie |
| Exploring | A dashboard page (feeds with subscribe helpers and a 7-day preview, day view, month view), Scalar's API reference at `/docs` on the generated `/v1/openapi.json`, and a CLI in the image (`almanac day`, `now`, `feed`, `check-config`) |
| Code policy | **Reuse first**: maintained, respected libraries for everything generic (Hono, zod-openapi, Scalar, ical-generator, uqr, Pico; Temporal built into Node 26). New code only for almanac's own logic (see "Reuse first") |
| Event UIDs | `kind-YYYYMMDD[-n]-<hmac8>@almanac`, a keyed hash of the place under the token. The old UIDs leaked the exact coordinates |
| Alarms | Two workarounds, both from config. **(1) Feed alarms for Apple:** a feed's `alarms` (kind → minutes before; `day` → a clock time for all-day events) become VALARMs; subscribe that feed in **Apple Calendar via iCloud** with Remove Alerts off, and every Apple device gets real alarms (refresh as often as every 5 min). Google ignores them harmlessly. **(2) Alerts feed for Google:** a feed with `"mode": "alerts"` emits shifted instants (`🌇 Sunset in 30 min` at sunset −30); set that Google calendar's notification to "at time of event" |
| Practical notes | Every event says what it changes in practice ("Last light 17:12: after it you need a torch"): a `💡` line in lean, tips and safety in full (see "Practical notes") |
| **Naked-eye rule** | Every sky event shown to the user can be seen **with plain eyes, no equipment**, from the place, at that time. An event is emitted only when its object is above the horizon, high enough to clear the haze, in a sky dark enough for its brightness, and large or bright enough to notice. Text is plain language: what you'll see, where to look (compass point and "low / halfway up / high"), how easy it is. No magnitudes, ZHR, q classes or umbral figures in titles or descriptions; the API keeps the raw numbers for scripts |
| Sky darkness | config `sky`: `city`, `suburban` (default), `rural` or `dark` (the API takes `sky=`) sets the naked-eye limit, about 4.0, 5.0, 6.0 and 6.5 magnitudes. It decides whether the Milky Way can be seen at all, and how many meteors an hour you can expect |
| Weather | Out of scope: forecasts change hourly, reach about 10 days, need an outside API, and would be stale between Google's 6–24 h refreshes |
| Hosting | New GCP project, Cloud Run, always-free tier, via the infra `cloudrun-calendar` module. Anyone else can run the public image anywhere |
| Blog | Keep the posts, repoint links to `mbologna/almanac`, add a "rebuilt as almanac" note at the top of `sunrise-sunset-icalendar.md` |

## Evidence (measured 2026-12-10)

**Astronomy Engine vs the old project.** Every value the old project computes
was compared with Astronomy Engine JS: 6 places, every day of 2026, about
50,000 values; phases and seasons through 2030, eclipses through 2035. Maximum
differences:
- **Bergamo, Quito, Sydney:**
  - every sun and moon time (solar noon, sunrise and sunset, civil, nautical
    and astronomical twilight, −4°/+6°, moonrise and moonset) within 2 s;
  - positions and bearings within 0.35′.
- **Tromsø, Longyearbyen:** 1–6 s typical; up to 63 s and 15′ on grazing
  days.
- **Existence:** zero days with an event in one and not the other.
- **Phases:** 43 s (systematic). **Seasons:** 40 s.
- **Lunar eclipses:** same list and kinds; peak within 10 s.
- **Moon:** illumination within 0.003 points; distance within 52 km.
- **Height (100 m):** sunrise 29 s, moonrise 33 s. This is the dip model, not
  an error (see Decisions).
- **Speed:** 430 days of every sun, twilight and moon search take 253 ms in
  Node (54 µs each).

**Google "Phases of the Moon"** (public ICS, 148 phases 2025–2027; the UIDs
carry the exact millisecond):
- Google is DE442 rounded to the nearest minute.
- DE442 rounded matches 135 of 148; Astronomy Engine rounded matches 51.
- Setting Astronomy Engine's ΔT to the observed 69.2 s makes it worse
  (35 of 148).

**Old feed size:** civil-only is 1.4 MB, 880 events, about 1.5 KB of
description each; the old Dec 8 civil dusk alone is 1,213 characters.

**The old test cases, re-run against Astronomy Engine (2026-12-10):**

| Old cases | Old engine | Astronomy Engine |
|---|---|---|
| Recorded output `full`: 46 places, 291,868 event boundaries (every twilight, daylight, night; polar, date line, every DST rule) | the recorded values | 93.5% within 2 s, 99.99% within 60 s; all 8,872 polar bounds at solar noon/midnight confirmed. **21 disagreements, all at the exact poles** (South 13, North 8, up to 3 h: the sun skims the horizon for days, so a 0.3′ difference in its radius or refraction moves the crossing by hours). Tromsø, Longyearbyen, McMurdo, Utqiaġvik within 53 s |
| Sun fixtures (`tests/fixtures/reference_locations.py`, timeanddate/NOAA, 41 times) | 22 pass | 23 pass. **The failures are fixture errors:** Tromsø, Quito, Sydney and Reykjavik are off by 2–37 min, and USNO confirms both engines to the minute (e.g. Reykjavik Mar 20 sunrise: fixture 06:52, USNO 07:29, engines 07:28:38). Bergamo passes |
| Day length (13) | 8 | 8 (same fixture errors) |
| Equinoxes/solstices 2024–2030 (USNO, ±60 s) | 28/28 | 28/28 |
| Moon phases 2026 (USNO, ±60 s) | 50/50 | **22/50**, confirming the DE442 table |
| Moonrise/moonset (USNO, ±30 s; Rome ×4, Sydney, Tromsø moon up all day) | 6/6 | 6/6 |

- **Phase minutes:** USNO runs about 12 s earlier than DE442 (median),
  Google about 2 s earlier, and Google and USNO agree on only 42 of 50 2026
  phases. Rounded DE442 sits closest to Google.
- **Reykjavik midsummer:** the sunset falls just after midnight. A
  search from midnight picks the previous evening's sunset; the old solar-day
  rule (kept, `solar-day.ts`) gets it right.

The scratch scripts are in `$TMPDIR/tmp.l50PbKhjfR/`: `dump.py`,
`compare.js`, `google.js`, `deltat.js`, `mock.js`, `planets.js`,
`morning.js`, `refdump.py`, `refcheck.js`, `corpus.js`. Google's ICS is in
`$TMPDIR/tmp.3ewKRV40ch/`. M0 moves the scripts into `tools/`, and the Google
and USNO phase timestamps into `test/fixtures/`.

## Event catalog

Kinds are selectable one by one or by group. Every old event type is kept;
the new ones are marked **new**.

| Group | Kind (config `events`) | Shape | Notes |
|---|---|---|---|
| `sun` | `sunrise`, `sunset` | instant | **new** as events. Bearing (`ESE 121°`) and the shift since yesterday in the description |
| | `noon` | instant | **new**. Sun's height |
| | `daylight` | period | sunrise→sunset. Length and share in the title (`🔆 8h 48m daylight (37%)`) |
| | `night` | period | sunset→sunrise. `🌑 15h 12m night (63%)`, the emoji tonight's phase |
| `twilight` | `civil-dawn`, `civil-dusk`, `nautical-dawn`, `nautical-dusk`, `astro-dawn`, `astro-dusk` | period | names: `🌅 Dawn`, `🌇 Dusk` (civil), `⚓ Nautical dawn`/`dusk`, `🌃 Astronomical dawn`/`dusk` (was `🌅 Civil dawn`, `⚓ Nautical dusk`, `🌌 Astronomical dusk`) |
| | `dark` | period | **new** as an event (was `✨ Dark sky` in schedules): sun more than 18° down; the description says which part is moonless |
| `photo` | `golden-morning`, `golden-evening`, `blue-morning`, `blue-evening` | period | as before. A day the sun never passes 6° gets one golden hour around noon, or a day event if golden all day |
| `moon` | `phases` | instant | `🌑 New Moon` at 01:52, matching Google's minute; supermoon, micromoon, blue moon and black moon in title and description. **Replaces Google's calendar** |
| | `lunar-eclipse` | period | partial→end contacts while visible, peak and obscuration in the description; penumbral left out (as before) |
| | `moonrise`, `moonset` | instant | **new**. Bearing and % lit |
| | `moonup` | period | **new**. moonrise→moonset, `🌔 Moon up, 78% lit`; a second rise on one date gets `-2` in its UID |
| | `crescent` | period | **new**. The first evening a young crescent can be seen by eye (sunset→moonset) and the last dawn of the old one (moonrise→sunrise). Only Yallop classes A and B, "easily visible" or "visible in good conditions" (NAO Technical Note 69, 1997), never the "optical aid" classes. Text: `🌒 First crescent, low in the WSW after sunset, until 18:40` |
| `sky` | `solar-eclipse` | period | **new**. First→last local contact while the sun is up, only if at least 10% of the sun is covered (smaller bites go unnoticed). Plain text: how much of the sun is covered at the peak and when. Every one carries the safety line: **never look at the sun without eclipse glasses; a pinhole or the crescents in tree shadows are safe**. Only totality may be watched by eye |
| | `showers` | period | **new**. The peak night of each major shower (Quadrantids, Lyrids, Eta Aquariids, Perseids, Orionids, Geminids, Ursids…). The span is the part of the dark window with the radiant at least 20° up. Emitted only if you can expect **at least 5 meteors an hour by eye** from here: ZHR × r^(limit − 6.5) × sin(radiant height), with the limit from `sky=` and lowered by moonlight. Text: `☄️ Perseids, about 25 an hour after midnight, look high in the NE`. IMO table (source cited); peak date from the sun's longitude |
| | `planets` | period | **new**. One event per planet per night, only for the naked-eye planets (Mercury, Venus, Mars, Jupiter, Saturn) and only while it can be seen: at least 5° up for brilliant ones and 10° for the rest, in a sky dark enough for its brightness (sun below −3° for Venus, −4° for Jupiter, −6° to −8° for the others). Text: `🪐 Jupiter, very bright, high in the S at 05:08`. Mercury appears only near its best evenings or mornings |
| | `moonless` | period | **new**. Fully dark sky (sun more than 18° down) with the moon below the horizon: the best hours to see stars, often split by a moonrise or moonset |
| | `milkyway` | period | **new**. The bright core of the Milky Way (RA 17h45m40s, Dec −29°00′28″, an Astronomy Engine `DefineStar`) more than 10° up during moonless dark. **Only for `sky=rural` or `dark`**: it can't be seen from a suburb or a city, so it's never shown there. Roughly Feb–Oct at 45°N |
| `year` | `seasons` | instant | equinoxes and solstices named by local season, with facts (as before); perihelion and aphelion **new** |
| | `crossquarter` | instant | **new**. Midpoints between solstices and equinoxes: the sun at ecliptic longitude 45°, 135°, 225°, 315° (early Feb, May, Aug, Nov), named by local season (`Midpoint of winter`); from the DE442 table |
| | `align` | instant | **new**, enabled by `align=<bearing>[@<horizon altitude>]`, repeatable (e.g. `align=299`, `align=237@2.5` for a ridge 2.5° up). The day(s) the rising or setting sun crosses that bearing, at the moment it does, with the sun's height. Your own "Manhattanhenge": a street, a window, a peak |
| | `clocks` | instant | **new**. DST changes at their instant: `🕐 Clocks go back 1 h`, with that day's sunrise and sunset shift |
| | `facts` | day | **Every all-day fact of the old project, same rules and titles**, each on its own day: 🌅 Sunrises start getting earlier / later · 🌇 Sunsets start getting later / earlier · ⚖️ 12 hours of daylight (rising, falling) · 🌡️ Meteorological spring / summer / autumn / winter begins (outside the tropics) · ☀️ Midnight sun begins · 🌇 The sun sets again · 🌑 Polar night begins · 🌅 The sun rises again · ✨ Nights stop getting fully dark · ✨ Fully dark nights return. **New in the same spirit:** 🌇 Twilight lasts all night (and its end), where the sun never sinks below −6° (e.g. Helsinki, Reykjavik in June) · 🔆 Daylight grows fastest / shrinks fastest (the day of the largest daily change, near the equinoxes, `+2m 58s a day`) |
| | `milestones` | day | **new**. Clock and length thresholds people notice: 🌇 First sunset after 17:00 (and each whole hour, both ways) · 🌅 First sunrise before 07:00 · 🔆 10 hours of daylight again (each whole hour, both ways). About 25 a year at 45°N. Clock-change days are marked as the reason when a jump causes the crossing (`after the clocks went forward`) |
| | `week` | day (7 days) | the weekly summary, as before (Sunday→Saturday): sunrise and sunset drift, daylight change, the week's phases |
| | `progress` | day | **new here**, ported from day-of-year-calendar: title `W50, Day 343, 93%`, week, month, quarter and year blocks of 🔵🟠🔘, notable days (first day, leap day, halfway, 100th/200th/300th, final 100); **new** countdown lines: days to the next solstice or equinox, and daylight gained or lost since the last solstice (`Daylight +1h 42m since Dec 21`) |

- **Aliases:** `sun`, `twilight`, `photo`, `moon` (= `phases,lunar-eclipse`),
  `sky`, `year`, `all`.
- **Themed feeds:** the config names several feeds, each with its own
  `events` and `title` (X-WR-CALNAME, e.g. "Almanac · Sun"). The user's
  starting config has four (see "Subscribing"):
  - Sun: `sunrise,sunset,civil-dawn,civil-dusk`
  - Moon: `phases,lunar-eclipse,moonup,crescent`
  - Sky: `solar-eclipse,showers,planets,moonless`
  - Year: `seasons,crossquarter,clocks,facts,milestones,progress`

  Together they cover the three current subscriptions and more. Google's
  colour and notification defaults are per calendar, so separate feeds are the
  only way to get alerts for sunrise but not for planets. UIDs are unique per
  kind, so an event in two feeds never collides.
- **Default without feeds:** one `almanac` feed with
  `civil-dawn,civil-dusk,phases,lunar-eclipse,solar-eclipse,seasons,clocks,facts,progress`.
- **Instants vs periods:** sunrise is both an instant event and the edge of
  Daylight; picking both is allowed. The description rule stays: "a period
  with its own event isn't described again".
- **Dropped under the naked-eye rule:**
  - `moon-distance`: perigee and apogee can't be seen; the full moon's size
    change goes unnoticed by eye. Supermoon stays a note on the full moon
    event, stated honestly ("slightly bigger and brighter, hard to tell by
    eye").
  - Penumbral lunar eclipses, Uranus, Neptune and faint showers stay out.
- **Calendar markers are not sky sights:** new moon (the moon is invisible
  then, and the text says so), equinoxes, solstices, cross-quarters, clocks
  and progress are dates and moments people plan around. They stay under the
  `moon` and `year` groups.
- **Lunar eclipse text:** "the moon turns dark red" for total, "a dark bite
  out of the moon" for partial, with the peak time and how high the moon is.

## Practical notes: what each event means for you

Every event says what it changes in practice, not only when it happens.
- **Lean:** a single `💡` line opens the description, with the event's own
  times filled in.
- **Full:** adds "Good for" and tips, plus the safety line wherever it
  applies.
- **Writing rules:** the notes are generic (no country's laws, which vary),
  written for someone who isn't an astronomer, and live in `strings.ts` next
  to their event. Each is checked against the width rules (a `💡` line over
  60 characters counts as prose and may wrap).

| Kind | 💡 line (lean) | Full adds |
|---|---|---|
| `civil-dawn` / `civil-dusk` | First light 07:15: from now you can see outdoors without a torch. / Last light 17:12: after it you need a torch, and lights on bikes and cars. | colours fade and streetlights come on; good for evening walks |
| `nautical-dawn` / `-dusk` | The horizon and landscape fade; only bright stars and planets show. | sailors lose the horizon; silhouettes against a deep blue sky |
| `astro-dawn` / `-dusk` | Fully dark from 18:25: the faint stars come out. | give your eyes 20 minutes and no phone screen; red light keeps night vision |
| `dark`, `moonless` | The darkest hours, the best for stars: 18:25–06:03 with no moon. | the Milky Way from a dark place, away from town lights |
| `sunrise` / `sunset` | The sun is low in the ESE: it dazzles drivers heading east for the next hour. (sunset: west, the hour before) | where the sun is (bearing), shift since yesterday |
| `noon` | Sun at its highest (21°): the shortest shadows of the day. | shadow as long as 2.6× an object's height |
| `daylight` | Usable light from first light 07:15 to last light 17:12 (9h 57m). | year track, extremes, rank |
| `night` | Dark from 17:12 to 07:15; no moon tonight, so a dark night. | the moon's hours, how much it lights the ground |
| `golden-*` | Warm, low light and long shadows: the best light for photos of people and landscapes. | sun direction; gone in clouds or haze |
| `blue-*` | Deep blue sky with streetlights on: city lights and sky balance for night photos. | a tripod helps; lasts about 12 minutes |
| `moonrise`, `moonset`, `moonup` | Moon 78% lit, up until 03:10: bright enough to walk in open country without a torch; faint stars fade. (under 25%: barely lights the ground) | where it rises, how high it gets |
| `phases` | New: not visible; the darkest nights of the month, best for stars. Full: up all night and brightest; good for night walks, poor for stars. First quarter: lights the evening, sets around midnight. Last quarter: rises around midnight, lights the early morning. | supermoon, blue moon notes, honest about what the eye notices |
| `crescent` | Look low in the WSW 20–40 minutes after sunset; a clear, flat horizon helps. | how low (in fist-widths at arm's length, a fist ≈ 10°) |
| `lunar-eclipse` | Safe to watch with plain eyes: the moon turns dark red at 21:30, high in the SE. | the phases' times; works from a town too |
| `solar-eclipse` | 38% of the sun covered at 10:12. **Never look at the sun without eclipse glasses;** a pinhole or the crescent-shaped spots under trees are safe. | how much the daylight dims; totality only, if any, by eye |
| `showers` | About 25 meteors an hour after midnight: lie back somewhere dark, look high in the NE, give your eyes 20 minutes. | moonlight and sky darkness effect, best hours |
| `planets` | Jupiter: the very bright, steady (not twinkling) point high in the S. | how to tell it from a star or a plane; when it's highest |
| `milkyway` | The Milky Way's bright core is up in the S: only from a dark place, after 20 minutes of dark-adapted eyes. | which way it runs |
| `align` | 16:52: the setting sun lines up with your bearing 237°, a photo moment; it dazzles anyone facing that way. | sun height, next date it repeats |
| `seasons` | Shortest day of the year: from tomorrow the days get longer. (equinox: day and night almost equal) | local season, change rates |
| `crossquarter` | Halfway through winter: days now lengthen fastest around the equinox. | the traditional quarter-day name |
| `clocks` | Clocks go back at 03:00: an hour more sleep; sunrise and sunset come an hour earlier on the clock, so evenings get dark sooner. | today's sunrise and sunset, before and after |
| `facts` | Sunsets start getting later: the evenings brighten from tomorrow, even though days keep shortening until Dec 21. · 12 hours of daylight: from now days are longer than nights. · Meteorological winter begins: the three coldest months on average. · Fully dark nights return: stars again after weeks of bright nights. · The sun rises again: first sunrise after polar night, a few minutes on the horizon at noon. | why (the equation of time for the turning points), the rate of change, how long the polar period lasted |
| `milestones` | First sunset after 17:00 since November: an hour of daylight after work is back. · 10 hours of daylight again, first since Nov 3. | the date it last happened and when it will happen next |
| `week` | This week: 6 minutes less daylight; sunset holds at 16:37. | the week's phases |
| `progress` | (countdowns) 12 days to the winter solstice. | as in day-of-year-calendar |

## Design system

One set of symbols, colours and graphs, each with one meaning everywhere:
titles, timelines, descriptions, the page and the API's `icon` field. It's
defined once in `render/symbols.ts` with each symbol's meaning; a test fails if a
symbol is used with two meanings or lacks one. The dashboard's Symbols page
lists them all.

### Symbols

| Family | Symbol → meaning |
|---|---|
| **Structure** | 💡 what it means for you · ⚠️ safety · 📡 the forecast · 👉 this event's own line in a timeline · 📊 the date's 24 hours · ℹ️ About |
| **Sun** | 🌅 sunrise · 🕛 solar noon · 🌇 sunset · 🔆 daylight · 🌉 night · 🏙️ civil twilight · ⚓ nautical twilight · 🔭 astronomical twilight · 🌃 dark sky · 🌌 dark sky with no moon · ✨ golden hour · 💠 blue hour · 🌞 midnight sun · 🌚 polar night · 🧭 sun on your bearing · 🕶️ solar eclipse (the glasses are the safety cue) |
| **Moon** | The phase emoji show **how the moon looks**, mirrored in the southern hemisphere: phase events, moonlit cells in the 📊 bar, the week's moon strip · 🌛 moonrise · 🌜 moonset · 🌝 moon up · 🌙 crescent · 🔴 lunar eclipse |
| **Sky** | 🪐 a planet (named in text) · 🌠 meteor shower |
| **Year** | 🌱 spring · 🌻 summer · 🍂 autumn · ❄️ winter (equinoxes and solstices) · 🌡️ meteorological season · ⏳ cross-quarter · 🌍 perihelion/aphelion · ⏰ clock change · 📈/📉 weekly summary · ⚖️ 12 hours of daylight · 🗓️ progress; facts and milestones use the symbol of what changes (🌅 sunrise turning, 🌇 sunset turning, 🔆 daylight, 🌞 midnight sun, 🌚 polar night, 🌃 fully dark nights, 🏙️ twilight all night) |
| **Weather** | ☀️ clear · 🌤️ mostly clear · ⛅ partly cloudy · ☁️ overcast, and a sight cloud hides · 🌫️ fog · 💧 drizzle · 🌧️ rain · 🌦️ showers · ⛈️ thunder · 🌨️ snow |
| **Progress** | 🔵 done · 🟠 today or this week · 🔘 to come (from day-of-year-calendar, unchanged) |
| **Graphs** | 🟨 light · 🟦 dark in the 📊 bar · `–●–` year track (en dashes, one marker) · week moon strip: seven phase emoji, Monday→Sunday, in the weekly summary and moon events (`🌘🌘🌑🌒🌒🌒🌒`) |

Rules:
- An emoji appears in a title only as its kind's symbol.
- Words always follow the symbol: no emoji-only lines except graphs.
- Directions are compass points with bearings (`ESE 123°`).
- Heights are words, `low` (under 15°), `halfway up` (15–50°), `high` (over
  50°), with fists at arm's length in full (a fist is about 10°).
- How easy something is to see is a word, never a number.
- Every symbol and graph cell was chosen to read on light and dark
  backgrounds and to stay distinct for common colour blindness (lessons from
  the 📊 bar and progress dots). Twilight colours stay out of the bar (user
  decision, 2026-12-01).

### Colours (the page)

The page's SVG day timeline and month grid use the same meanings as the
emoji:
- daylight yellow, night blue (the 📊 pair);
- a civil → nautical → astronomical gradient that only the page can draw;
- golden amber and blue-hour blue for the photo hours;
- moon silver, with planets as labelled dots.

Light and dark themes come from Pico (`prefers-color-scheme`). The palette is
checked with the dataviz skill's contrast and CVD validator before M2 ships.

### Above the fold, and line folding

Most views show only the title and the time: month and week grids, agenda
lists, notifications and Google's chips. Popovers show the first few
description lines. So:
- **Title:** the kind's symbol and its name, plus the one figure that matters
  when there is one:
  - `🔆 8h 48m daylight (37%)`, `🪐 Jupiter, very bright`;
  - `🌠 Geminids, ~40 an hour`, `🕶️ Partial solar eclipse, 38%`.

  Short enough for month view, as before. Instants don't repeat their time:
  the calendar shows it.
- **Description order:**
  1. `💡` practical line;
  2. 📊 date and bar;
  3. the timeline (its own line marked 👉);
  4. the half-day summary line;
  5. `full` only: notes under timeline lines, year track, extremes, rank,
     ℹ️ About, ⚠️ safety.

  The ⚠️ line moves to the top for solar eclipses.
- **Line width:** every non-prose line fits 274.4 pt. That's why timeline
  lines stay terse (`22:43 🪐 Jupiter, E`), and brightness and detail live in
  the planet's own event or in `full`.
- **iCalendar folding:** ical-generator folds at 75 octets. A scratch test
  (2026-12-10) gave no line over 75 octets and emoji intact after unfolding,
  and an instant came out as `DTSTART` only (zero length). The width test
  unfolds and unescapes before measuring, as both old projects did.

## Which event carries what

Subscribing to fewer kinds never loses information: fewer calendar entries,
the same facts. Each timed event's timeline covers its half of the solar day
and includes the moments of unsubscribed kinds:
- **Morning events** (any dawn, sunrise, morning golden or blue hour) cover
  solar midnight → solar noon: planets still up, the dawn twilights, blue and
  golden hour, sunrise with bearing and shift, **noon with the sun's height**,
  then the **daylight summary** (`🔆 8h 48m daylight, 1m 12s shorter`).
- **Evening events** (any dusk, sunset, evening golden or blue hour, dark,
  night) cover solar noon → the next sunrise: sunset, the dusk twilights, dark
  sky (moonless or not), planets as they appear, the moon, then the **night
  summary** (`🌑 15h 12m night`). Moments after midnight sit under the next
  date's header.
- **Daylight and Night events** carry the whole of their period. **All-day
  and sky events** carry their own facts plus the date's 📊 bar.
- When several subscribed events share a half-day, each shows the same
  timeline with its own line marked. In `full`, the numbers (year track,
  extremes) go only on the event nearest sunrise (morning) or sunset
  (evening), as before.

## Before → after (Bergamo, Dec 8–9 2026, real values)

**Before: old 🌇 Civil dusk** (16:37–17:11, 1,213 characters, 37 lines).
Schedule, sun, 📊, the night's numbers with year track and ranks, the moon
section with `New Moon at 01:51`, and About.

**After, civil-twilight-only subscriber: 🌅 Dawn, lean** (07:15–07:49):
daylight and noon come with it.
```
💡 First light 07:15: from now you can see outdoors without a torch.
📊 Tue 8 Dec
🟦🟦🟦🟦🟨🟨🟨🟨🟦🟦🟦🟦
🪐 Jupiter, S, until 07:25
🪐 Mars, S, until 07:12
04:31–07:31 🪐 Venus, SE
06:02–06:38 🌃 Astronomical dawn
06:38–07:15 ⚓ Nautical dawn
👉 07:15–07:49 🌅 Dawn
07:15–07:28 📷 Blue hour
07:28–08:39 📷 Golden hour
07:49 ☀️ Sunrise ESE 123°, 1m later
12:14 ☀️ Noon, 22° high
🔆 8h 48m daylight, 1m 12s shorter
```

**After, the same subscriber: 🌇 Dusk, lean** (16:38–17:12):
```
💡 Last light 17:12: after it you need a torch, and lights on bikes and cars.
📊 Tue 8 Dec
🟦🟦🟦🟦🟨🟨🟨🟨🟦🟦🟦🟦
15:49–16:59 📷 Golden hour
16:38 ☀️ Sunset WSW 237°
👉 16:38–17:12 🌇 Dusk
16:59–17:12 📷 Blue hour
17:12–17:49 ⚓ Nautical dusk
17:16–00:50 🪐 Saturn, S
17:49–18:25 🌃 Astronomical dusk
18:25–06:03 ✨ Dark sky, no moon
22:43 🪐 Jupiter, E
23:49 🪐 Mars, E
Wed 9 Dec
01:52 🌑 New Moon, not visible
04:31 🪐 Venus, ESE
🌑 15h 12m night
```
- These are real naked-eye windows from Astronomy Engine, not rise and set
  times. Saturn is visible 17:16–00:50, highest at 19:45 (45° S). Jupiter,
  Mars and Venus show from 22:43, 23:49 and 04:31, until the dawn sky drowns
  them out (07:12–07:31).
- Mercury is too close to the sun that night, so it isn't listed. The moon
  (0.7% lit, 9.5° from the sun) isn't listed either.
- `detail=full` adds a short note under each twilight line ("Horizon fades as
  more stars appear"), the year track, extremes, rank and ℹ️ About.

**After: 🌑 New Moon** (instant, Wed 9 Dec 01:52, Google's minute):
```
💡 Not visible: the darkest nights of the month, the best for stars.
🌘🌘🌑🌒🌒🌒🌒
Moonrise 08:35 · Moonset 16:32
```

**After: W50, Day 343, 93%** (day, Wed 9 Dec): day-of-year-calendar's blocks
unchanged (`Week 50: 42% done, 4 days left` + dots, then month, quarter,
year), plus `❄️ 12 days to the winter solstice`.

M2 renders all of these from the real code. Every line passes the 274.4 pt
width test, and the plan's mockups are checked against the output; a mockup
line that doesn't fit gets shortened, not wrapped.

## Lessons carried over

From both repos' docs, tests and the project memory:
- **Width:** data lines fit macOS Calendar's popover, 274.4 pt of the 15 pt
  system font. Emoji are 21 pt; digits are counted at their widest (9.42 pt).
  Only prose (ends in "." or is over 60 characters) wraps. The CoreText width
  table and the test are ported, shared with the `progress` port; the
  2024–2035 sweep is kept.
- **Polar:** midnight sun and polar night bounded by solar noon/midnight;
  their own facts. Polar years drop ranks and dated extremes.

### Revisited (the user opened these five to change)

- **Emoji: kept, and made robust.**
  - Kept: only emoji line up in proportional fonts, and the colours already
    chosen read in light and dark mode and for colour-blind readers.
  - New: the coherent symbol set ("Design system") with one meaning per
    symbol (two old clashes fixed: 🌌 and 🟠/🔵).
  - New: a test (`emojibase-data` 18, a dev dependency) that every symbol is a
    fully-qualified emoji with its variation selector (☀️ ❄️ ⚠️ ⚖️ 🌡️ 🕶️
    ℹ️ never fall back to text glyphs) and comes from Emoji 13 or earlier, so
    older phones draw it.
- **📊 bar: moonlit nights.** Still one row of twelve 2-hour cells, the
  winner per cell, no labels, 🟨 for daylight. A night cell now shows **the
  phase emoji when the moon is up for most of it and at least 20% lit**, and
  stays 🟦 only when the night is truly dark. Real Bergamo bars:

  | Date | Old (identical all December) | New |
  |---|---|---|
  | Dec 8, new moon | 🟦🟦🟦🟦🟨🟨🟨🟨🟦🟦🟦🟦 | 🟦🟦🟦🟦🟨🟨🟨🟨🟦🟦🟦🟦 |
  | Dec 17, first quarter | 🟦🟦🟦🟦🟨🟨🟨🟨🟦🟦🟦🟦 | 🟦🟦🟦🟦🟨🟨🟨🟨🌓🌓🌓🌓 |
  | Dec 24, full moon | 🟦🟦🟦🟦🟨🟨🟨🟨🟦🟦🟦🟦 | 🌕🌕🌕🌕🟨🟨🟨🟨🟦🌕🌕🌕 |
  | Dec 31, waning | 🟦🟦🟦🟦🟨🟨🟨🟨🟦🟦🟦🟦 | 🌗🌗🌗🌗🟨🟨🟨🟨🟦🟦🟦🟦 |

  The bar now tells dark nights from moonlit ones, and when, which matters for
  stars, walks and photos. Twilight still gets no cells (the user's
  2026-12-01 decision stands). Shares still add up to 100%, and 23- and
  25-hour days are stated.
- **Day assignment: the solar-day rule stays**, because the evidence needs
  it. A date's sunrise, sunset and twilights belong to the solar day whose
  transit is nearest local noon. At Reykjavik on Jun 21 the sunset is at 00:04
  on Jun 22, and a midnight-to-midnight rule would hand Jun 21 the previous
  evening's sunset and give Jun 22 two sunsets. This internal pairing rule
  never shows; what shows is the civil date, and any moment on another date
  carries it.
- **Wall-clock arithmetic: Node 26's native Temporal** replaces both the old
  `LocalDate` class and Luxon. It's the standard API, with no dependency:
  `ZonedDateTime.add({days: 1})` keeps the wall time across DST, and day
  lengths come out as 23 or 25 hours (checked 2026-12-10 on Node 26.13:
  Europe/Rome 2026-03-29 measures 23 h). Node 26 is the active LTS (support
  to April 2029), so the runtime moves from 24 to 26.
- **Titles: plain words first, the one figure that matters, no jargon where
  a plain word exists.**

  | Kind | Old | New |
  |---|---|---|
  | civil twilight | 🌅 Civil dawn / 🌇 Civil dusk | 🌅 Dawn / 🌇 Dusk (what people call it; the 💡 line gives first/last light) |
  | nautical, astronomical | ⚓ Nautical dusk / 🌌 Astronomical dusk | ⚓ Nautical dusk / 🌃 Astronomical dusk (no plain equivalent; the 💡 line explains) |
  | daylight / night | 🔆 8h 48m daylight (37%) / 🌑 15h 12m night (63%) | 🔆 8h 48m daylight / 🌑 15h 12m night (the share moves to the description; month view shows the length whole) |
  | sunrise, sunset, noon | — | ☀️ Sunrise / ☀️ Sunset / ☀️ Solar noon (the calendar shows the time) |
  | phases | 🌕 Full Moon | 🌕 Full Moon, plus `· supermoon` / `· blue moon` when it applies |
  | moon up | — | 🌔 Moon up, 78% |
  | planets | — | 🪐 Jupiter (Venus and Jupiter add `, brilliant` / `, very bright`) |
  | showers | — | 🌠 Geminids, ~40 an hour |
  | alignments | — | 🧭 Sunset along Via Roma, using a **name** from config (`"align": [{"bearing": 237, "name": "Via Roma"}]`), else 🧭 Sunset at 237° |
  | facts | 🌇 Sunsets start getting later | unchanged (already plain) |
  | progress | W50, Day 343, 93% | unchanged |

  Titles stay short enough to show whole in month view. A twilight's title
  still says morning or evening (dawn, dusk), as before.
- **Facts:** an event states facts about its own day only; a fact about
  another day gets its own event. New rule from this bug: a moment on another
  date always shows its date.
- **Google is the main client:** Apple sees Google-subscribed feeds through
  Google; Google drops VALARMs; it polls every ~6 h and never sends
  `If-None-Match`. So feed size matters more than ETags, gzip always applies,
  and `REFRESH-INTERVAL`/`X-PUBLISHED-TTL` are set.
- **Two rounds of alarm work were invisible (2026-12-03)** because no Apple
  client fetched the feed. Alarms now go only into feeds meant for a direct
  Apple (iCloud) subscription, or as Google alert instants, and the server
  logs each client's user agent per feed, so it's visible who fetches what.
- **Cloudflare Worker:** it forwards only allowlisted request headers.
  Authorization, Cookie and Set-Cookie must be allowed for this host. Test live
  through the custom domain, not only run.app.
- **Cloud Run:** always free, no min instances, max 1 instance, 60 s
  timeout. Aim for 256Mi (Node).
- **The page:** strict CSP (`script-src 'self'`). Browser checks with
  `uvx --with playwright` and cached Chromium; `bypass_csp=True` only for
  `wait_for_function`. Geocoding through Nominatim from the browser.
- **Snapshot tests:** byte-for-byte golden feeds caught regressions in both
  repos. Kept as `t.assert.snapshot`, with DTSTAMP masked.
- **Process:**
  - before/after renders for presentation changes;
  - commit with the noreply email (`530992+mbologna@users.noreply.github.com`);
  - Docker on this Mac mounts only `$HOME`, so scratch files go under
    `~/.cache`;
  - merge, don't release (the Monday cron tags);
  - a public repo keeps CI minutes free.

## Architecture

One computed model of a date feeds every output.

### Reuse first

The rule: reuse any library that works, is respected and is kept up to date;
write code only for almanac's own logic (which events, when, what they say).
Checked on npm on 2026-12-10 (version, last publish, weekly downloads):

| Need | Library | Status |
|---|---|---|
| Astronomy (place-dependent) | `astronomy-engine` 2.1.19 | MIT, no dependencies, 520k/week. Last release Dec 2023, last commit Jan 2025: stable rather than active. Kept because it's the most complete and best tested, and having no dependencies means nothing to patch. The reference suite guards it. Fallback for a single function: `astronomia` 4.3.1 (Meeus, maintained Dec 2026) |
| Global instants | JPL DE442 via skyfield, once, in `tools/gen-instants.py` (old project's proven calls) | a committed table, never regenerated |
| HTTP server, routing, middleware | `hono` 5.0.1 + `@hono/node-server` 2.1 | MIT, 123M/week, released this week. Built in: `bearerAuth`, signed cookies (`setSignedCookie`), `secureHeaders` (CSP, Referrer-Policy), `compress`, `etag`, `logger` |
| API schemas, validation, OpenAPI | `@hono/zod-openapi` 1.6 + `zod` 4.6 | MIT, 5.6M and 476M/week. Routes are declared once with Zod schemas, which validate requests and generate `/v1/openapi.json` |
| API explorer | `@scalar/hono-api-reference` 0.12 | MIT, 2M/week. An interactive "try it" UI on the OpenAPI document, served at `/docs` behind the page cookie |
| Config validation | `zod` | the same schemas, with clear error paths |
| iCalendar | `ical-generator` 11.1 | MIT, 1.1M/week, released Dec 9. Folding, escaping, all-day, X-WR-CALNAME, refresh TTL |
| Dates, zones, DST, ISO week, day of year | **`Temporal`, built into Node 26** | the standard API, no dependency; replaces Luxon (checked on Node 26.13: DST-safe `add({days: 1})`, 23-hour Mar 29 in Europe/Rome) |
| QR codes | `uqr` 0.1.3 (UnJS) | MIT, 12.6M/week, SVG output, no dependencies |
| Page | Hono JSX (server-rendered, no front-end build) + `@picocss/pico` 2.1 | MIT. A small static `copy.js` is the only client script, so the strict CSP stays |
| CLI, tests, snapshots | Node built-ins: `util.parseArgs`, `node:test`, `t.assert.snapshot` | no dependency |

**Rejected:**
- `sweph`: Swiss Ephemeris is AGPL without a paid licence, a native addon,
  and now marked legacy; the official `swisseph3` is 0.0.1.
- `suncalc`: low precision.
- `astronomy-bundle`: last release 2024, 600 downloads a week.
- `qrcode`: its release cadence is slower than uqr's.

**New code stays limited to:**
- the event catalog, naked-eye rules and texts;
- the day-of-year port;
- the Yallop crescent formula (no maintained library);
- the meteor-rate formula;
- a log printer that masks feed keys;
- glue.

```
src/
  sky/          place.ts, solar-day.ts, sun.ts, moon.ts, planets.ts, eclipses.ts (local solar),
                visibility.ts (the naked-eye rules and sky= limits, one place, sourced constants),
                showers.ts (+ IMO table), darkness.ts (dark, moonless, Milky Way core), crescent.ts
                (Yallop), alignments.ts (sun on a bearing), instants.ts (reads tables/instants.json:
                phases, seasons, cross-quarters, lunar eclipse contacts, perihelion/aphelion, lunar
                perigee/apogee; binary search), tables/instants.json
  calendar/     progress.ts (port of day-of-year-calendar), clocks.ts (DST changes from the zone)
  model/        day.ts (DayFacts per place+date, LRU-cached), timeline.ts, events.ts (Instant | Period | Day)
  render/       ical.ts (events → ical-generator), text.ts (lean/full), strings.ts, width.ts
  config.ts     zod schema for ALMANAC_CONFIG / ALMANAC_CONFIG_FILE; feed keys (HMAC, node:crypto)
  http/         app.ts (Hono: secureHeaders, compress, etag, masked logger), api.ts (@hono/zod-openapi
                routes + /v1/openapi.json), docs.ts (Scalar at /docs), page/*.tsx (Hono JSX + Pico:
                feeds, day, month), feeds.ts
  cli.ts        util.parseArgs: day, now, feed, check-config; serve when given no subcommand
  main.ts
test/           unit, reference (old-project fixtures), usno, google-phases, snapshots, width
tools/          gen-instants.py (uv inline script, skyfield + DE442 fetched at run time), export-reference.py,
                compare.js, measure-widths (macOS CoreText)
```

### Subscribing: named feeds from config, not URLs full of parameters

With one user there's no reason to encode a subscription in a long query
string. The owner describes the feeds once, in config.
- **`ALMANAC_TOKEN`** (required; the server won't start without it).
- **`ALMANAC_CONFIG`** (inline JSON) or **`ALMANAC_CONFIG_FILE`** (a mounted
  file or secret). It's validated at startup, and an error names the bad field
  and stops the server.
- **`PORT`.**

```json
{
  "place": { "name": "Bergamo", "lat": 45.69, "lon": 9.67, "tz": "Europe/Rome", "elev": 0 },
  "sky": "suburban",
  "detail": "lean",
  "align": [237],
  "feeds": {
    "sun":  { "title": "Almanac · Sun",  "events": ["sunrise", "sunset", "civil-dawn", "civil-dusk"] },
    "moon": { "title": "Almanac · Moon", "events": ["phases", "lunar-eclipse", "moonup", "crescent"] },
    "sky":  { "title": "Almanac · Sky",  "events": ["solar-eclipse", "showers", "planets", "moonless"] },
    "year": { "title": "Almanac · Year", "events": ["seasons", "crossquarter", "clocks", "facts", "milestones", "progress"] },
    "apple-alarms": { "title": "Almanac · Alarms", "events": ["civil-dusk", "showers", "lunar-eclipse", "solar-eclipse"],
                      "alarms": { "civil-dusk": 30, "showers": 60, "lunar-eclipse": 30, "solar-eclipse": 30, "day": "09:00" } },
    "google-alerts": { "title": "Almanac · Alerts", "mode": "alerts",
                       "alerts": { "sunset": 30, "planets": 0, "lunar-eclipse": 30, "solar-eclipse": 60 } }
  }
}
```

- **Alarms (Apple):** `alarms` maps a kind to minutes before its start. `day`
  sets a clock time for the feed's all-day events (`-P1D` + time for "the day
  before" is allowed). Subscribe this feed in Apple Calendar → File → New
  Calendar Subscription → Location iCloud, with **Remove Alerts off** and
  auto-refresh every 5 min to 1 hour. The dashboard shows these steps next to
  the feed.
- **Alerts (Google):** a `mode: alerts` feed emits, for each listed kind, an
  instant at the event's start minus the lead (`🌇 Sunset in 30 min`, with
  the practical line), and nothing else. In Google Calendar set that
  calendar's notification to "at time of event" (0 min) and give it its own
  colour. Whether Google still notifies for a calendar hidden from the grid is
  checked in M2. If it does, the duplicates can stay out of sight.

- **Feed URLs:** `https://<host>/feeds/<key>/<name>.ics`, where
  `key = base64url(HMAC-SHA256(token, name))[:22]`.
  - No query string, and the master token never sits in Google's stored URL.
  - A leaked feed URL exposes one read-only feed, never the API or the page.
  - Rotating the token rotates every feed URL.
- **Edits never mean re-subscribing.** Changing a feed's events, detail, the
  place or `align` is a config change and a redeploy. The URL stays, and Google
  picks up the new content at its next poll. Google can't edit a subscription
  URL, so this is the main win.
- **No config:** a deployment without `feeds` serves one feed, `almanac`, with
  the default events, so a fresh self-hosted instance works with just a token
  and a place.
- **No query overrides on feeds.** Exploring other places, dates or event
  mixes is the API's job.

### Access
- `/health` is the only open path.
- `/feeds/<key>/<name>.ics`: the HMAC key in the path (constant-time
  compare).
- `/v1/*`: `Authorization: Bearer <token>`.
- The page: a one-field token form sets an HttpOnly, Secure, SameSite=Strict
  cookie (an HMAC of the token and an expiry, no server state).
- A wrong token or key gets 401 after a fixed delay.
- Secrets are never logged; `Referrer-Policy: no-referrer`; strict CSP.

### API: self-describing, explorable
- Every route is declared once with `@hono/zod-openapi`. The same Zod
  schemas validate requests and generate `GET /v1/openapi.json`, so the docs
  can't drift from the code.
- `GET /docs`: Scalar's interactive reference, a "try it" for every endpoint
  with example values and generated curl. It's behind the page cookie, and the
  Bearer token is filled from the session, never shown.
- `GET /v1/day?date[&lat&lon&tz&elev&sky]`: DayFacts plus the timeline.
- `GET /v1/month?month=YYYY-MM[&place…]`: per-day daylight, moon phase, lit
  share, highlights.
- `GET /v1/events?from&to&events[&place…]`: any event mix as JSON, rendered
  exactly as a feed would.
- `GET /v1/now[?place…]`: positions now, what's visible now, the next events
  (the briefing script).
- `GET /v1/feeds`: the configured feeds, each with its URL, webcal URL and
  Google "add" link.
- **Place parameters** default to the configured place; any other place can be
  explored without touching the config.

### The page (owner only)

A dashboard instead of a public feed builder:
- **Feeds:** each configured feed with its events, the next 7 days as they'll
  appear in the calendar (lean or full), and subscribe helpers: a
  `webcal://` link, Google Calendar's "add by URL" link, a copy button, and a
  QR code (SVG rendered on the server by `uqr`).
- **Day:** the SVG timeline of any date, with arrows to step through days.
- **Month:** a grid of daylight length, moon phase and highlights.
- **API:** a link to `/docs` (Scalar).

All of it is server-rendered with Hono JSX and styled by Pico CSS; the only
client script is a static `copy.js`.

### CLI in the same image

`almanac` with no arguments serves. Its subcommands print to the terminal
without a server:
- `almanac day [date]`: the timeline as it appears in events;
- `almanac now`: what's up and visible now;
- `almanac feed <name> [--days 7]`: the ICS, for checking a config change
  before deploying;
- `almanac check-config`: validate the config and exit.

Example: `docker run --rm -e ALMANAC_CONFIG="$(cat config.json)" ghcr.io/mbologna/almanac day 2026-12-08`.

## Delivery

One branch and PR per item; merge commits; Conventional Commits; no
attribution trailers; no out-of-band releases.

**M0 Bootstrap**
- Create the public repo `mbologna/almanac` (user confirms).
- Skeleton in the shape of python-app-template: README sections (badges,
  Development, Why not an existing tool, Versioning, Licence); AGENTS.md;
  CLAUDE.md → AGENTS.md; renovate preset; commitlint; `package.json`
  (`private`, `type: module`, engines); strict tsconfig.
- CI: node-ci with `coverage_fail_under`; docker-ci (`image_name: almanac`, a
  smoke test that fetches `/health` and a 7-day feed with a test token);
  auto-release.
- Dockerfile: distroless Node 26, uid 1000; node-ci with `node_version: "26"`.
- `doc/plan.md` = this plan.
- Move the scratch scripts into `tools/`.
- **Infra PR (Codeberg)**:
  - `terraform/almanac` stack: new project, `cloudrun-calendar` module, WIF for
    `mbologna/almanac` (consider `assertion.repository_id`), env and secret
    for `ALMANAC_*`;
  - add the project to `artifact-registry/variables.tf:17` and
    `cloudbuild/variables.tf:28`;
  - billing link cap: 5 projects, 4 in use; this makes 5, back to 4 after M5;
  - `feeds.tf` `feed_hosts` gets `almanac` plus an origin binding;
  - `feeds-worker.js`: POSTS, BEARER, backends, and Cookie and Set-Cookie
    forwarding;
  - Gatus on `/health`.
- After the first push, the user makes the ghcr package public.

**M1 Astronomy core and parity**
- `src/sky/*`.
- `tools/gen-instants.py` writes `instants.json`.
- `tools/export-reference.py`, run once in the old repo, writes compressed
  fixtures. Asserted tolerances:
  - 5 s and 0.5′ below 60° latitude (measured worst: 4 s, Helsinki);
  - 65 s and 16′ on polar grazing days (measured worst: 53 s, Tromsø);
  - existence and order only at |lat| > 89°;
  - phases and seasons from the table: exact against DE442 fixtures;
  - existence equal on every day;
  - `elev` checked against Astronomy Engine's own model.
- Google parity: at least 135 of 148 phases equal to the minute, every miss
  within one minute.
- **Reuse of the old tests** (251 in sunrise-sunset-calendar plus
  day-of-year-calendar's suite): the cases (inputs, places, dates, edge
  conditions) and their expected *values* are reused. Strings aren't, because
  the text changes.

| Old test | In almanac |
|---|---|
| `tests/accuracy/*` (USNO equinoxes 2024–2030, phases 2026, moonrise/set) | ported as-is, same tolerances: ±60 s, ±30 s |
| `tests/fixtures/reference_locations.py` + `tests/reference/test_bergamo_reference.py` | **rebuilt from the USNO API** (`tools/fetch-usno.js`, recorded JSON) for the same 15 place-dates plus Bergamo and the 46 corpus places at the solstices and equinoxes. The wrong timeanddate values for Tromsø, Quito, Sydney and Reykjavik are dropped. Tolerance ±60 s for sun and twilight |
| Recorded output `tests/golden/corpus/*` (431 responses, 46 places) | **values extracted** into `test/reference/old-events.json.gz` (every event boundary, polar substitutes marked). Asserted: ≤ 60 s everywhere, ≤ 2 s for 90% of them, polar substitutes at solar noon/midnight; at \|lat\| > 89° only existence and order (see the evidence) |
| `tests/unit/test_solar_calculations.py`, `test_periods.py`, `test_astronomy_search.py` (solar-day assignment, polar day/night, dip, date line) | scenarios ported as property tests on `solar-day.ts`, `sun.ts`, `moon.ts`; Reykjavik midsummer added |
| `tests/integration/test_dst_transition.py`, `test_timezones.py` (23/25 h days, changes at midnight) | scenarios ported (Temporal zones); shares still add up to 100% |
| `tests/unit/test_format.py` (durations, shares, rounding) | ported where the format survives (durations, shares); rounding cases flip from truncation to nearest minute |
| `tests/golden/test_width.py` + `widths.py` (both repos) | ported as-is: the same width table as JSON, the same 274.4 pt rule, run on every snapshot |
| day-of-year-calendar `test_functions.py`, `test_golden.py` (8 dates), `test_width.py` (2024–2035) | ported as-is: the `progress` text keeps its format, so its golden files stay valid byte for byte for the description body |
| `tests/test_app.py`, `test_api.py`, `test_entry_point.py`, `test_icalendar_output.py` (HTTP, tokens, ETag, alerts, ICS writer) | replaced: the new HTTP and auth design gets its own tests; ICS folding is covered by ical-generator plus our unfold-and-measure test |
| `tests/integration/test_calendar_feed.py` (64: which event carries what, polar text, moon lines) | behaviours re-specified for the new carry rules ("Which event carries what") and re-asserted on snapshots; the polar and moon cases keep their dates and places |

**M2 Feed, API and page; side by side**
- DayFacts, timeline, all `sun`/`twilight`/`photo`/`moon` kinds plus `dark`,
  `moonrise`/`moonset`/`moonup`; lean and full text; the iCal writer; HTTP;
  `/v1`; the page.
- Width test; snapshots for a dozen feeds (polar, both hemispheres, DST, the
  date line).
- Check that Google Calendar shows a zero-length instant properly; if not,
  fall back to a 1-minute event and note it.
- Alarms, checked live:
  - the `apple-alarms` feed subscribed in Apple Calendar via iCloud (Remove
    Alerts off) rings on the Mac and the iPhone at civil dusk −30;
  - the `google-alerts` feed with "at time of event" notifies on the phone;
  - test whether it still notifies when the calendar is hidden from the grid,
    and record the result in `doc/alarms.md`;
  - server logs show each feed's user agent (Apple's `iCloudCalendar` /
    `dataaccessd` vs `Google-Calendar-Importer`).
- Practical notes: every kind has a `💡` line, and the snapshot tests cover
  each one with real times.
- `config.ts` (Zod, HMAC feed keys); the API on `@hono/zod-openapi` with
  Scalar at `/docs`; the dashboard (Hono JSX + Pico: feeds with 7-day preview
  and subscribe helpers, day, month); the CLI.
- Deploy with the user's four-feed config as a Secret Manager secret
  (`ALMANAC_CONFIG_FILE`). The user subscribes to the four feeds from the
  dashboard, next to the old feeds, for a week.

**M3 Sky and year events**
- `solar-eclipse`, `showers`, `planets`, `seasons` (+ perihelion and
  aphelion), `clocks`, `facts`, `milestones`, `week`.
- `facts`: port the old `year.py` rules (`year_summary`, `year_day_facts`,
  `day_runs`). Tests assert the old dates from the recorded output for all 46
  places: every fact kind on the same date. Measured for the turning points
  (earliest and latest sunrise and sunset) with Astronomy Engine: 140 of 140
  identical (2026-12-10).
- `moonless`, `milkyway`, `crescent`, `crossquarter`, `align`; the countdowns
  in `progress`.
- `sky/visibility.ts` holds the naked-eye rules in one place (minimum height,
  sky darkness per brightness, `sky=` limits, meteor-rate formula, eclipse
  threshold), each constant with its source. Tests:
  - Bergamo Dec 8–9 2026 gives the windows above;
  - Mercury is absent that night and present near its 2026 greatest
    elongations;
  - no Milky Way event for `sky=suburban`;
  - Geminids 2026 at Bergamo with `sky=suburban` give about the expected
    hourly rate;
  - no solar eclipse event under 10% covered.
- Tests:
  - `align=299` for Manhattan (40.75, −73.99) hits the AMNH-published 2026
    Manhattanhenge dates (fetched as a fixture);
  - crescent first sightings match published Yallop predictions for a few 2026
    lunations;
  - the Milky Way season at 45°N runs about Feb–Oct and never in Dec;
  - perigee and apogee match the DE442 table.
- Page: month view and `/v1/month`.
- `progress`: port day-of-year-calendar (about 580 lines), its golden
  fixtures, notable days and width sweep.

**M4 Cutover**
- Briefing: `~/Code/shortcuts/src/shortcuts/briefing.py:29` → `/v1/now`; the
  token file `sunrise-sunset.txt` → `almanac.txt` (iCloud › Shortcuts ›
  secrets); comments at :224, :325.
- The user deletes the three old subscriptions: sunrise-sunset-calendar,
  day-of-year-calendar, Google "Phases of the Moon". Do this after a week in
  which almanac's phases match Google's minute (or are the more accurate DE442
  minute) and progress matches day-of-year-calendar.
- Blog (`~/Code/michelebologna.net/content/posts/2026/`):
  - `sunrise-sunset-icalendar.md` (:23, :30, :46, :116, :131, :138–144) plus
    the "rebuilt as almanac" note;
  - `homelab-always-free-tiers.md:31`;
  - `from-wordpress-to-hugo-and-cloudflare-pages.md:241` (both calendars);
  - `one-renovate-preset-forty-repositories.md:189`.

**M5 Delete everything old** (each destructive step confirmed by the user at
the time)
1. **Infra PR**:
   - `feeds.tf:47`: drop both old hosts (removes their AAAA records and Worker
     routes);
   - `feeds.tf:50-55` remote state and `:94-95` binding;
   - `feeds-worker.js`: POSTS and BEARER entries, `backends()` (:113-114),
     `dayOfYearHealth` (:221-224, :414), comments (:4-5, :9, :25, :49, :455);
   - `records.tf:55`;
   - delete `terraform/sunrise-sunset-calendar/`;
   - remove the old project from `artifact-registry/variables.tf:17` and
     `cloudbuild/variables.tf:28`;
   - `modules/cloudrun-calendar/main.tf:1-3` comment; `scripts/tofu-cloudrun.sh:25`;
   - Gatus `apps/gatus/overlays/hotel/config.yaml:110, 125-137`;
   - docs: AGENTS.md :69, :146; SECRETS_ROTATION.md :237, :413, :417;
     gcp-services.md :7, :13, :15, :46, :52, :62, :118, :182, :340;
     dns-and-network-architecture.md :550, :568-589; clients/README.md:146;
     maintenance-windows.md :695, :699; update-policy.md:159. The historical
     audit stays.

   Apply dns, AR and cloudbuild.
2. **GCP**: `gcloud projects delete sunrise-sunset-calendar-gcp`. It isn't
   managed by tofu, and the WIF pool has `prevent_destroy`. Delete
   `gs://infra-cove-tfstate/sunrise-sunset-calendar-gcp/` and the cached
   images in the `infra-cove` Artifact Registry remote.
3. **GitHub**:
   - `gh repo delete` mbologna/sunrise-sunset-calendar and
     mbologna/day-of-year-calendar (Pages goes with it; needs the
     `delete_repo` scope);
   - delete the ghcr package `sunrise-sunset-calendar`;
   - narrow or regenerate the `github_token_readonly` PAT to
     reddit-rss-fetcher.
4. **Other repos**: `dotgithub` `gcp-deploy.yml:8`, `renovate-config.json:394`;
   `python-app-template/.claude/scheduled_tasks.json:6`.
5. **Local**:
   - remove both checkouts and their worktree dirs, after `git status`,
     `git stash list` and unpushed checks;
   - move the still-useful memories (rewritten for almanac) to the almanac
     project memory; delete the old memory dir.
6. **Final sweep**: grep `~/Code`, the infra checkout and the blog for
   `sunrise-sunset-calendar`, `sunrise_sunset`, `day-of-year-calendar`. Only
   historical notes may remain.

## Verification

- `npm test` (coverage gate), `tsc --noEmit`, pre-commit.
- The reference, USNO, Google-phase, width and snapshot suites are all green.
- Bergamo Dec 8–9 2026 renders as in "Before → after": dusk lean about
  420 characters; New Moon instant at 01:52 Dec 9; progress `W50, Day 343,
  93%`.
- Size: civil-only lean for 430 days under 400 KB (old: 1.4 MB). Cold render
  under 500 ms on Cloud Run.
- Access:
  - every path but `/health` returns 401 without a valid feed key, Bearer
    token or cookie, including a feed key for another feed name;
  - the server won't start without `ALMANAC_TOKEN` or with an invalid config
    (the error names the field);
  - secrets never appear in logs (feed keys masked) or in Scalar's generated
    curl lines.
- Config edits: changing a feed's events and redeploying keeps its URL;
  `almanac feed sun --days 7` shows the change before deploying.
- API docs: `/v1/openapi.json` validates against the OpenAPI 3.1 schema, and
  every endpoint answers from Scalar's "try it" at `/docs`.
- Dependencies: every runtime dependency is MIT and published within
  Renovate's age gate, with no known CVEs (`npm audit` in node-ci).
- Self-hosting: `docker run -e ALMANAC_TOKEN=… -e ALMANAC_CONFIG='{"place":…}'
  -p 8080:8080 ghcr.io/mbologna/almanac` gives a dashboard, an `almanac` feed
  and the API, following `doc/deploy.md` alone.
- Live, through `almanac.michelebologna.net`:
  - `/health` returns 200;
  - Google accepts all four feeds;
  - the page session survives the Worker;
  - `/v1/now` answers the briefing.

---

## Appendix: superseded in-place plan (saved at the user's request; not to be executed)

1. **PR 1** `fix(moon): say tomorrow for a phase after midnight in the night`:
   - `strings.py` `"moon"` gets `exact_tomorrow` (plus `MoonStrings`);
   - `describe.py` `format_moon_section()` (:98-101) picks it when
     `local(phase).date() > local(moon["night"][0]).date()`;
   - a `doc/events.md` bullet;
   - `test_calendar_feed.py:736` becomes `Full Moon tomorrow at 02:28`;
   - record the golden corpus again.
2. **PR 2** `feat(moon): add Moon up events from moonrise to moonset`:
   - flag `moonup=1` modelled on `photo` (commit 7d0371f): `app.py:407-414`,
     `:448-450`, `feed.py:59-68`, `strings.py:768-779`,
     `assets/script.js:152-166`, read with `enabled.get()`;
   - `moonup_events()` after `moon_events` in `_render`, from the cached
     `moon_rise_set`; UID `moonup` / `moonup-2`;
   - `moonup_text()`; a golden group; docs.
3. **Rename** to sky-calendar in place:
   - additive infra host;
   - GitHub repo rename (deploys break until WIF `github_repo` is updated);
   - infra stack and service rename (destroy and recreate);
   - app PR `refactor!: rename the project to sky-calendar` (copier answers,
     `git mv`, imports, pyproject, Dockerfile, ci.yml, docs, `uv lock`,
     corpus);
   - make the ghcr package public; the old domain serves the same feed for a
     while; re-subscribe; update `SUN_API`.

---

## Changes made while building (2026-12-10)

- **Hono 4.13, not 5.0**: 5.0.1 was published on 2026-12-10, inside the seven-day age gate; Renovate brings it later.
- **No Hono JSX**: Node's type stripping does not compile JSX, so the dashboard uses Hono's escaping `html` templates.
- **Scalar is vendored**: its Hono adapter loads the reference unpinned from jsdelivr. `@scalar/api-reference` is a dev dependency and the image serves its standalone bundle from `/assets`; Pico's stylesheet is handled the same way, which leaves 13 runtime packages.
- **Feed size**: the timeline inside every event costs space. A civil-only lean feed for 431 days is 602 KB raw and 78 KB gzipped (the old one was 1.4 MB raw), against the 400 KB raw target above. The server always sends gzip.
- **Calendar time zone removed**: with a calendar time zone set, ical-generator wrote floating local times; feeds use UTC instants.
- **Twilight bisection**: Astronomy Engine's altitude search misses a crossing the sun only just reaches at midnight (its documentation warns of this near a body's lowest point); `sun.ts` falls back to bisection.
- **Light nights belong to their evening** in both directions. The old feed did this for their start, and for their end only where its noon-declination shortcut happened to tip that way.
- **Alignment skyline**: `horizon` is the skyline's apparent height, and the event is the sun's centre on it. That reproduces the AMNH's 2026 Manhattanhenge from 42nd Street: May 28 at 8:14 pm, and July within a day.

## Changes after the first deploy (2026-12-11)

- **Instants end when they start**: Google drew an event with no DTEND as an hour (sunrise 07:52–08:52), so every instant now carries a DTEND equal to its DTSTART.
- **Twilight names**: a period is named for what it is: `🌅 Civil twilight`, `⚓ Nautical twilight`, `🌃 Astronomical twilight`. Civil dawn and dusk are the moments that bound civil twilight (USNO's terms).
- **No QR codes**: the owner subscribes from a computer, through Google Calendar, so the dashboard and `almanac feeds` show links only; `uqr` is gone.
- **Daily events**: a feed's `daily` kinds share one all-day event per date, titled with what the date holds and carrying the whole day's timeline; a feed that picks nothing sums up every timed kind. Google's "Phases of the Moon" works this way (an all-day event, `First quarter 11:56pm`).
- **Settings on the dashboard**: the place (Nominatim search or the browser's location; the zone from the coordinates with `@photostructure/tz-lookup`, CC0, no dependencies), the sky and each calendar's kinds, own or daily, plus adding and removing calendars. The server saves the document to `$ALMANAC_DATA/config.json` and reads it before `ALMANAC_CONFIG`; on Cloud Run that directory is a Cloud Storage volume. Feed URLs don't change, so no calendar needs subscribing again.
- **512 MiB on Cloud Run**: the settings volume needs the second generation environment, which refuses less; memory is billed only while a request runs.
- **Every twilight opens with its moment**: titles stay plain (`⚓ Nautical twilight`); the 💡 line opens with the moment on the dark side, where what you can see changes, and its time: first and last light, the horizon appearing and fading, night ending and falling (`💡 Horizon fades 17:49: the landscape goes dark; …`).
- **One complete description** (2026-12-12): the lean/full split is gone. Every event has its ℹ️ About, written afresh. Daylight and night titles carry their share again, and the old calendar's day and night numbers are back, reworked to look ahead: the change since yesterday, a track between the year's extremes, the turn ahead and the date as long on the other side of the solstice. They sit on the Daylight and Night events, or on the feed's event nearest sunrise or sunset. `detail` is accepted and ignored.
- **A dashboard that explains itself**: guidance and a terrain estimate (Open-Meteo) for the height; each sky option described by what you see, with a light-pollution map link; the browser's most accurate location, to 6 decimals; one choice per kind (off, own event, daily, both); removing and adding calendars say what they do; the URL replaces the subscribe buttons; the preview lists the week like a calendar's schedule, with types and descriptions.
- **Weather** (2026-12-14), superseding "Weather: out of scope" above: Open-Meteo's hourly cloud forecast decides, over the next three days, whether a sight can be seen. Hidden sights drop out of the feeds and the API; the rest give their clear spells. Times, eclipses and the moon stay. Google's refresh lag remains, so each line carries the forecast's issue time.
- **Unmistakable sights only** (2026-12-15): almanac lists what anyone sees easily. Planets brighter than magnitude 0, meteor showers from 20 an hour by eye, crescents of Yallop class A only. The Milky Way is gone; `milkyway` in a configuration is accepted and ignored.
- **Weather for every kind** (2026-12-18): sun alignments drop out when cloud hides the sun. Sunrise, sunset, noon, the twilights and the dark sky stay; a ☁️ line under their 💡 line says what cloud changes: no glare, soft shadows, darkness sooner, no stars.
- **Daily titles fit a month view** (2026-12-18): about 40 characters, rarest first, then the sun's span, planets, moon and day length while they fit; the description keeps everything.
- **Weather forecast events** (2026-12-20): a `weather` kind gives one all-day event per day for the next seven days from the same Open-Meteo call: temperatures, the weather that marks the day, when rain becomes likely, its morning, afternoon and evening, and a 💡 line. Clouds still decide the sights over three days only. `/v1/brief` has the day's weather.
- **Twilight under cloud** (2026-12-20): a twilight the forecast says cloud will hide drops out when the calendar has the matching sunrise or sunset, which then says when it gets light or dark under the cloud (the sun 4° down, a rule of thumb). Prompted by a rainy evening when civil dusk couldn't be seen.
- **One emoji, one concept** (2026-12-20): every emoji now stands for one thing. Before, ☀️ meant sunrise, sunset and noon; 🌅/🌇 meant both civil twilight and sunrise or sunset facts; ✨ meant the dark sky, the moonless hours and polar night; 📷 meant golden and blue hour; ☁️ meant overcast and the forecast; the season emoji marked cross-quarters; and the moon's look stood for moonrise, moonset, moon up, crescents and the night. Each now has its own (`src/render/symbols.ts`), the forecast lines open with 📡, and the dashboard gains a Symbols page and each kind's symbol in its settings.
- **Fewer options** (2026-12-25), superseding the alarms, alerts and alignment decisions above: feeds carry no alarms (Google drops them, and the owner sets reminders per calendar), alerts feeds and sun alignments are gone, and a kind is either its own event or a line in the daily event, no longer both. Old configurations parse: the fields are ignored and logged at startup.
- **Ready-made calendars** (2026-12-25): the dashboard opens on cards for Sun, Moon, Night sky, Year, Weather, Photo light and Day in brief, each switched on or off, with Add to Google and Add to Apple buttons (superseding links-only above: one click beats copying a URL into Google's "From URL" form); the kinds table moved under Customise, and the place under a one-line summary. Card names are the feeds' names, so the live sun, moon, sky and year URLs are unchanged.
