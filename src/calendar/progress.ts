import { SYMBOLS as S } from "../render/symbols.ts";

/** A day's progress event: how far through its week, month, quarter and year it is. */
export interface Progress {
  title: string;
  description: string;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// The cells of every graph: done, now (today, or the week today is in), and to come. Emoji, because they
// are the only characters that keep one width in every font, so the rows line up in the calendar apps'
// proportional fonts. Blue and orange stay apart for every common colour blindness, and the grey button
// differs from both in lightness; orange rather than red for now, as red reads as an error.
const DONE = S.done;
const NOW = S.now;
const LEFT = S.left;
const QUARTER_WEEKS = 13; // cells in a quarter's row

/** Share of a span of total days done by the end of day (from 1), rounded down so 100% is only the last day. */
function percentDone(day: number, total: number): number {
  return Math.floor((day * 100) / total);
}

/** A row of total cells, the one at index now (from 0) marked as now. */
function dots(now: number, total: number): string[] {
  return [...Array<string>(now).fill(DONE), NOW, ...Array<string>(total - 1 - now).fill(LEFT)];
}

/** How far through a span day (from 1) of total is, e.g. "May: 12% done, 27 days left". */
function levelLine(name: string, day: number, total: number): string {
  const left = total - day;
  const rest = left === 0 ? "last day" : left === 1 ? "1 day left" : `${left} days left`;
  return `${name}: ${percentDone(day, total)}% done, ${rest}`;
}

/** The notable day dayOfYear is, if any; no two share a day. */
function milestone(dayOfYear: number, total: number, year: number): string | null {
  if (dayOfYear === 1) return `First day of ${year}`;
  if (total === 366 && dayOfYear === 60) return "Leap day";
  // Day 183 in both year lengths: the first whose rounded-down percentage reaches 50%
  if (dayOfYear === Math.floor((total + 1) / 2)) return `Halfway through ${year}`;
  if (dayOfYear === 100 || dayOfYear === 200 || dayOfYear === 300) return `${dayOfYear}th day of ${year}`;
  // The day with 99 days left, since the days-left line counts the days after today
  if (dayOfYear === total - 99) return `Final 100 days of ${year}`;
  // The last day of a quarter or of the year needs none: its line already reads "last day"
  return null;
}

/** The progress event of a date: day-of-year-calendar's title and description, unchanged. */
export function progress(date: Temporal.PlainDate): Progress {
  const { year, month, day: monthDay, dayOfYear, daysInYear, daysInMonth, dayOfWeek } = date;
  const week = date.weekOfYear!;
  const weekYear = date.yearOfWeek!;

  const quarter = Math.floor((month - 1) / 3) + 1;
  const quarterStart = Temporal.PlainDate.from({ year, month: (quarter - 1) * 3 + 1, day: 1 });
  const quarterDay = dayOfYear - quarterStart.dayOfYear + 1;
  let quarterTotal = 0;
  for (let i = 0; i < 3; i++) quarterTotal += quarterStart.add({ months: i }).daysInMonth;
  // Cell i covers days 7i+1 to 7i+7 of the quarter, and the last cell the rest (6 to 8 days)
  const quarterWeek = Math.min(Math.floor((quarterDay - 1) / 7), QUARTER_WEEKS - 1);

  // The month's days in rows of seven from the 1st, so the last row is shorter: rows aligned to Monday
  // would need the neighbouring months' days or a blank as wide as an emoji, and there is none
  const monthCells = dots(monthDay - 1, daysInMonth);
  const monthRows: string[] = [];
  for (let i = 0; i < daysInMonth; i += 7) monthRows.push(monthCells.slice(i, i + 7).join(""));

  const yearRows: string[] = [];
  for (let q = 1; q <= 4; q++) {
    if (q < quarter) yearRows.push(DONE.repeat(QUARTER_WEEKS));
    else if (q > quarter) yearRows.push(LEFT.repeat(QUARTER_WEEKS));
    else yearRows.push(dots(quarterWeek, QUARTER_WEEKS).join(""));
  }

  // The week names its ISO year only when it differs, e.g. "Week 53 (2026)" on 1 January 2027
  const weekName = weekYear === year ? `Week ${week}` : `Week ${week} (${weekYear})`;
  const blocks = [
    [levelLine(weekName, dayOfWeek, 7), dots(dayOfWeek - 1, 7).join("")],
    [levelLine(MONTHS[month - 1]!, monthDay, daysInMonth), ...monthRows],
    [levelLine(`Q${quarter}`, quarterDay, quarterTotal), dots(quarterWeek, QUARTER_WEEKS).join("")],
    [levelLine(String(year), dayOfYear, daysInYear), ...yearRows],
  ];
  const notable = milestone(dayOfYear, daysInYear, year);
  if (notable) blocks.unshift([notable]);

  return {
    title: `${S.progress} W${week}, Day ${dayOfYear}, ${percentDone(dayOfYear, daysInYear)}%`,
    description: blocks.map((block) => block.join("\n")).join("\n\n"),
  };
}
