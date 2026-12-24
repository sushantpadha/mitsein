// The crops, as a plain table; how they grow is in garden/growth.ts and their art in crop-art.ts. A new crop is a row
// here and one there.
import { register } from "../layout-registry";
import type { Season } from "./weather";

export interface Crop {
  name: string;
  /** Minutes of the Room's Focus from planting to ripe. */
  minutes: number;
  /** When its seed can be planted; absent is all year. What is planted keeps growing. */
  seasons?: readonly Season[];
  flower?: true;
  /** Where to look, for the Collection. */
  hint: string;
}
export const crops = {
  carrot: { name: "Carrot", minutes: 100, hint: "The quickest thing a Plot can grow." },
  tomato: { name: "Tomato", minutes: 300, hint: "A seed that wants a good afternoon of Focus." },
  sunflower: { name: "Sunflower", minutes: 600, flower: true, hint: "The slowest seed, and worth the wait." },
  strawberry: { name: "Strawberry", minutes: 200, seasons: ["spring"], hint: "Sweet, low and red, sown when things warm up." },
  tulip: { name: "Tulip", minutes: 150, seasons: ["spring"], flower: true, hint: "A spring flower that closes like a cup." },
  corn: { name: "Corn", minutes: 400, seasons: ["summer"], hint: "Grows taller than you, from a summer seed." },
  blueberry: { name: "Blueberry", minutes: 240, seasons: ["summer"], hint: "A summer bush with a handful of small round fruit." },
  pumpkin: { name: "Pumpkin", minutes: 500, seasons: ["autumn"], hint: "Big, round and orange, sown as the leaves turn." },
  grape: { name: "Grapes", minutes: 360, seasons: ["autumn"], hint: "Climbs a stake in autumn and hangs in bunches." },
  snowdrop: { name: "Snowdrop", minutes: 80, seasons: ["winter"], flower: true, hint: "A small white flower that doesn't mind the cold." },
  leek: { name: "Leek", minutes: 180, seasons: ["winter"], hint: "Tall, green and white, sown in the cold." },
} satisfies Record<string, Crop>;
export type CropKind = keyof typeof crops;

/** Undefined for a kind this build doesn't know. */
export const cropOf = (kind: string): Crop | undefined => (Object.hasOwn(crops, kind) ? (crops as Record<string, Crop>)[kind] : undefined);
/** The seeds on offer in `season`. */
export const seedsIn = (season: Season) => (Object.keys(crops) as CropKind[]).filter((k) => (crops[k] as Crop).seasons?.includes(season) ?? true);

if (import.meta.env.DEV)
  for (const [kind, crop] of Object.entries(crops) as [string, Crop][])
    register<number>({
      type: "number", name: `${kind} minutes`, section: "Growing", scene: "garden", file: "src/content/crops.ts", min: 5, max: 1200, step: 5,
      get: () => crop.minutes,
      set: (v) => void (crop.minutes = v),
      code: (v) => `  ${kind}: { name: ${JSON.stringify(crop.name)}, minutes: ${v}${crop.seasons ? `, seasons: ${JSON.stringify(crop.seasons)}` : ""}${crop.flower ? ", flower: true" : ""}, hint: ${JSON.stringify(crop.hint)} },`,
    });
