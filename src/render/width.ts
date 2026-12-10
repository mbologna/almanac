// How wide a description line draws in macOS Calendar's event popover, the narrowest place a feed is
// read: the sum of each character's advance in the system font at 15 pt (measured with CoreText,
// test/fixtures/widths.json), every digit counted at the widest so a line fits whatever the time.
// Summing ignores kerning and overestimates by a point or so: the safe side.

/** The widest line seen to fit the popover (2026-12-01): "Moonless from 18:25 to moonrise 00:44". */
export const WIDTH = 274.4;

/** Longer than this many characters a line is a paragraph, which may wrap; a data line never comes close. */
export const PROSE = 60;

/** The characters as drawn: a variation selector or a combining mark goes with the one before it. */
export function glyphs(line: string): string[] {
  const drawn: string[] = [];
  for (const ch of line) {
    if (drawn.length && (ch === "️" || /\p{M}/u.test(ch))) drawn[drawn.length - 1] += ch;
    else drawn.push(ch);
  }
  return drawn;
}

export function isProse(line: string): boolean {
  return line.endsWith(".") || [...line].length > PROSE;
}

export interface WidthTable {
  digit: number;
  widths: Record<string, number>;
}

/** The line's width in points; throws listing a character the table lacks. */
export function points(line: string, table: WidthTable): number {
  let total = 0;
  for (const g of glyphs(line)) {
    if (/^[0-9]$/.test(g)) total += table.digit;
    else if (g in table.widths) total += table.widths[g]!;
    else throw new RangeError(g);
  }
  return total;
}
