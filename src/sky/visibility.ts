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

/** Below this many meteors an hour by eye (one every three minutes) a shower isn't unmistakable:
 * almanac lists only what anyone sees easily. */
export const METEOR_RATE_MINIMUM = 20;

/** A planet must be at least this bright (magnitude 0, brighter than all but a handful of stars)
 * to stand out to anyone without knowing where to look. */
export const PLANET_MAXIMUM_MAGNITUDE = 0;

/** A shower's radiant must be this high for the rate to count. */
export const RADIANT_MINIMUM_ALTITUDE = 20;

/** The moon starts to light a night noticeably at about this share lit (below it, it "barely lights the ground"). */
export const MOONLIGHT_MINIMUM = 20;

/** Yallop's crescent visibility classes (NAO Technical Note 69, 1997): only A, "easily visible",
 * counts; B needs perfect conditions. */
export function yallopClass(q: number): "A" | "B" | "C" | "D" | "E" | "F" {
  if (q > 0.216) return "A";
  if (q > -0.014) return "B";
  if (q > -0.16) return "C";
  if (q > -0.232) return "D";
  if (q > -0.293) return "E";
  return "F";
}

// Clouds. An hour of the forecast counts as clear for a sight when the cloud in the way is thin
// enough. Faint sights (meteors, the Milky Way, faint stars and planets, a thin crescent) need a
// mostly clear sky: thin high cloud already hides them. Bright ones (Venus, Jupiter, a bright Mars,
// the low sun's light) shine through high cloud, so only low and mid cloud count for them.

/** Faint sights: total cloud at most this share of the sky. */
export const CLEAR_FAINT_CLOUD = 30;
/** Faint sights: haze or mist thinner than this, metres of visibility. */
export const CLEAR_FAINT_VISIBILITY = 10_000;
/** Bright sights: low and mid cloud each at most this share. */
export const CLEAR_BRIGHT_CLOUD = 60;
/** Bright sights: no fog, metres of visibility. */
export const CLEAR_BRIGHT_VISIBILITY = 3_000;
/** A planet at least this bright counts as a bright sight. */
export const BRIGHT_SIGHT_MAGNITUDE = -1;

export type SightClass = "faint" | "bright";

export interface CloudHour {
  /** Unix seconds of the hour the values stand for. */
  at: number;
  /** Shares of the sky, percent. */
  total: number;
  low: number;
  mid: number;
  high: number;
  /** Metres. */
  visibility: number;
  /** The weather itself, for the weather events: °C, percent, mm, the WMO weather code, km/h. */
  temperature?: number;
  rainChance?: number;
  rain?: number;
  code?: number;
  gusts?: number;
}

/** Whether an hour's clouds let a sight of that class through. */
export function clearFor(hour: CloudHour, cls: SightClass): boolean {
  return cls === "faint"
    ? hour.total <= CLEAR_FAINT_CLOUD && hour.visibility >= CLEAR_FAINT_VISIBILITY
    : hour.low <= CLEAR_BRIGHT_CLOUD &&
        hour.mid <= CLEAR_BRIGHT_CLOUD &&
        hour.visibility >= CLEAR_BRIGHT_VISIBILITY;
}
