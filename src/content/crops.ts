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
