// The Farm's animals, as plain tables: what each kind gives and eats, and who lives there. Where each one stands is in
// farm/layout.ts, and the art in farm/animal-art.ts. No animal is ever hungry, ill or sad, or food.
export type Species = "hen" | "cow" | "sheep";
export type AnimalId = "hen-1" | "hen-2" | "hen-3" | "cow-1" | "cow-2" | "sheep-1" | "sheep-2";

export interface SpeciesInfo {
  /** "Clover the cow". */
  noun: string;
  /** A grown one's drawing, in scene px. */
  size: readonly [number, number];
  /** What it does when petted, and when played with: "Clover ...". */
  petted: string;
  played: string;
}
export const species: Record<Species, SpeciesInfo> = {
  hen: { noun: "hen", size: [12, 12], petted: "fluffs up and coos.", played: "chases the ball, wings out." },
  cow: { noun: "cow", size: [23, 17], petted: "leans into your hand.", played: "nudges the ball back to you." },
  sheep: { noun: "sheep", size: [20, 14], petted: "closes both eyes.", played: "bounces right over the ball." },
};

export interface Animal {
  id: AnimalId;
  name: string;
  species: Species;
}
export const animals: Animal[] = [
  { id: "hen-1", name: "Pip", species: "hen" },
  { id: "hen-2", name: "Dot", species: "hen" },
  { id: "hen-3", name: "Maple", species: "hen" },
  { id: "cow-1", name: "Clover", species: "cow" },
  { id: "cow-2", name: "Bramble", species: "cow" },
  { id: "sheep-1", name: "Wisp", species: "sheep" },
  { id: "sheep-2", name: "Fern", species: "sheep" },
];
/** "Clover the cow". */
export const fullName = (a: Animal) => `${a.name} the ${species[a.species].noun}`;
