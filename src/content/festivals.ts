// The festivals, one to a Season's week, and what each takes. A new keepsake also needs its row in decorations.ts and
// a branch in the `decorations/$kind` rule; the Snow Day's parts are named in the `festivals` rule too.
import type { Season } from "./weather";

/** What a Member gives: a Pantry item, a wish on a lantern, or a part of the snowman. */
export type Gift = "item" | "wish" | "part";
export interface Festival {
  name: string;
  gift: Gift;
  /** The Decoration the Room gets once anyone takes part. */
  keepsake: string;
  /** What to do, on the popup. */
  ask: string;
}

export const festivals: Record<Season, Festival> = {
  spring: { name: "Blossom Picnic", gift: "item", keepsake: "rug-picnic", ask: "Bring something from the Pantry to the blanket." },
  summer: { name: "Lantern Night", gift: "wish", keepsake: "lamp-floating", ask: "Release a lantern with a wish on it." },
  autumn: { name: "Harvest Feast", gift: "item", keepsake: "garden-scarecrow", ask: "Add something from the Pantry to the long table." },
  winter: { name: "Snow Day", gift: "part", keepsake: "desk-snowman", ask: "Add a piece to the Room's snowman." },
};

export const snowParts = { hat: "a hat", scarf: "a scarf", nose: "a carrot nose", arms: "stick arms", buttons: "buttons" } as const;
export type SnowPart = keyof typeof snowParts;
export const WISH_MAX = 40;
