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
  /** Its colour on the plate. */
  food: string;
}
// A dish's kind starts with `dish-`, which no crop or fish does.
export const dishes = {
  "dish-garden-soup": { name: "Garden soup", of: ["carrot", "tomato"], hint: "Two from the Plots, simmered.", food: "#e5643a" },
  "dish-fish-stew": { name: "Fish stew", of: ["any-fish", "carrot", "tomato"], hint: "The Pond and the Plots in one pot.", food: "#b5653f" },
  "dish-skewers": { name: "Fish skewers", of: ["any-fish", "any-fish"], hint: "A good haul, on sticks.", food: "#e39a52" },
  "dish-carrot-cake": { name: "Carrot cake", of: ["carrot", "carrot", "sunflower"], hint: "Sweet, with the quickest crop.", food: "#f68a2b" },
  "dish-tomato-salad": { name: "Tomato salad", of: ["tomato", "sunflower"], hint: "Sunny seeds over something red.", food: "#e5484d" },
  "dish-flower-tea": { name: "Flower tea", of: ["any-flower", "any-flower"], hint: "Petals in hot water.", food: "#d9a441" },
  "dish-strawberry-tart": { name: "Strawberry tart", of: ["strawberry", "any-flower"], hint: "A spring treat, prettily topped.", food: "#f0607a" },
  "dish-corn-chowder": { name: "Corn chowder", of: ["corn", "any-fish"], hint: "Summer's tallest meets the Pond.", food: "#ffc93a" },
  "dish-berry-muffin": { name: "Blueberry muffins", of: ["blueberry", "sunflower"], hint: "Small summer fruit, baked.", food: "#6b7fe0" },
  "dish-pumpkin-pie": { name: "Pumpkin pie", of: ["pumpkin", "pumpkin"], hint: "One autumn giant isn't enough.", food: "#f08a2b" },
  "dish-grape-jelly": { name: "Grape jelly", of: ["grape", "grape"], hint: "Autumn bunches, boiled down.", food: "#8a4fb0" },
  "dish-leek-pie": { name: "Fish and leek pie", of: ["leek", "any-fish"], hint: "Warming, for the cold week.", food: "#8fbf5a" },
  "dish-custard": { name: "Custard", of: ["egg", "milk"], hint: "One from the nest and one from the pail, stirred slowly.", food: "#f7d667" },
  "dish-omelette": { name: "Tomato omelette", of: ["egg", "egg", "tomato"], hint: "Two from the nest, folded over something red.", food: "#f4c542" },
  "dish-milkshake": { name: "Strawberry milkshake", of: ["strawberry", "milk"], hint: "Spring's sweetest, shaken with something from the pail.", food: "#f59ab0" },
  "dish-corn-bread": { name: "Corn bread", of: ["corn", "egg", "milk"], hint: "Summer's tallest, baked with a little from the Farm's hens and cows.", food: "#eab04a" },
  "dish-mystery-stew": { name: "Mystery stew", hint: "Put in something nobody would.", food: "#8fd16a" },
} satisfies Record<string, Dish>;
export type DishKind = keyof typeof dishes;
export const MYSTERY: DishKind = "dish-mystery-stew";
/** A Dish is never an ingredient. The rules tell one by the same prefix. */
export const isDish = (kind: string) => kind.startsWith("dish-");

/** Undefined for a kind this build doesn't know. */
export const dishOf = (kind: string): Dish | undefined => (Object.hasOwn(dishes, kind) ? (dishes as Record<string, Dish>)[kind] : undefined);
