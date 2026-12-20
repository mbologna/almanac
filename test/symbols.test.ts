import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import { SYMBOL_GROUPS } from "../src/http/page.ts";
import { MOON_MEANINGS, MOON_PHASES, SYMBOL_MEANINGS, SYMBOLS } from "../src/render/symbols.ts";

const require = createRequire(import.meta.url);
const emoji = require("emojibase-data/en/data.json") as { emoji: string; version: number; label: string }[];
const byEmoji = new Map(emoji.map((e) => [e.emoji, e]));

describe("the symbol set", () => {
  const all = [...Object.values(SYMBOLS), ...MOON_PHASES];

  it("uses each symbol for one meaning only", () => {
    const seen = new Map<string, string>();
    for (const [meaning, symbol] of Object.entries(SYMBOLS)) {
      assert.ok(!seen.has(symbol), `${symbol} means both ${seen.get(symbol)} and ${meaning}`);
      seen.set(symbol, meaning);
    }
    for (const phase of MOON_PHASES) assert.ok(!seen.has(phase), `${phase} is a moon phase`);
  });

  it("says what every symbol means, on the dashboard's Symbols page", () => {
    for (const key of Object.keys(SYMBOLS)) assert.ok(SYMBOL_MEANINGS[key as keyof typeof SYMBOLS], key);
    for (const phase of MOON_PHASES) assert.ok(MOON_MEANINGS[phase], phase);
  });

  it("lists every symbol once on the Symbols page", () => {
    const listed = SYMBOL_GROUPS.flatMap(([, keys]) => keys);
    assert.deepEqual([...listed].sort(), Object.keys(SYMBOLS).sort());
  });

  it("uses only fully-qualified emoji, so none falls back to a text glyph", () => {
    for (const symbol of all)
      assert.ok(
        byEmoji.has(symbol),
        `${symbol} (U+${symbol.codePointAt(0)!.toString(16)}) isn't fully qualified`,
      );
  });

  it("uses only emoji from Emoji 13 or earlier, which older phones draw", () => {
    for (const symbol of all)
      assert.ok(byEmoji.get(symbol)!.version <= 13, `${symbol} is Emoji ${byEmoji.get(symbol)!.version}`);
  });
});
