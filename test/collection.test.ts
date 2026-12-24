import { describe, expect, it } from "vitest";
import { collectionGroups, findName } from "../src/content/collection";
import { itemOf } from "../src/content/items";
import { crops } from "../src/content/crops";
import { fish } from "../src/content/fish";
import { goods } from "../src/content/goods";
import { dishes } from "../src/content/recipes";
import { CELEBRATE_FOR, newFinds, sortFinds } from "../src/finds";
import { BOOK } from "../src/desk-layout";
import { standable } from "../src/paths";
import { roomFloor } from "../src/places";

describe("The Collection's table", () => {
  it("has an entry, with a hint and art, for every crop, fish, Farm good and Dish", () => {
    const entries = collectionGroups().flatMap((g) => g.entries.map((e) => ({ ...e, sized: g.sized })));
    expect(entries.map((e) => e.kind).sort()).toEqual([...Object.keys(crops), ...Object.keys(fish), ...Object.keys(goods), ...Object.keys(dishes)].sort());
    const unknown = itemOf("nothing-like-it").art;
    for (const e of entries) {
      expect(e.hint.length, e.kind).toBeGreaterThan(0);
      expect(e.hint.toLowerCase(), `${e.kind}'s hint gives it away`).not.toContain(e.name.toLowerCase());
      const { art, name } = itemOf(e.kind, e.sized ? 1 : undefined);
      expect(name, e.kind).toBe(e.name);
      expect(art, e.kind).not.toBe(unknown);
    }
  });

  it("names a kind it doesn't know by its kind", () => expect(findName("moon-melon")).toBe("moon-melon"));
});

describe("A first find", () => {
  const me = { joinedAt: 1000, foundSeen: { pike: true as const } };
  const found = {
    carrot: { by: "a", at: 5000 },
    pike: { by: "a", at: 4000, size: 60, sizeBy: "a" },
    perch: { by: "a", at: 500, size: 30, sizeBy: "a" },
    tomato: { by: "a", at: 6000, old: true as const },
  };

  it("is news only if made since I joined, not yet shown, and not counted after the fact", () => {
    expect(newFinds(found, me).map((f) => f.kind)).toEqual(["carrot"]);
    expect(newFinds(found, undefined)).toEqual([]);
  });

  it("is celebrated only when it happens in front of me, else it waits", () => {
    const finds = newFinds(found, me);
    const sorted = (o: Partial<Parameters<typeof sortFinds>[1]>) => sortFinds(finds, { now: 6000, present: true, first: false, ...o });
    expect(sorted({}).celebrate).toEqual(finds);
    for (const o of [{ first: true }, { now: 5000 + CELEBRATE_FOR }, { now: 5000 + CELEBRATE_FOR, present: false }]) expect(sorted(o)).toEqual({ celebrate: [], waiting: finds });
    // Just made, while I'm looking elsewhere: not settled yet.
    expect(sorted({ present: false })).toEqual({ celebrate: [], waiting: [] });
  });
});

describe("The book's place in the Room", () => {
  it("is not solid, so it moves no walk", () => {
    for (const theme of ["lofi", "office", "christmas", "beach"] as const)
      for (let n = 1; n <= 4; n++) expect(standable(roomFloor(n, theme), { x: BOOK.x - 8, y: BOOK.y - 16 }), `${theme}, ${n} desks`).toBe(true);
  });
});
