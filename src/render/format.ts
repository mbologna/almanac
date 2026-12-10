// How times, dates and lengths read: local wall time in the place's zone, to the minute (as Google
// and USNO round), dates as "Tue 8 Dec", lengths as "8h 48m" and "1m 12s".
import { toMinute } from "../sky/astro.ts";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function zoned(at: number, zone: string): Temporal.ZonedDateTime {
  return Temporal.Instant.fromEpochMilliseconds(Math.round(at * 1000)).toZonedDateTimeISO(zone);
}

/** "17:12": local time, rounded to the minute. */
export function clock(at: number, zone: string): string {
  const t = zoned(toMinute(at), zone);
  return `${String(t.hour).padStart(2, "0")}:${String(t.minute).padStart(2, "0")}`;
}

/** The local date of a moment, after rounding to the minute (23:59:40 is the next day's 00:00). */
export function localDate(at: number, zone: string): Temporal.PlainDate {
  return zoned(toMinute(at), zone).toPlainDate();
}

/** "Tue 8 Dec". */
export function day(date: Temporal.PlainDate): string {
  return `${WEEKDAYS[date.dayOfWeek - 1]} ${date.day} ${MONTHS[date.month - 1]}`;
}

/** "Dec 21". */
export function shortDate(date: Temporal.PlainDate): string {
  return `${MONTHS[date.month - 1]} ${date.day}`;
}

/** "8h 48m", "32m", "1m 12s", "45s": the most useful two units. */
export function duration(seconds: number): string {
  const s = Math.round(Math.abs(seconds));
  if (s >= 3600) {
    const minutes = Math.round(s / 60);
    return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
  }
  if (s >= 600) return `${Math.round(s / 60)}m`;
  if (s >= 60) return s % 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s` : `${s / 60}m`;
  return `${s}s`;
}

/** "−1m 12s" / "+45s", with a true minus sign. */
export function signed(seconds: number): string {
  return `${seconds < 0 ? "−" : "+"}${duration(seconds)}`;
}

/** "356,700". */
export function thousands(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

/** Hours from 0 to 24 as "15h 12m", for lengths that may be a whole day. */
export function hours(seconds: number): string {
  return duration(seconds);
}

/** Shares of a whole that add up to 100: each rounds down, then the largest remainders round up. */
export function shares(parts: number[]): number[] {
  const total = parts.reduce((a, b) => a + b, 0);
  if (total <= 0) return parts.map(() => 0);
  const exact = parts.map((p) => (p / total) * 100);
  const out = exact.map(Math.floor);
  let missing = 100 - out.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => [e - Math.floor(e), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (missing-- <= 0) break;
    out[i]!++;
  }
  return out;
}
