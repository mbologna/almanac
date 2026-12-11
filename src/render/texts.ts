// Every user-facing word: titles, the 💡 practical lines, the notes under timeline lines and the
// About texts. Plain language for someone who isn't an astronomer; each data line fits the macOS
// Calendar popover (test/width.test.ts), prose may wrap.
import { SYMBOLS as S } from "./symbols.ts";

export const TITLES = {
  sunrise: `${S.sun} Sunrise`,
  sunset: `${S.sun} Sunset`,
  noon: `${S.sun} Solar noon`,
  "civil-dawn": `${S.dawn} Civil twilight`,
  "civil-dusk": `${S.dusk} Civil twilight`,
  dailyFirstLight: `${S.dawn} First light $1`,
  dailyLastLight: `${S.dusk} Last light $1`,
  "nautical-dawn": `${S.nautical} Nautical twilight`,
  "nautical-dusk": `${S.nautical} Nautical twilight`,
  "astro-dawn": `${S.astro} Astronomical twilight`,
  "astro-dusk": `${S.astro} Astronomical twilight`,
  dark: `${S.dark} Dark sky`,
  moonless: `${S.dark} Dark, no moon`,
  "golden-morning": `${S.photo} Golden hour`,
  "golden-evening": `${S.photo} Golden hour`,
  "blue-morning": `${S.photo} Blue hour`,
  "blue-evening": `${S.photo} Blue hour`,
  milkyway: `${S.milkyway} Milky Way core`,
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
  "civil-dawn": S.dawn,
  "blue-morning": S.photo,
  "golden-morning": S.photo,
  "golden-evening": S.photo,
  "blue-evening": S.photo,
  "civil-dusk": S.dusk,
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
  milkyway:
    "The Milky Way's bright core is up in the $1: only from a dark place, after 20 minutes of dark-adapted eyes.",
  align: "$1: the $2 sun lines up with $3, a photo moment; it dazzles anyone facing that way.",
  clocksForward:
    "Clocks go forward at $1: an hour less sleep; sunrise and sunset come an hour later on the clock.",
  clocksBack:
    "Clocks go back at $1: an hour more sleep; sunrise and sunset come an hour earlier on the clock.",
} as const;

/** The safety line every solar eclipse carries, at the top. */
export const ECLIPSE_SAFETY = `${S.safety} Never look at the sun without eclipse glasses; a pinhole or the crescent spots under trees are safe.`;

export const ABOUT = {
  twilight:
    "Twilight is the sky lit from below the horizon. Civil twilight runs from sunrise or sunset to the sun 6° down, nautical to 12°, astronomical to 18°, when the sky is fully dark.",
  photo:
    "Photographers' rules of thumb: blue hour is the sun 6° to 4° below the horizon, golden hour 4° below to 6° above, if the weather allows.",
  daylight:
    "Sunrise to sunset: the top of the sun above a flat horizon, as the US Naval Observatory defines it.",
  night: "Sunset to sunrise. The sky turns fully dark only once the sun is 18° down, after the twilights.",
  planets: "Planets shine steadily where stars twinkle, and drift against the stars from week to week.",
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
  milkyway: "Milky Way core (rural and dark skies)",
  seasons: "Equinoxes, solstices, Earth nearest and farthest",
  crossquarter: "Midpoints between the seasons",
  align: "Sun along your bearings",
  clocks: "Clock changes",
  facts: "Facts: sunsets turning, 12 hours of daylight, seasons",
  milestones: "Milestones: first sunset after 17:00 and the like",
  week: "Weekly summary",
  progress: "Day, week and year progress",
} as const;
