// A date's weather from the hourly forecast: its temperatures, the weather that marks it (the worst
// that lasts), when rain is likely to start, the strongest gusts, and the same for its morning,
// afternoon and evening.
import { SYMBOLS as S } from "../render/symbols.ts";
import type { Place } from "../sky/place.ts";
import type { CloudHour } from "../sky/visibility.ts";
import type { Forecast } from "./forecast.ts";

/** WMO weather codes in groups, worst first, with their icon and words. */
const KINDS = [
  { codes: [95, 96, 99], icon: S.thunder, words: "thunderstorms" },
  { codes: [71, 73, 75, 77, 85, 86], icon: S.snow, words: "snow" },
  { codes: [61, 63, 65, 66, 67], icon: S.rain, words: "rain" },
  { codes: [80, 81, 82], icon: S.showers, words: "showers" },
  { codes: [51, 53, 55, 56, 57], icon: S.drizzle, words: "drizzle" },
  { codes: [45, 48], icon: S.fog, words: "fog" },
  { codes: [3], icon: S.cloud, words: "overcast" },
  { codes: [2], icon: S.partlyCloudy, words: "partly cloudy" },
  { codes: [1], icon: S.mostlyClear, words: "mostly clear" },
  { codes: [0], icon: S.clear, words: "clear" },
] as const;

export type WeatherKind = (typeof KINDS)[number];

/** Rain counts as likely from this chance on. */
export const RAIN_LIKELY = 50;

export interface PartWeather {
  name: "Morning" | "Afternoon" | "Evening";
  min: number;
  max: number;
  kind: WeatherKind;
  rainChance: number;
}

export interface DayWeather {
  min: number;
  max: number;
  /** When it's warmest, Unix seconds. */
  warmest: number;
  kind: WeatherKind;
  rainChance: number;
  /** The first hour rain is likely, if it is. */
  rainFrom: number | null;
  /** Millimetres over the day. */
  rain: number;
  gusts: number;
  parts: PartWeather[];
}

function kindOf(code: number): WeatherKind {
  return KINDS.find((k) => (k.codes as readonly number[]).includes(code)) ?? KINDS.at(-1)!;
}

/** The weather that marks some hours: the worst kind that lasts two hours, else the commonest. */
function marking(hours: CloudHour[]): WeatherKind {
  const kinds = hours.map((h) => kindOf(h.code!));
  const lasting = KINDS.find((k) => kinds.filter((x) => x === k).length >= 2);
  if (lasting) return lasting;
  return KINDS.reduce((a, b) =>
    kinds.filter((x) => x === b).length > kinds.filter((x) => x === a).length ? b : a,
  );
}

const round = (n: number) => Math.round(n);

/** The date's weather, or null when the forecast doesn't cover most of it. */
export function dayWeather(
  forecast: Forecast | null | undefined,
  place: Place,
  date: Temporal.PlainDate,
): DayWeather | null {
  if (!forecast) return null;
  const start = date.toZonedDateTime({ timeZone: place.zone }).epochMilliseconds / 1000;
  const end = date.add({ days: 1 }).toZonedDateTime({ timeZone: place.zone }).epochMilliseconds / 1000;
  const hours = forecast.hours.filter((h) => h.at >= start && h.at < end && h.temperature !== undefined);
  if (hours.length < 18) return null;
  const hourOf = (h: CloudHour) => Math.floor((h.at - start) / 3600);
  const temps = hours.map((h) => h.temperature!);
  const warmest = hours.reduce((a, b) => (b.temperature! > a.temperature! ? b : a));
  // What a day is "like" is its daytime: 07:00 to 21:00
  const daytime = hours.filter((h) => hourOf(h) >= 7 && hourOf(h) < 21);
  const likely = hours.find((h) => h.rainChance! >= RAIN_LIKELY);
  const parts: PartWeather[] = (
    [
      ["Morning", 6, 12],
      ["Afternoon", 12, 18],
      ["Evening", 18, 24],
    ] as const
  ).flatMap(([name, from, to]) => {
    const part = hours.filter((h) => hourOf(h) >= from && hourOf(h) < to);
    if (!part.length) return [];
    const t = part.map((h) => h.temperature!);
    return [
      {
        name,
        min: round(Math.min(...t)),
        max: round(Math.max(...t)),
        kind: marking(part),
        rainChance: Math.max(...part.map((h) => h.rainChance!)),
      },
    ];
  });
  return {
    min: round(Math.min(...temps)),
    max: round(Math.max(...temps)),
    warmest: warmest.at,
    kind: marking(daytime.length ? daytime : hours),
    rainChance: Math.max(...hours.map((h) => h.rainChance!)),
    rainFrom: likely?.at ?? null,
    rain: Math.round(hours.reduce((a, h) => a + h.rain!, 0) * 10) / 10,
    gusts: round(Math.max(...hours.map((h) => h.gusts!))),
    parts,
  };
}
