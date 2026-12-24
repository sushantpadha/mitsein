// How an animal grows up and when it has something to give, worked out from the Room's Focus total and its feedings;
// nothing happens on a schedule. Pure. A day is a day string in the Room's time zone.
import { foodOf, species, type Animal } from "../content/animals";

/** Stored at `rooms/$room/farm/$animal`, from its first feeding or collecting on. */
export interface RawAnimal {
  /** How many times something was collected. */
  n: number;
  /** The Room's Focus total at the last of them; 0 before. */
  focus: number;
  /** The Pantry item it gave last. */
  last?: string;
  /** Minutes saved by feeding since then. */
  boost?: number;
  /** The last day it was fed, by whom, and the Pantry item it ate. */
  fedOn?: string;
  fedBy?: string;
  fedWith?: string;
}

/** Minutes a feeding takes off, and with its favourite. The rules hold one to 40. */
export const feeds = { any: 20, favourite: 40 };

export interface Raised extends Pick<RawAnimal, "n" | "last" | "fedOn" | "fedBy"> {
  /** Still small: until it first has something to give. */
  young: boolean;
  /** It has something to give, which waits as long as it takes. */
  ready: boolean;
  /** Minutes of the Room's Focus to go; 0 once ready. */
  left: number;
  /** Today's feeding is done. */
  fed: boolean;
}

export function raise(animal: Animal, raw: RawAnimal | null | undefined, { day, focusTotal }: { day: string; focusTotal: number }): Raised {
  const { n = 0, focus = 0, boost = 0, fedOn, fedBy, last } = raw ?? {};
  const left = Math.max(0, species[animal.species].minutes - Math.max(0, focusTotal - focus) - boost);
  // The rules take only a later day than the last, so one dated ahead of today counts as done.
  return { n, last, fedOn, fedBy, left, ready: !left, young: !n && left > 0, fed: fedOn !== undefined && fedOn >= day };
}

/** Minutes `kind` saves `animal`; 0 for what it isn't offered. */
export const mealFor = (animal: Animal, kind: string) => (foodOf(animal).includes(kind) ? (kind === animal.favourite ? feeds.favourite : feeds.any) : 0);
