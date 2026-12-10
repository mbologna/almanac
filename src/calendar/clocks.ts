// Clock changes (daylight saving time) of a time zone, from the zone database through Temporal.

export interface ClockChange {
  /** The instant the clocks change, Unix seconds. */
  at: number;
  /** Seconds east of UTC before and after. */
  before: number;
  after: number;
  /** The local date it happens on (in the time before the change). */
  date: Temporal.PlainDate;
  /** The wall clock jumps from this time to that one, e.g. 02:00 → 03:00. */
  from: Temporal.PlainTime;
  to: Temporal.PlainTime;
}

/** Clock changes in [start, stop), in time order. */
export function clockChanges(zone: string, start: number, stop: number): ClockChange[] {
  const out: ClockChange[] = [];
  let z = Temporal.Instant.fromEpochMilliseconds(Math.floor(start * 1000)).toZonedDateTimeISO(zone);
  for (;;) {
    const next = z.getTimeZoneTransition("next");
    if (!next || next.epochMilliseconds / 1000 >= stop) break;
    const before = next.subtract({ nanoseconds: 1 });
    const beforeOffset = before.offsetNanoseconds / 1e9;
    const afterOffset = next.offsetNanoseconds / 1e9;
    if (beforeOffset !== afterOffset) {
      const at = next.epochMilliseconds / 1000;
      const wall = (offset: number) =>
        Temporal.Instant.fromEpochMilliseconds(at * 1000)
          .toZonedDateTimeISO("UTC")
          .add({ seconds: offset })
          .toPlainTime();
      out.push({
        at,
        before: beforeOffset,
        after: afterOffset,
        date: before.toPlainDate(),
        from: wall(beforeOffset),
        to: wall(afterOffset),
      });
    }
    z = next;
  }
  return out;
}
