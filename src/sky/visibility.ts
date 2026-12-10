// The naked-eye rules: what someone without binoculars or a telescope can see, and how almanac
// says it. Every threshold lives here, with where it comes from.

/** How dark the observer's sky is, and the faintest star it shows to the naked eye (limiting magnitude). */
export const SKIES = {
  // Bortle 8-9: only the brightest stars
  city: 4.0,
  // Bortle 5-7: the usual suburb; the Milky Way invisible or nearly
  suburban: 5.0,
  // Bortle 3-4: the Milky Way plain to see
  rural: 6.0,
  // Bortle 1-2: a truly dark site
  dark: 6.5,
} as const;
export type Sky = keyof typeof SKIES;

/** Skies where the Milky Way's bright core can be seen at all. */
export const MILKY_WAY_SKIES: readonly Sky[] = ["rural", "dark"];

/** How high a planet must stand to clear the haze near the horizon: brilliant ones show lower. */
export function planetMinimumAltitude(magnitude: number): number {
  return magnitude <= -1 ? 5 : 10;
}

/** How far below the horizon the sun must be before a planet that bright shows: Venus in a pale
 * twilight, fainter planets only when the sky has darkened. */
export function planetSunLimit(magnitude: number): number {
  if (magnitude <= -3) return -3;
  if (magnitude <= -1) return -4;
  if (magnitude <= 1) return -6;
  return -8;
}

/** A planet's brightness in words: no magnitudes for people who aren't astronomers. */
export function brightness(magnitude: number): "brilliant" | "very bright" | "bright" | "faint" {
  if (magnitude <= -3) return "brilliant";
  if (magnitude <= -1.5) return "very bright";
  if (magnitude <= 0.8) return "bright";
  return "faint";
}

/** Height in words; full descriptions add fists at arm's length (a fist is about 10°). */
export function height(altitude: number): "low" | "halfway up" | "high" {
  if (altitude < 15) return "low";
  if (altitude <= 50) return "halfway up";
  return "high";
}

/** The sixteen compass points, for "low in the WSW". */
export function compass(azimuth: number): string {
  const points = [
    "N",
    "NNE",
    "NE",
    "ENE",
    "E",
    "ESE",
    "SE",
    "SSE",
    "S",
    "SSW",
    "SW",
    "WSW",
    "W",
    "WNW",
    "NW",
    "NNW",
  ];
  return points[Math.round((((azimuth % 360) + 360) % 360) / 22.5) % 16]!;
}

/** A bright moon washes out faint stars and meteors: up to about two magnitudes at full moon
 * (IMO observing notes: the full moon brings a dark sky's limit down to about 4.5). */
export function moonlitLimit(limit: number, moonLitPercent: number, moonUpShare: number): number {
  return limit - 2 * (moonLitPercent / 100) * moonUpShare;
}

/** Meteors an observer can expect in an hour (IMO): ZHR × r^(limit − 6.5) × sin(radiant height). */
export function meteorRate(
  zhr: number,
  populationIndex: number,
  limit: number,
  radiantAltitude: number,
): number {
  if (radiantAltitude <= 0) return 0;
  return zhr * populationIndex ** (limit - 6.5) * Math.sin((radiantAltitude * Math.PI) / 180);
}

/** Below this many meteors an hour a shower isn't worth going out for. */
export const METEOR_RATE_MINIMUM = 5;

/** A shower's radiant must be this high for the rate to count. */
export const RADIANT_MINIMUM_ALTITUDE = 20;

/** The Milky Way's core must be this high above the horizon. */
export const MILKY_WAY_MINIMUM_ALTITUDE = 10;

/** The moon starts to light a night noticeably at about this share lit (below it, it "barely lights the ground"). */
export const MOONLIGHT_MINIMUM = 20;

/** Yallop's crescent visibility classes (NAO Technical Note 69, 1997): A and B are naked-eye sightings. */
export function yallopClass(q: number): "A" | "B" | "C" | "D" | "E" | "F" {
  if (q > 0.216) return "A";
  if (q > -0.014) return "B";
  if (q > -0.16) return "C";
  if (q > -0.232) return "D";
  if (q > -0.293) return "E";
  return "F";
}
