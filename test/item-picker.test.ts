// Choosing from the Pantry by kind (#141): which item a press takes. Pure.
import { describe, expect, it } from "vitest";
import { byKind, pickKind } from "../src/garden/ui";

const item = (id: string, kind: string, at: number, size?: number) => ({ id, kind, at, by: "a", ...(size === undefined ? {} : { size }) });
const eggs = [item("e3", "egg", 3), item("e1", "egg", 1), item("e2", "egg", 2)];
const perch = [item("p9", "perch", 1, 9), item("p14", "perch", 2, 14)];
const ids = (s: Set<string>) => [...s];

describe("the item picker", () => {
  it("has one row a kind, in name order", () => {
    expect(byKind([...eggs, ...perch, item("c", "carrot", 1)]).map((k) => [k.name, k.same.length])).toEqual([["Carrot", 1], ["Egg", 3], ["Perch", 2]]);
  });

  it("adds the oldest of a kind first, up to the limit, and takes the last back", () => {
    const pick = { max: 2, chosen: new Set<string>() };
    for (let i = 0; i < 3; i++) pickKind(eggs, pick);
    expect(ids(pick.chosen)).toEqual(["e1", "e2"]);
    pickKind(eggs, pick, true);
    expect(ids(pick.chosen)).toEqual(["e1"]);
  });

  it("gives the smallest fish first, or the biggest as a gift", () => {
    const small = { max: 3, chosen: new Set<string>() }, big = { max: 1, chosen: new Set<string>(), biggest: true };
    pickKind(perch, small);
    pickKind(perch, big);
    expect([ids(small.chosen), ids(big.chosen)]).toEqual([["p9"], ["p14"]]);
  });

  it("a second press takes back the only one, or the one gift there is", () => {
    const pot = { max: 3, chosen: new Set<string>() }, gift = { max: 1, chosen: new Set<string>(), swap: true };
    const carrot = [item("c", "carrot", 1)];
    for (const n of [1, 0]) (pickKind(carrot, pot), pickKind(eggs, gift), expect([pot.chosen.size, gift.chosen.size]).toEqual([n, n]));
  });

  it("with swap, a new choice lets the first go", () => {
    const pick = { max: 1, chosen: new Set(["e1"]), swap: true };
    pickKind(perch, pick);
    expect(ids(pick.chosen)).toEqual(["p9"]);
  });
});
