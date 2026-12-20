// Every user-facing word: titles, the 💡 practical lines, the notes under timeline lines and the
// About texts. Plain language for someone who isn't an astronomer; each data line fits the macOS
// Calendar popover (test/width.test.ts), prose may wrap.
import { MOON_PHASES, SYMBOLS as S } from "./symbols.ts";

export const TITLES = {
  sunrise: `${S.sunrise} Sunrise`,
  sunset: `${S.sunset} Sunset`,
  noon: `${S.noon} Solar noon`,
  "civil-dawn": `${S.civil} Civil twilight`,
  "civil-dusk": `${S.civil} Civil twilight`,
  dailyFirstLight: `${S.civil} First light $1`,
  dailyLastLight: `${S.civil} Last light $1`,
  "nautical-dawn": `${S.nautical} Nautical twilight`,
  "nautical-dusk": `${S.nautical} Nautical twilight`,
  "astro-dawn": `${S.astro} Astronomical twilight`,
  "astro-dusk": `${S.astro} Astronomical twilight`,
  dark: `${S.dark} Dark sky`,
  moonless: `${S.moonless} Dark sky, no moon`,
  "golden-morning": `${S.golden} Golden hour`,
  "golden-evening": `${S.golden} Golden hour`,
  "blue-morning": `${S.blue} Blue hour`,
  "blue-evening": `${S.blue} Blue hour`,
  clocksForward: `${S.clock} Clocks go forward`,
  clocksBack: `${S.clock} Clocks go back`,
} as const;

/** Each twilight's moment on its dark side, where what you can see changes: its 💡 line opens with
 * it and its time ("Last light 17:11: …"). */
export const TWILIGHT_MOMENTS = {
  "astro-dawn": "Night ends",
  "nautical-dawn": "Horizon appears",
  "civil-dawn": "First light",
  "civil-dusk": "Last light",
  "nautical-dusk": "Horizon fades",
  "astro-dusk": "Night falls",
} as const;

/** Short names inside timelines. */
export const NAMES = {
  "astro-dawn": "Astronomical twilight",
  "nautical-dawn": "Nautical twilight",
  "civil-dawn": "Civil twilight",
  "blue-morning": "Blue hour",
  "golden-morning": "Golden hour",
  "golden-evening": "Golden hour",
  "blue-evening": "Blue hour",
  "civil-dusk": "Civil twilight",
  "nautical-dusk": "Nautical twilight",
  "astro-dusk": "Astronomical twilight",
} as const;

export const SYMBOL_OF = {
  "astro-dawn": S.astro,
  "nautical-dawn": S.nautical,
  "civil-dawn": S.civil,
  "blue-morning": S.blue,
  "golden-morning": S.golden,
  "golden-evening": S.golden,
  "blue-evening": S.blue,
  "civil-dusk": S.civil,
  "nautical-dusk": S.nautical,
  "astro-dusk": S.astro,
} as const;

/** How each band changes the sky: the note under its timeline line in full descriptions. */
export const BAND_NOTES = {
  "astro-dawn": "The first glow in a still starry sky",
  "nautical-dawn": "Horizon appears, stars fade",
  "civil-dawn": "Light enough to see outdoors",
  "blue-morning": "Deep, even blue sky",
  "golden-morning": "Warm, low light, long shadows",
  "golden-evening": "Warm, low light, long shadows",
  "blue-evening": "Deep, even blue sky",
  "civil-dusk": "No lamps needed until last light",
  "nautical-dusk": "Horizon fades, more stars appear",
  "astro-dusk": "The last glow fades to full dark",
} as const;

/** The 💡 lines: what the event changes in practice. `$` placeholders are filled by the caller. */
export const PRACTICAL = {
  "civil-dawn": "from now you can see outdoors without a torch.",
  "civil-dusk": "after it you need a torch, and lights on bikes and cars.",
  "nautical-dawn": "the landscape takes shape; only bright stars and planets are left.",
  "nautical-dusk": "the landscape goes dark; only bright stars and planets show.",
  "astro-dawn": "the faintest stars fade; the night is over for stargazing.",
  "astro-dusk": "the sky is fully dark and the faint stars come out.",
  dark: "The darkest hours, the best for stars: $1.",
  darkMoon: "Dark hours, but the moon washes out the faintest stars while it's up.",
  moonless: "The best hours for stars, no moon: $1.",
  sunrise: "The sun is low in the $1: it dazzles anyone heading that way for the next hour.",
  sunset: "The sun is low in the $1: it dazzles anyone heading that way in the hour before.",
  noon: "The sun at its highest ($1°): the shortest shadows of the day.",
  daylight: "Usable light from first light $1 to last light $2 ($3).",
  night: "Dark from last light $1 to first light $2.",
  golden: "Warm, low light and long shadows: the best light for photos of people and landscapes.",
  blue: "Deep blue sky with the streetlights on: city lights and sky balance for night photos.",
  moonBright:
    "Moon $1% lit, up until $2: bright enough to walk in open country without a torch; faint stars fade.",
  moonDim: "Moon $1% lit, up until $2: it barely lights the ground.",
  moonUnseen: "Too thin to see, so close to the sun.",
  new: "Not visible: the darkest nights of the month, the best for stars.",
  firstQuarter: "Half lit: it lights the evening and sets around midnight.",
  full: "Up all night and at its brightest: good for night walks, poor for stars.",
  lastQuarter: "Half lit: it rises around midnight and lights the early morning.",
  crescentYoung: "Look low in the $1 20 to 40 minutes after sunset; a clear, flat horizon helps.",
  crescentOld: "Look low in the $1 in the hour before sunrise; a clear, flat horizon helps.",
  lunarEclipse: "Safe to watch with plain eyes: $1 at $2, $3 in the $4.",
  solarEclipse: "$1% of the sun covered at $2.",
  showers:
    "About $1 meteors an hour around $2: lie back somewhere dark, look $3 in the $4, give your eyes 20 minutes.",
  planet: "$1: the $2, steady (not twinkling) point $3 in the $4 at $5.",
  align: "$1: the $2 sun lines up with $3, a photo moment; it dazzles anyone facing that way.",
  clocksForward:
    "Clocks go forward at $1: an hour less sleep; sunrise and sunset come an hour later on the clock.",
  clocksBack:
    "Clocks go back at $1: an hour more sleep; sunrise and sunset come an hour earlier on the clock.",
} as const;

/** The safety line every solar eclipse carries, at the top. */
export const ECLIPSE_SAFETY = `${S.safety} Never look at the sun without eclipse glasses; a pinhole or the crescent spots under trees are safe.`;

/** The ℹ️ About paragraph of each kind: what it is, why its times fall where they do, and what it's
 * good for. Prose, so it may wrap. */
export const ABOUT = {
  sunrise:
    "Sunrise is the moment the top of the sun clears a flat horizon, with the air's refraction lifting it a little, as the US Naval Observatory times it. It drifts through the year with the seasons and with the equation of time: that's why the latest sunrises come in early January, after the shortest day. Under thick cloud the light comes later: the forecast line gives the sun 4° down, a rule of thumb.",
  sunset:
    "Sunset is the moment the top of the sun drops below a flat horizon, with the air's refraction holding it up a little, as the US Naval Observatory times it. The earliest sunsets come in early December, before the shortest day, because noon by the sun drifts later on the clock through December. Under thick cloud it gets dark sooner than last light: the forecast line gives the sun 4° down, a rule of thumb.",
  noon: "Solar noon is the sun crossing the meridian, at its highest for the day: due south north of the tropics, due north south of them. It seldom falls at 12:00, because time zones, summer time and the equation of time move it.",
  daylight:
    "Daylight runs from sunrise to sunset over a flat horizon. Twilight adds usable light at both ends, from first light to last light; hills and buildings in the way take some away.",
  daylightHeight:
    "Daylight runs from sunrise to sunset, seen from $1 m above the land around you, which shows the sun a little earlier and keeps it a little later. Twilight adds usable light at both ends; hills and buildings in the way take some away.",
  night:
    "Night runs from sunset to the next sunrise, twilights included: the sky is fully dark only while the sun is more than 18° below the horizon, and on summer nights far from the equator it never is.",
  "civil-dawn":
    "Civil twilight is the sun between the horizon and 6° below it. In the morning it begins at first light, when a clear sky gives enough light to be outdoors without lamps, and ends at sunrise. Good for early walks and runs.",
  "civil-dusk":
    "Civil twilight is the sun between the horizon and 6° below it. In the evening it runs from sunset to last light, when lamps become necessary and the first bright planets show. Good for evening walks.",
  "nautical-dawn":
    "Nautical twilight is the sun 6° to 12° below the horizon: light enough to see the horizon while the bright stars still show, which is what sailors needed for star sights. In the morning the horizon appears as it begins. Good for silhouettes against the sky.",
  "nautical-dusk":
    "Nautical twilight is the sun 6° to 12° below the horizon: light enough to see the horizon while the bright stars come out, which is what sailors needed for star sights. In the evening the horizon fades as it ends. Good for bright planets, and satellites still lit by the sun high up.",
  "astro-dawn":
    "Astronomical twilight is the sun 12° to 18° below the horizon. Most people see night, but under a dark sky a faint glow grows where the sun will rise and the faintest stars fade. Good for the last dark-sky observing.",
  "astro-dusk":
    "Astronomical twilight is the sun 12° to 18° below the horizon. Most people already see night, but the last glow leaves the horizon only as it ends; then, away from town lights, the faintest stars and the Milky Way show. Good for setting up a telescope.",
  dark: "The dark sky is the sun more than 18° below the horizon, with no sunlight left in the sky. The moon and town lights can still brighten it.",
  moonless:
    "The dark hours with the moon below the horizon: the darkest the sky gets from here, the best for faint stars, meteors and the Milky Way.",
  "golden-morning":
    "Golden hour is a photographers' rule of thumb: the sun from 4° below to 6° above the horizon gives warm, low, directional light and long, soft shadows, if the weather allows. Good for portraits and landscapes.",
  "golden-evening":
    "Golden hour is a photographers' rule of thumb: the sun from 6° above to 4° below the horizon gives warm, low, directional light and long, soft shadows, if the weather allows. Good for portraits and landscapes.",
  "blue-morning":
    "Blue hour is the sun 6° to 4° below the horizon: the sky glows an even, deep blue that balances with street lights, if the weather allows. Good for cityscapes and long exposures.",
  "blue-evening":
    "Blue hour is the sun 4° to 6° below the horizon: the sky glows an even, deep blue that balances with street lights, if the weather allows. Good for cityscapes and long exposures.",
  moonrise:
    "The moon rises about 50 minutes later each day, so it is up by day as often as by night. Above about a quarter lit, its light is enough to walk by and hides the faintest stars.",
  moonset:
    "The moon sets about 50 minutes later each day. Once it's down the sky gets darker, and after astronomical twilight the faint stars come out.",
  moonup:
    "The moon from rise to set. Above about a quarter lit it lights the ground enough to walk by in open country and hides the faintest stars; a thin crescent barely brightens the sky.",
  crescent:
    "The youngest crescent shows low in the west just after sunset, a day or two after new moon; the oldest low in the east before sunrise, a day or two before it. Only sightings the Yallop criterion (HM Nautical Almanac Office) rates easy by eye are listed.",
  "solar-eclipse":
    "A solar eclipse is the moon passing in front of the sun. Only totality, where a place gets it, is safe to watch without protection; at every other moment use eclipse glasses or a pinhole.",
  showers:
    "A meteor shower is the Earth crossing a comet's dust trail. The meteors seem to come from one point, the radiant, and are most numerous when it is high in a dark, moonless sky. The rate given is what you can expect by eye from your sky, well below the published peak rate.",
  planets:
    "Planets shine steadily where stars twinkle, and drift against the stars from week to week. Only the five seen by eye are listed, while they are high enough and the sky dark enough for their brightness.",
  align:
    "Twice a year the rising or setting sun crosses your bearing, once on its way north and once on its way south. Its height then is how far above the skyline it stands at that moment.",
  seasons:
    "Equinoxes and solstices are moments, the same everywhere: the sun crossing the equator, or reaching its farthest north or south. They are named for your hemisphere's seasons.",
  crossquarter:
    "Cross-quarter days fall halfway between a solstice and an equinox, when the sun reaches 45°, 135°, 225° or 315° along its yearly path; many old calendars kept festivals on them.",
  weather:
    "From Open-Meteo's forecast, which blends the national weather services' models, refreshed every hour: worth most for the next three days, less after. Temperatures in °C, wind in km/h, rain in millimetres.",
  clocks:
    "Summer time moves the clocks an hour forward in spring and back in autumn. The sun keeps its own time, so sunrise and sunset jump by an hour on the clock that day.",
  newMoon:
    "At new moon the moon lies between the Earth and the sun with its lit side turned away: up by day and unseen, it leaves the nights around it the darkest of the month. Phase times are the same moment everywhere, from NASA JPL's DE442 ephemeris.",
  firstQuarter:
    "At first quarter the moon is half lit and growing: it is up through the afternoon and evening and sets around midnight. Phase times are the same moment everywhere, from NASA JPL's DE442 ephemeris.",
  fullMoon:
    "At full moon the moon lies opposite the sun: it rises around sunset, sets around sunrise and lights the landscape enough to walk by. Phase times are the same moment everywhere, from NASA JPL's DE442 ephemeris.",
  lastQuarter:
    "At last quarter the moon is half lit and shrinking: it rises around midnight and stays up through the morning. Phase times are the same moment everywhere, from NASA JPL's DE442 ephemeris.",
  partialLunarEclipse:
    "In a partial lunar eclipse the full moon passes through the edge of the Earth's shadow, which takes a dark bite out of it. It is safe to watch with plain eyes, from anywhere the moon is up.",
  totalLunarEclipse:
    "In a total lunar eclipse the full moon passes wholly into the Earth's shadow and turns a dim copper red, lit only by sunlight bent through the Earth's air. It is safe to watch with plain eyes, from anywhere the moon is up.",
} as const;

/** The weather events' words (src/model/events/forecast.ts): $1 and $2 filled by the caller. */
export const FORECAST = {
  rainFrom: "rain $1% from $2",
  rain: "rain $1%",
  snowFrom: "snow $1% from $2",
  stormsFrom: "storms $1% from $2",
  thunder: "Thunderstorms likely from $1: keep off ridges, open water and lone trees.",
  snow: "Snow likely from $1: allow extra time on the roads.",
  umbrella: "Take an umbrella: rain likely from $1.",
  umbrellaAllDay: "Take an umbrella: rain likely from the start of the day.",
  heat: "Hot, $1° in the afternoon: keep to the shade and drink water.",
  wind: "Gusts up to $1 km/h: secure anything loose outdoors.",
  frost: "Frost: ice on windscreens and paths in the morning.",
  fog: "Fog: allow extra time, and lights on when driving.",
  dry: "Dry: $1° at its warmest, around $2.",
  totals: "Rain $1 mm · gusts $2 km/h",
  gusts: "Gusts $1 km/h",
  issued: "Forecast issued $1",
} as const;

/** The day's and the night's numbers (src/model/blocks.ts). */
export const BLOCKS = {
  dayHead: "$1 $2 daylight ($3%)",
  nightHead: "$1 $2 night ($3%)",
  yesterday: "yesterday",
  lastNight: "last night",
  longer: "$1 longer than $2",
  shorter: "$1 shorter than $2",
  same: "Same length as $1",
  year: "Year:",
  days: {
    shortest: { ahead: "Shortest $1, $2", today: "The shortest day of the year" },
    longest: { ahead: "Longest $1, $2", today: "The longest day of the year" },
  },
  nights: {
    shortest: { ahead: "Shortest $1, $2", today: "The shortest night of the year" },
    longest: { ahead: "Longest $1, $2", today: "The longest night of the year" },
  },
  tomorrow: "tomorrow",
  inDays: "in $1 days",
  mirrorDay: "As long as $1",
  mirrorNight: "As long as the night of $1",
  moonAbsent: "No moon in the dark hours: the night gets fully dark.",
  moonThin: "Moon $1% lit: it barely brightens the dark hours.",
  moonHalf: "Moon $1% lit: while it's up, the faintest stars wash out.",
  moonBright: "Moon $1% lit: while it's up, only the brighter stars show.",
  legend: "$1 day · $2 dark · $3 moonlit",
} as const;

/** Fill $1, $2... placeholders. */
export function fill(template: string, ...values: (string | number)[]): string {
  return template.replace(/\$(\d)/g, (_, i: string) => String(values[Number(i) - 1] ?? ""));
}

/** Each kind's name on the dashboard's settings form. */
export const KIND_LABELS = {
  sunrise: "Sunrise",
  sunset: "Sunset",
  noon: "Solar noon",
  daylight: "Daylight, sunrise to sunset",
  night: "Night, sunset to sunrise",
  "civil-dawn": "Civil twilight, morning: first light",
  "civil-dusk": "Civil twilight, evening: last light",
  "nautical-dawn": "Nautical twilight, morning: horizon appears",
  "nautical-dusk": "Nautical twilight, evening: horizon fades",
  "astro-dawn": "Astronomical twilight, morning: night ends",
  "astro-dusk": "Astronomical twilight, evening: night falls",
  dark: "Dark sky",
  "golden-morning": "Golden hour, morning",
  "golden-evening": "Golden hour, evening",
  "blue-morning": "Blue hour, morning",
  "blue-evening": "Blue hour, evening",
  phases: "Moon phases",
  "lunar-eclipse": "Lunar eclipses",
  moonrise: "Moonrise",
  moonset: "Moonset",
  moonup: "Moon up, moonrise to moonset",
  crescent: "First and last crescent",
  "solar-eclipse": "Solar eclipses",
  showers: "Meteor showers",
  planets: "Planets you can see",
  moonless: "Dark sky with no moon",
  seasons: "Equinoxes, solstices, Earth nearest and farthest",
  crossquarter: "Midpoints between the seasons",
  align: "Sun along your bearings",
  clocks: "Clock changes",
  facts: "Facts: sunsets turning, 12 hours of daylight, seasons",
  milestones: "Milestones: first sunset after 17:00 and the like",
  week: "Weekly summary",
  progress: "Day, week and year progress",
  weather: "Weather forecast, the next 7 days",
} as const;

/** Each kind's symbols, beside its name on the dashboard: those its events' titles open with. */
export const KIND_SYMBOLS: Record<keyof typeof KIND_LABELS, string> = {
  sunrise: S.sunrise,
  sunset: S.sunset,
  noon: S.noon,
  daylight: S.daylight,
  night: S.night,
  "civil-dawn": S.civil,
  "civil-dusk": S.civil,
  "nautical-dawn": S.nautical,
  "nautical-dusk": S.nautical,
  "astro-dawn": S.astro,
  "astro-dusk": S.astro,
  dark: S.dark,
  "golden-morning": S.golden,
  "golden-evening": S.golden,
  "blue-morning": S.blue,
  "blue-evening": S.blue,
  phases: [0, 2, 4, 6].map((i) => MOON_PHASES[i]).join(""),
  "lunar-eclipse": S.lunarEclipse,
  moonrise: S.moonrise,
  moonset: S.moonset,
  moonup: S.moonUp,
  crescent: S.crescent,
  "solar-eclipse": S.solarEclipse,
  showers: S.meteor,
  planets: S.planet,
  moonless: S.moonless,
  seasons: `${S.spring}${S.summer}${S.autumn}${S.winter}${S.earth}`,
  crossquarter: S.crossQuarter,
  align: S.align,
  clocks: S.clock,
  facts: `${S.sunrise}${S.sunset}${S.balance}${S.meteorological}`,
  milestones: `${S.sunrise}${S.sunset}`,
  week: `${S.rising}${S.falling}`,
  progress: S.progress,
  weather: S.forecast,
};

/** The cloud forecast's lines (src/weather/forecast.ts): $1 the times, $2 when it was issued. */
export const WEATHER = {
  clear: "Forecast: clear sky (issued $2)",
  spell: "Clear $1, cloud otherwise",
  spells: "Clear $1",
  hidden: "Forecast: likely hidden by cloud",
  unknown: "Needs a clear sky; no forecast yet",
  noGlare: "Forecast: behind cloud, no glare",
  lightFrom: "Overcast: no glare, light from $1",
  darkBy: "Overcast: no glare, dark by $1",
  noShadows: "Forecast: overcast, soft shadows",
  darkerDawn: "Forecast: overcast, brightens later",
  darkerDusk: "Forecast: overcast, darkens sooner",
  noStars: "Forecast: cloudy, no stars to see",
  nightClear: "Clear all night (forecast $2)",
  nightCloudy: "Cloudy all night (forecast $2)",
} as const;
