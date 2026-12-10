// The Earth's nearest and farthest points from the sun in its orbit (perihelion in early January,
// aphelion in early July): dates people plan nothing around, kept as year markers.
import { engine, time, unix } from "./astro.ts";

export interface Apsis {
  kind: "perihelion" | "aphelion";
  at: number;
  /** Kilometres from the sun. */
  distance: number;
}

/** Perihelia and aphelia in [start, stop). */
export function earthApsides(start: number, stop: number): Apsis[] {
  const out: Apsis[] = [];
  let a = engine.SearchPlanetApsis(engine.Body.Earth, time(start));
  while (unix(a.time) < stop) {
    out.push({
      kind: a.kind === engine.ApsisKind.Pericenter ? "perihelion" : "aphelion",
      at: unix(a.time),
      distance: a.dist_km,
    });
    a = engine.NextPlanetApsis(engine.Body.Earth, a);
  }
  return out;
}
