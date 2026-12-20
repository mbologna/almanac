// One symbol per meaning, used the same way in titles, timelines, descriptions, the page and the
// API. test/symbols.test.ts fails if a symbol has two meanings or isn't a fully-qualified emoji.

export const SYMBOLS = {
  // Structure
  practical: "💡",
  safety: "⚠️",
  own: "👉",
  hours: "📊",
  about: "ℹ️",
  // Sun
  sun: "☀️",
  daylight: "🔆",
  dawn: "🌅",
  dusk: "🌇",
  nautical: "⚓",
  astro: "🌃",
  dark: "✨",
  photo: "📷",
  align: "🧭",
  solarEclipse: "🕶️",
  // Moon (phases and moonlit nights use the phase emoji, see moon.ts)
  totalLunarEclipse: "🔴",
  // Sky
  planet: "🪐",
  meteor: "🌠",
  // Weather: ☁️ is the forecast itself and an overcast day
  cloud: "☁️",
  clear: "🌞",
  mostlyClear: "🌤️",
  partlyCloudy: "⛅",
  fog: "🌫️",
  rain: "🌧️",
  showers: "🌦️",
  thunder: "⛈️",
  snow: "🌨️",
  // Year
  spring: "🌱",
  summer: "🌻",
  autumn: "🍂",
  winter: "❄️",
  earth: "🌍",
  clock: "🕐",
  rising: "📈",
  falling: "📉",
  balance: "⚖️",
  meteorological: "🌡️",
  // Graphs
  light: "🟨",
  darkCell: "🟦",
  done: "🔵",
  now: "🟠",
  left: "🔘",
} as const;

export type Symbol = keyof typeof SYMBOLS;

/** The phase emoji, which stand for the moon's look wherever it appears (moonEmoji picks one). */
export const MOON_PHASES = ["🌑", "🌒", "🌓", "🌔", "🌕", "🌖", "🌗", "🌘"] as const;
