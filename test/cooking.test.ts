import { describe, expect, it } from "vitest";
import { collectionGroups } from "../src/content/collection";
import { crops } from "../src/content/crops";
import { fish } from "../src/content/fish";
import { goods } from "../src/content/goods";
import { itemOf } from "../src/content/items";
import { dishes, isDish, MYSTERY, type Dish, type DishKind } from "../src/content/recipes";
import { cookable, cooked, fits, goesIn, makeFrom, matching, POT_MAX, POT_MIN } from "../src/garden/cooking";

const kinds = [...Object.keys(crops), ...Object.keys(fish), ...Object.keys(goods).filter(cookable)];
const recipes = (Object.entries(dishes) as [DishKind, Dish][]).filter(([, d]) => d.of);
/** Every multiset of `n` of `from`. */
const mixes = (n: number, from = kinds): string[][] => (n ? from.flatMap((k, i) => mixes(n - 1, from.slice(i)).map((rest) => [k, ...rest])) : [[]]);
const all = [...mixes(2), ...mixes(3)];
const items = (...list: [string, number?][]) => list.map(([kind, size], i) => ({ id: `${i}`, kind, size }));

describe("Matching", () => {
  it("takes the ingredients in any order", () => {
    for (const order of [["perch", "carrot", "tomato"], ["tomato", "perch", "carrot"], ["carrot", "tomato", "perch"]]) expect(cooked(order), `${order}`).toBe("dish-fish-stew");
  });

  it("takes any fish or any flower for a group, but not the old boot", () => {
    expect([cooked(["corn", "minnow"]), cooked(["sturgeon", "corn"])]).toEqual(["dish-corn-chowder", "dish-corn-chowder"]);
    expect([cooked(["sunflower", "tulip"]), cooked(["snowdrop", "snowdrop"])]).toEqual(["dish-flower-tea", "dish-flower-tea"]);
    expect(cooked(["corn", "old-boot"])).toBe(MYSTERY);
  });

  it("takes eggs and milk, each with a Dish of its own, but never wool or a Dish", () => {
    expect([["milk", "egg"], ["tomato", "egg", "egg"], ["milk", "strawberry"], ["egg", "corn", "milk"]].map(cooked)).toEqual(["dish-custard", "dish-omelette", "dish-milkshake", "dish-corn-bread"]);
    expect(cooked(["milk", "milk"])).toBe(MYSTERY);
    expect(["egg", "milk", "wool", "dish-custard"].map(cookable)).toEqual([true, true, false, false]);
    expect(goesIn("dish-omelette")).toBe("Egg ×2, Tomato");
  });

  it("counts a kind as often as it is there", () => {
    expect(cooked(["carrot", "sunflower", "carrot"])).toBe("dish-carrot-cake");
    for (const other of [["carrot", "sunflower"], ["carrot", "carrot"], ["carrot", "sunflower", "sunflower"], ["pumpkin", "pumpkin", "pumpkin"]]) expect(cooked(other), `${other}`).toBe(MYSTERY);
  });

  it("makes a Mystery Stew of any unknown mix", () => {
    for (const mix of [["leek", "leek"], ["grape", "carrot"], ["kelp", "carrot"]]) expect(cooked(mix), `${mix}`).toBe(MYSTERY);
  });
});

describe("The recipes", () => {
  it("never clash: nothing in the Pond, the Plots or the Farm matches two", () => {
    for (const mix of all) expect(matching(mix).length, `${mix}`).toBeLessThanOrEqual(1);
  });

  it("can all be made, and half of them in every season", () => {
    for (const [kind] of recipes)
      expect(
        all.some((mix) => cooked(mix) === kind),
        kind,
      ).toBe(true);
    const yearRound = (k: string) => (k in crops ? !("seasons" in crops[k as keyof typeof crops]) : k === "minnow" || k === "perch");
    expect(recipes.filter(([kind]) => mixes(2, kinds.filter(yearRound)).concat(mixes(3, kinds.filter(yearRound))).some((mix) => cooked(mix) === kind)).length).toBeGreaterThanOrEqual(6);
  });

  it("are two or three ingredients that exist", () => {
    expect(recipes.length).toBe(16);
    for (const [kind, { of }] of recipes) {
      expect(of!.length, kind).toBeGreaterThanOrEqual(POT_MIN);
      expect(of!.length, kind).toBeLessThanOrEqual(POT_MAX);
      for (const slot of of!) expect(kinds.some((k) => fits(slot, k)), `${kind}: ${slot}`).toBe(true);
    }
  });

  it("have art, a hint that doesn't name them, a Collection entry, and a kind nothing else has", () => {
    const unknown = itemOf("nothing-like-it").art;
    for (const [kind, d] of Object.entries(dishes)) {
      expect(itemOf(kind).name).toBe(d.name);
      expect(itemOf(kind).art, kind).not.toBe(unknown);
      expect(d.hint.toLowerCase(), kind).not.toContain(d.name.toLowerCase());
      // The rules' shape for a Dish, and short enough for a find.
      expect(kind).toMatch(/^dish-[a-z-]{1,19}$/);
    }
    expect(kinds.filter(isDish)).toEqual([]);
    expect(collectionGroups().find((g) => g.title === "Dishes")!.entries.map((e) => e.kind)).toEqual(Object.keys(dishes));
  });

  it("say what goes in", () => {
    expect(goesIn("dish-carrot-cake")).toBe("Carrot ×2, Sunflower");
    expect(goesIn("dish-skewers")).toBe("Any fish ×2");
  });
});

describe("What the Pantry can make", () => {
  it("takes the oldest, and the smallest fish, from a list newest first", () => {
    const pantry = items(["carrot"], ["carrot"], ["tomato"], ["pike", 80], ["minnow", 6]);
    expect(makeFrom("dish-garden-soup", pantry)!.map((x) => x.id)).toEqual(["1", "2"]);
    expect(makeFrom("dish-corn-chowder", [...pantry, ...items(["corn"])])!.map((x) => x.kind)).toEqual(["corn", "minnow"]);
    expect(makeFrom("dish-skewers", pantry)!.map((x) => x.kind)).toEqual(["minnow", "pike"]);
  });

  it("is null when short, counting duplicates", () => {
    expect(makeFrom("dish-carrot-cake", items(["carrot"], ["sunflower"]))).toBeNull();
    expect(makeFrom("dish-flower-tea", items(["sunflower"]))).toBeNull();
    expect(makeFrom(MYSTERY, items(["carrot"], ["carrot"]))).toBeNull();
  });
});
