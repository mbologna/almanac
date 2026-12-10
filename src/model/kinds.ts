// The event catalog: every kind almanac can put in a feed, the shape of its calendar event, and the
// group aliases a feed can use instead of listing kinds one by one.

export const KINDS = {
  // Sun
  sunrise: "instant",
  sunset: "instant",
  noon: "instant",
  daylight: "period",
  night: "period",
  // Twilight, dark sky
  "civil-dawn": "period",
  "civil-dusk": "period",
  "nautical-dawn": "period",
  "nautical-dusk": "period",
  "astro-dawn": "period",
  "astro-dusk": "period",
  dark: "period",
  // Photographers' light
  "golden-morning": "period",
  "golden-evening": "period",
  "blue-morning": "period",
  "blue-evening": "period",
  // Moon
  phases: "instant",
  "lunar-eclipse": "period",
  moonrise: "instant",
  moonset: "instant",
  moonup: "period",
  crescent: "period",
  // Sky
  "solar-eclipse": "period",
  showers: "period",
  planets: "period",
  moonless: "period",
  milkyway: "period",
  // Year
  seasons: "instant",
  crossquarter: "instant",
  align: "instant",
  clocks: "instant",
  facts: "day",
  milestones: "day",
  week: "day",
  progress: "day",
} as const;

export type Kind = keyof typeof KINDS;
export type Shape = (typeof KINDS)[Kind];

export const ALIASES: Record<string, Kind[]> = {
  sun: ["sunrise", "sunset"],
  twilight: ["civil-dawn", "civil-dusk", "nautical-dawn", "nautical-dusk", "astro-dawn", "astro-dusk"],
  photo: ["golden-morning", "golden-evening", "blue-morning", "blue-evening"],
  moon: ["phases", "lunar-eclipse"],
  sky: ["solar-eclipse", "showers", "planets", "moonless", "milkyway"],
  year: ["seasons", "crossquarter", "clocks", "facts", "milestones"],
  all: Object.keys(KINDS) as Kind[],
};

export function isKind(name: string): name is Kind {
  return Object.hasOwn(KINDS, name);
}

/** Expands aliases and drops duplicates, keeping the catalog's order. */
export function expandKinds(names: string[]): Kind[] {
  const wanted = new Set<Kind>();
  for (const name of names) {
    if (isKind(name)) wanted.add(name);
    else for (const k of ALIASES[name] ?? []) wanted.add(k);
  }
  return (Object.keys(KINDS) as Kind[]).filter((k) => wanted.has(k));
}

/** A feed without a configured event list gets these: dawn and dusk, the moon, the year. */
export const DEFAULT_KINDS: Kind[] = [
  "civil-dawn",
  "civil-dusk",
  "phases",
  "lunar-eclipse",
  "solar-eclipse",
  "seasons",
  "clocks",
  "facts",
  "progress",
];

/** Morning kinds carry the morning half of the day in their timeline, evening kinds the evening half. */
export const MORNING: ReadonlySet<Kind> = new Set([
  "sunrise",
  "civil-dawn",
  "nautical-dawn",
  "astro-dawn",
  "golden-morning",
  "blue-morning",
  "noon",
  "daylight",
]);
