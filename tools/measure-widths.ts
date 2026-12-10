// Measures the characters of the sample feeds' description lines as macOS Calendar draws them, and
// adds the missing ones to test/fixtures/widths.json for test/width.test.ts. macOS only: asks
// CoreText, through osascript, for each character's advance in the system font at 15 pt.
//
//   node tools/measure-widths.ts
//
// Run it when the width test names a character the table lacks.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { glyphs, isProse } from "../src/render/width.ts";
import { sampleEvents } from "../test/sample.ts";

// JavaScript for Automation: reads a JSON list of strings, prints their widths
const MEASURE = `
ObjC.import('AppKit');
const data = $.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
const strings = JSON.parse($.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding).js);
const font = $.NSFont.systemFontOfSize(15);
const attributes = $.NSDictionary.dictionaryWithObjectForKey(font, $.NSFontAttributeName);
JSON.stringify(strings.map(s => $(s).sizeWithAttributes(attributes).width));
`;

const path = new URL("../test/fixtures/widths.json", import.meta.url);
const table = JSON.parse(readFileSync(path, "utf8")) as {
  font: string;
  digit: number;
  widths: Record<string, number>;
};

const drawn = new Set<string>();
for (const e of sampleEvents())
  for (const line of e.description.split("\n"))
    if (!isProse(line)) for (const g of glyphs(line)) drawn.add(g);
const missing = [...drawn].filter((g) => !/^[0-9]$/.test(g) && !(g in table.widths)).sort();
if (!missing.length) {
  console.log("every character is measured");
  process.exit(0);
}
const widths = JSON.parse(
  execFileSync("osascript", ["-l", "JavaScript", "-e", MEASURE], {
    input: JSON.stringify(missing),
  }).toString(),
) as number[];
missing.forEach((g, i) => (table.widths[g] = Math.round(widths[i]! * 100) / 100));
table.widths = Object.fromEntries(Object.entries(table.widths).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(path, JSON.stringify(table, null, 1) + "\n");
console.log(`measured ${missing.length}: ${missing.join(" ")}`);
