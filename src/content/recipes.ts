// What can be cooked at the Campfire, as a plain table; the matching is in garden/cooking.ts and the art in
// recipe-art.ts. A recipe is two or three kinds or groups, in any order. A new one is a row here and one there: the
// rules take any `dish-` kind, and a test keeps two rows from matching the same ingredients.

/** Any fish but the old boot, or any crop that is a flower. */
export type Ingredient = string | "any-fish" | "any-flower";
export interface Dish {
  name: string;
  /** What goes in; the Mystery Stew has none, being every other mix. */
  of?: readonly Ingredient[];
  /** A nudge for the Collection, not the recipe. */
  hint: string;
}
// A dish's kind starts with `dish-`, which no crop or fish does.
export const dishes = {
  "dish-garden-soup": { name: "Garden soup", of: ["carrot", "tomato"], hint: "Two from the Plots, simmered." },
  "dish-fish-stew": { name: "Fish stew", of: ["any-fish", "carrot", "tomato"], hint: "The Pond and the Plots in one pot." },
  "dish-skewers": { name: "Fish skewers", of: ["any-fish", "any-fish"], hint: "A good haul, on sticks." },
  "dish-carrot-cake": { name: "Carrot cake", of: ["carrot", "carrot", "sunflower"], hint: "Sweet, with the quickest crop." },
  "dish-tomato-salad": { name: "Tomato salad", of: ["tomato", "sunflower"], hint: "Sunny seeds over something red." },
  "dish-flower-tea": { name: "Flower tea", of: ["any-flower", "any-flower"], hint: "Petals in hot water." },
  "dish-strawberry-tart": { name: "Strawberry tart", of: ["strawberry", "any-flower"], hint: "A spring treat, prettily topped." },
  "dish-corn-chowder": { name: "Corn chowder", of: ["corn", "any-fish"], hint: "Summer's tallest meets the Pond." },
  "dish-berry-muffin": { name: "Blueberry muffins", of: ["blueberry", "sunflower"], hint: "Small summer fruit, baked." },
  "dish-pumpkin-pie": { name: "Pumpkin pie", of: ["pumpkin", "pumpkin"], hint: "One autumn giant isn't enough." },
  "dish-grape-jelly": { name: "Grape jelly", of: ["grape", "grape"], hint: "Autumn bunches, boiled down." },
  "dish-leek-pie": { name: "Fish and leek pie", of: ["leek", "any-fish"], hint: "Warming, for the cold week." },
  "dish-mystery-stew": { name: "Mystery stew", hint: "Put in something nobody would." },
} satisfies Record<string, Dish>;
export type DishKind = keyof typeof dishes;
export const MYSTERY: DishKind = "dish-mystery-stew";
/** A Dish is never an ingredient. The rules tell one by the same prefix. */
export const isDish = (kind: string) => kind.startsWith("dish-");

/** Undefined for a kind this build doesn't know. */
export const dishOf = (kind: string): Dish | undefined => (Object.hasOwn(dishes, kind) ? (dishes as Record<string, Dish>)[kind] : undefined);
