import type { Observer } from "astronomy-engine";
import { observer } from "./astro.ts";

/** Where the sky is seen from: a point on the Earth, its time zone and the observer's height above the ground. */
export interface Place {
  name: string;
  /** Degrees, north positive. */
  lat: number;
  /** Degrees, east positive. */
  lon: number;
  /** IANA time zone, e.g. Europe/Rome. */
  zone: string;
  /** Metres the observer stands above the ground they see to the horizon (a tenth floor, a cliff). */
  elev: number;
}

const observers = new WeakMap<Place, Observer>();

export function observerOf(place: Place): Observer {
  let o = observers.get(place);
  if (!o) {
    o = observer(place.lat, place.lon, place.elev);
    observers.set(place, o);
  }
  return o;
}

/** A stable key for caches, independent of the place's name. */
export function placeKey(place: Place): string {
  return `${place.lat.toFixed(4)},${place.lon.toFixed(4)},${place.elev},${place.zone}`;
}
