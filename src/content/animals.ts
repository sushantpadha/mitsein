// The Farm's animals, as plain tables: what each kind gives and eats, and who lives there. Where each one stands is in
// farm/layout.ts, how they grow in farm/growth.ts, and the art in farm/animal-art.ts. No animal is ever hungry, ill or
// sad, and none is food: they give eggs a hen has left, milk by hand and wool from a light trim.
import { register } from "../layout-registry";
import type { CropKind } from "./crops";
import type { GoodKind } from "./goods";

export type Species = "hen" | "cow" | "sheep";
export type AnimalId = "hen-1" | "hen-2" | "hen-3" | "cow-1" | "cow-2" | "sheep-1" | "sheep-2";

export interface SpeciesInfo {
  /** "Clover the cow". */
  noun: string;
  young: string;
  /** Minutes of the Room's Focus from one collecting to the next. */
  minutes: number;
  gives: GoodKind;
  /** The button that collects it. */
  collect: string;
  /**
   * What it is offered: only crops that are safe for it. Feedipedia has carrots, maize, pumpkin and sunflower down as
   * feed for all three; sheep go without corn, as too much grain upsets them. Leek (an onion), tulip and snowdrop are
   * poisonous, and what the sources don't agree on (tomato, berries, grapes) is left out.
   */
  eats: readonly CropKind[];
  /** A grown one's drawing, in scene px. */
  size: readonly [number, number];
  /** What it does when petted, and when played with: "Clover ...". */
  petted: string;
  played: string;
}
export const species: Record<Species, SpeciesInfo> = {
  hen: {
    noun: "hen", young: "chick", minutes: 100, gives: "egg", collect: "Take the egg", eats: ["corn", "sunflower", "pumpkin", "carrot"], size: [12, 12],
    petted: "fluffs up and coos.", played: "chases the ball, wings out.",
  },
  cow: {
    noun: "cow", young: "calf", minutes: 200, gives: "milk", collect: "Milk by hand", eats: ["carrot", "pumpkin", "corn", "sunflower"], size: [23, 17],
    petted: "leans into your hand.", played: "nudges the ball back.",
  },
  sheep: {
    noun: "sheep", young: "lamb", minutes: 360, gives: "wool", collect: "Trim the wool", eats: ["carrot", "pumpkin", "sunflower"], size: [20, 14],
    petted: "closes both eyes.", played: "bounces over the ball.",
  },
};

export interface Animal {
  id: AnimalId;
  name: string;
  species: Species;
  /** Counts double. */
  favourite: CropKind;
}
export const animals: Animal[] = [
  { id: "hen-1", name: "Pip", species: "hen", favourite: "sunflower" },
  { id: "hen-2", name: "Dot", species: "hen", favourite: "corn" },
  { id: "hen-3", name: "Maple", species: "hen", favourite: "pumpkin" },
  { id: "cow-1", name: "Clover", species: "cow", favourite: "carrot" },
  { id: "cow-2", name: "Bramble", species: "cow", favourite: "corn" },
  { id: "sheep-1", name: "Wisp", species: "sheep", favourite: "carrot" },
  { id: "sheep-2", name: "Fern", species: "sheep", favourite: "pumpkin" },
];
export const animalOf = (id: string) => animals.find((a) => a.id === id);
/** "Clover the cow". */
export const fullName = (a: Animal) => `${a.name} the ${species[a.species].noun}`;
/** What `a` can be fed. */
export const foodOf = (a: Animal): readonly string[] => species[a.species].eats;

if (import.meta.env.DEV)
  for (const [kind, s] of Object.entries(species))
    register<number>({
      type: "number", name: `${kind} minutes`, section: "Growing", scene: "farm", file: "src/content/animals.ts", min: 5, max: 1200, step: 5,
      get: () => s.minutes,
      set: (v) => void (s.minutes = v),
      code: (v) => `minutes: ${v}, // ${kind}`,
    });
