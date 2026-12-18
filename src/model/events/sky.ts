// The night sky's events for a date: the dark hours, the moonless ones and the planets you can see.
import { SYMBOLS as S } from "../../render/symbols.ts";
import { PRACTICAL, TITLES, fill } from "../../render/texts.ts";
import { darkWindow, moonlessWithin } from "../../sky/darkness.ts";
import { planetsTonight } from "../../sky/planets.ts";
import { brightness, compass, height } from "../../sky/visibility.ts";
import { type Kind } from "../kinds.ts";
import { type Context, type CalEvent, at, timed, practical } from "./common.ts";

export function nightSkyEvents(
  ctx: Context,
  kinds: Set<Kind>,
  date: Temporal.PlainDate,
  out: CalEvent[],
): void {
  const add = (e: Omit<CalEvent, "date" | "days">) => out.push({ date, days: 1, ...e });
  if (kinds.has("dark") || kinds.has("moonless")) {
    const dark = darkWindow(ctx.place, date);
    if (dark) {
      const free = moonlessWithin(ctx.place, dark);
      const span = `${at(ctx, dark.from)}–${at(ctx, dark.to)}`;
      if (kinds.has("dark"))
        add({
          kind: "dark",
          key: "",
          shape: "period",
          start: dark.from,
          end: dark.to,
          title: TITLES.dark,
          description: timed(ctx, "dark", dark.from, [
            practical(free.length ? fill(PRACTICAL.dark, span) : PRACTICAL.darkMoon),
          ]),
          data: { moonless: free },
        });
      if (kinds.has("moonless"))
        free.forEach((w, i) =>
          add({
            kind: "moonless",
            key: i ? String(i + 1) : "",
            shape: "period",
            start: w.from,
            end: w.to,
            title: TITLES.moonless,
            description: timed(ctx, "moonless", w.from, [
              practical(fill(PRACTICAL.moonless, `${at(ctx, w.from)}–${at(ctx, w.to)}`)),
            ]),
            data: {},
          }),
        );
    }
  }
  if (kinds.has("planets"))
    for (const w of planetsTonight(ctx.place, date)) {
      const word = brightness(w.magnitude);
      const title = `${S.planet} ${w.planet}${word === "brilliant" || word === "very bright" ? `, ${word}` : ""}`;
      add({
        kind: "planets",
        key: w.planet.toLowerCase(),
        shape: "period",
        start: w.from,
        end: w.to,
        title,
        description: timed(ctx, "planets", w.from, [
          practical(
            fill(
              PRACTICAL.planet,
              w.planet,
              word,
              height(w.highest.altitude),
              compass(w.highest.azimuth),
              at(ctx, w.highest.at),
            ),
          ),
        ]),
        data: { magnitude: w.magnitude, highest: w.highest },
      });
    }
}
