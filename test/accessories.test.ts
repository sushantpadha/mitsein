import { describe, expect, it } from "vitest";
import { accessories, accessoryArt, bases, sideAccessoryArt, type AccessoryPlace, type BaseName } from "../src/assets";

const places = Object.keys(accessories) as AccessoryPlace[];
const names = Object.keys(bases) as BaseName[];

describe("Accessory art", () => {
  it("draws every Accessory in the wardrobe on every Base", () => {
    for (const place of places) for (const id of Object.keys(accessories[place])) for (const base of names) expect(accessoryArt(place, id, base)?.svg).toContain("<svg");
  });

  // The rules take any short string, so an id can be the name of something every object has.
  it("draws nothing for an id that isn't in the wardrobe", () => {
    for (const id of ["", "top-hat", "constructor", "toString", "__proto__"])
      for (const place of places) for (const base of names) expect([accessoryArt(place, id, base), sideAccessoryArt(place, id, base)]).toEqual([undefined, undefined]);
  });
});
