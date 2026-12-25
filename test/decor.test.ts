import { describe, expect, it } from "vitest";
import { decorArt } from "../src/content/decor-art";
import { decorations, merchantKinds, slotOf, slots } from "../src/content/decorations";
import { decorMarks, decorPlaces, fitting, inSight, placeAt, placeBox, shownDecor, SLOT_SIZE } from "../src/decor";
import { deskLayout, standSpot, arcadeSpot, REFILL_SPOT, WATER_SPOT, BOOK_SPOT, DESK_W } from "../src/desk-layout";
import { gardenSpots } from "../src/garden/layout";
import { findPath, nearest } from "../src/paths";
import { sceneFloor } from "../src/places";

const size = (art: string) => ({ w: Number(art.match(/width="(\d+)"/)![1]), h: Number(art.match(/height="(\d+)"/)![1]) });

describe("Decorations", () => {
  it("every piece has art that fits a place of its slot", () => {
    for (const kind of Object.keys(decorations)) {
      const slot = slotOf(kind);
      expect(slots, kind).toContain(slot);
      expect(kind.length, kind).toBeLessThanOrEqual(slot.length + 20);
      expect(decorArt[kind], kind).toBeDefined();
      const { w, h } = size(decorArt[kind]);
      const [mw, mh] = slot === "desk" ? [8, 10] : SLOT_SIZE[slot];
      expect(w <= mw && h <= mh, `${kind} is ${w}x${h}`).toBe(true);
      if (slot !== "desk") expect(decorPlaces.some((p) => p.slot === slot), kind).toBe(true);
    }
    expect(Object.keys(decorArt).filter((k) => !Object.hasOwn(decorations, k))).toEqual([]);
    expect(merchantKinds()).toHaveLength(16);
  });

  it("there are enough kinds of each slot to fill every place with a different one", () => {
    for (const slot of ["wall", "rug", "lamp", "garden"] as const) expect(fitting(decorations, slot).length).toBeGreaterThanOrEqual(decorPlaces.filter((p) => p.slot === slot).length);
  });

  // No piece is solid: the solid maps don't take them, so what is reachable with every place filled is what was.
  it("every spot stays reachable with every place filled", () => {
    for (const theme of ["lofi", "office", "christmas", "beach"] as const)
      for (const n of [1, 2, 3, 4])
        for (const scene of ["room", "garden"] as const) {
          const f = sceneFloor(scene, n, theme);
          const usual: [string, { x: number; y: number }][] =
            scene === "garden" ? gardenSpots() : [...[0, 1, 2, 3].map(standSpot), arcadeSpot(0), REFILL_SPOT, WATER_SPOT, BOOK_SPOT].map((s, i) => [`spot ${i}`, s]);
          const home = scene === "garden" ? { x: 12, y: 40 } : deskLayout(n)[0].atDesk;
          for (const p of decorPlaces.filter((p) => p.scene === scene)) {
            const q = nearest(f, p.spot);
            expect(Math.hypot(q.x - p.spot.x, q.y - p.spot.y), `${theme}, ${n} desks, ${p.id}`).toBeLessThanOrEqual(2);
            expect(findPath(f, nearest(f, home), q).at(-1), p.id).toEqual(q);
          }
          for (const [name, s] of usual) {
            const q = nearest(f, s);
            expect(findPath(f, nearest(f, home), q).at(-1), name).toEqual(q);
          }
        }
  });

  it("decorating marks every place by name, and my own Desk among the Room's", () => {
    const spot = deskLayout(2)[1];
    const marks = decorMarks({ decor: { "wall-left": fitting(decorations, "wall")[0] }, deskDecor: { me: "desk-duck" }, members: [{ uid: "me", isMe: true, spot }] });
    expect(marks.map((m) => m.id)).toEqual([...decorPlaces.filter((p) => p.scene === "room").map((p) => p.id), "desk", ...decorPlaces.filter((p) => p.scene === "garden").map((p) => p.id)]);
    expect(marks[0].label).toBe(`Left wall: ${decorations[fitting(decorations, "wall")[0]].name}`);
    expect(marks[1].label).toBe("Right wall: empty");
    const desk = marks.find((m) => m.id === "desk")!;
    expect(desk.label).toBe(`Your Desk: ${decorations["desk-duck"].name}`);
    expect(desk.box.x0).toBeGreaterThan(spot.desk.x);
    expect(desk.box.x1).toBeLessThan(spot.desk.x + DESK_W);
  });

  it("a tap opens only a filled wall, lamp or Garden place", () => {
    const at = (id: string) => {
      const b = placeBox(decorPlaces.find((p) => p.id === id)!);
      return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
    };
    for (const p of decorPlaces) expect(placeAt({ decor: {} }, p.scene, at(p.id)), p.id).toBeUndefined();
    const decor = Object.fromEntries(decorPlaces.map((p) => [p.id, fitting(decorations, p.slot)[0]]));
    for (const p of decorPlaces) expect(placeAt({ decor }, p.scene, at(p.id))?.id, p.id).toBe(p.slot === "rug" ? undefined : p.id);
    expect(placeAt({ decor }, "garden", at("wall-left"))).toBeUndefined();
    expect(placeAt({ decor: { "wall-left": "wall-hologram" } }, "room", at("wall-left"))).toBeUndefined();
  });

  it("points a bubble only at what is in sight", () => {
    const place = (id: string) => decorPlaces.find((p) => p.id === id);
    expect(inSight(undefined, "room")).toBe(true);
    expect(inSight(undefined, "garden")).toBe(false);
    expect(inSight(place("garden-fence"), "room")).toBe(false);
    expect(inSight(place("wall-left"), "room")).toBe(true);
  });

  it("shows a piece stored twice once, and keeps out places it doesn't know", () => {
    expect(shownDecor({ "wall-right": "wall-shelf", "wall-left": "wall-shelf", attic: "wall-pennant" })).toEqual({ "wall-left": "wall-shelf" });
  });
});
