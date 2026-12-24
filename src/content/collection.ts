// What the Collection has entries for: one group per content table, so a new crop, fish, Farm good or Dish is only its row there.
// Art comes from `itemOf`, which `sized` tells a fish from the rest.
import { crops } from "./crops";
import { fish } from "./fish";
import { goods } from "./goods";
import { dishes } from "./recipes";

export interface Entry {
  kind: string;
  name: string;
  hint: string;
}
export interface Group {
  title: string;
  /** Its items have a size, and the biggest is kept. */
  sized?: true;
  entries: Entry[];
}
const rows = (table: Record<string, { name: string; hint: string }>): Entry[] => Object.entries(table).map(([kind, { name, hint }]) => ({ kind, name, hint }));

export const collectionGroups = (): Group[] => [
  { title: "Crops", entries: rows(crops) },
  { title: "Fish", sized: true, entries: rows(fish) },
  { title: "Farm", entries: rows(goods) },
  { title: "Dishes", entries: rows(dishes) },
];
/** A kind's name; the kind itself for one this build doesn't know. */
export const findName = (kind: string) => collectionGroups().flatMap((g) => g.entries).find((e) => e.kind === kind)?.name ?? kind;
