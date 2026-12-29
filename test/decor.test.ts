import { describe, expect, it } from "vitest";
import { decorArt } from "../src/content/decor-art";
import { decorations, merchantKinds, slotOf, slots } from "../src/content/decorations";
import { clampSpot, decorZ, deskKinds, deskMark, LEGACY_PLACES, resolveDecor, trayKinds } from "../src/decor";
import { deskLayout, DESK_W, floorZ } from "../src/desk-layout";

const size = (art: string) => ({ w: Number(art.match(/width="(\d+)"/)![1]), h: Number(art.match(/height="(\d+)"/)![1]) });
const MAX_SIZE = { wall: [16, 16], rug: [26, 14], lamp: [12, 22], garden: [14, 18], desk: [8, 10] } as const;

describe("Decorations", () => {
  it("every piece has art within its slot size", () => {
    for (const kind of Object.keys(decorations)) {
      const slot = slotOf(kind);
      expect(slots, kind).toContain(slot);
      expect(kind.length, kind).toBeLessThanOrEqual(slot.length + 20);
      expect(decorArt[kind], kind).toBeDefined();
      const { w, h } = size(decorArt[kind]);
      const [mw, mh] = MAX_SIZE[slot];
      expect(w <= mw && h <= mh, `${kind} is ${w}x${h}`).toBe(true);
    }
    expect(Object.keys(decorArt).filter((k) => !Object.hasOwn(decorations, k))).toEqual([]);
    expect(merchantKinds()).toHaveLength(16);
  });

  it("resolves decorSpots, falling back to legacy decor only when unset, and keeps unknown kinds", () => {
    const legacy = {
      "wall-left": "wall-shelf",
      "wall-right": "wall-shelf", // duplicate in legacy: first place wins
      "rug-left": "rug-daisy",
      "garden-path": "garden-gnome",
      attic: "wall-pennant", // unknown legacy place ignored
    };
    const spots = {
      "wall-shelf": { scene: "farm" as const, x: 50, y: 70 },
      "rug-daisy": false as const, // put away suppresses legacy fallback
      "wall-hologram": { scene: "room" as const, x: 20, y: 30 },
      "bad-scene": { scene: "moon" as unknown as "room", x: 10, y: 10 },
    };
    const resolved = resolveDecor(spots, legacy);
    expect(resolved).toEqual({
      "wall-shelf": { scene: "farm", x: 50, y: 70 },
      "garden-gnome": { scene: "garden", x: LEGACY_PLACES.find((p) => p.id === "garden-path")!.at.x, y: LEGACY_PLACES.find((p) => p.id === "garden-path")!.at.y },
      "wall-hologram": { scene: "room", x: 20, y: 30 },
    });
    expect(resolved["rug-daisy"]).toBeUndefined();
    expect(resolved["wall-pennant"]).toBeUndefined();
    expect(resolved["bad-scene"]).toBeUndefined();
  });

  it("clamps pieces inside the 176x144 scene as integers", () => {
    expect(clampSpot(-20, -10, { w: 16, h: 12 })).toEqual({ x: 8, y: 12 });
    expect(clampSpot(200, 200, { w: 16, h: 12 })).toEqual({ x: 168, y: 144 });
    // Odd width stays exact.
    const odd = clampSpot(0, 0, { w: 15, h: 9 });
    expect(odd).toEqual({ x: 7, y: 9 });
    expect(Math.round(odd.x - 15 / 2) || 0).toBe(0);
    const oddRight = clampSpot(176, 144, { w: 15, h: 9 });
    expect(oddRight).toEqual({ x: 168, y: 144 });
    expect(Math.round(oddRight.x - 15 / 2) + 15).toBe(176);
  });

  it("stacks rugs under people, other pieces by depth, and on top of furniture", () => {
    const desk = { x0: 30, y0: 50, x1: 87, y1: 88, z: 70 };
    const couch = { x0: 55, y0: 106, x1: 121, y1: 130, z: 128 };
    const surfaces = [desk, couch];
    expect(decorZ("rug-daisy", 50, 60, surfaces)).toBe(1);
    expect(decorZ("rug-picnic", 80, 120, surfaces)).toBe(1);
    // On open floor: floorZ(y).
    expect(decorZ("lamp-mushroom", 10, 80, surfaces)).toBe(floorZ(80));
    expect(decorZ("wall-painting", 10, 25, surfaces)).toBe(floorZ(25));
    // Foot on top of desk draws above desk's z (70).
    expect(decorZ("desk-duck", 50, 58, surfaces)).toBe(71);
    // Foot on couch cushion draws above couch's z (128).
    expect(decorZ("wall-wreath", 80, 114, surfaces)).toBe(129);
    // Foot in front of desk uses floorZ(y).
    expect(decorZ("lamp-mushroom", 50, 85, surfaces)).toBe(floorZ(85));
  });

  it("lists unplaced known pieces in the tray and owned desk pieces independently", () => {
    const owned = { "wall-shelf": {}, "desk-duck": {}, "rug-daisy": {}, "wall-hologram": {} };
    const placed = { "wall-shelf": { scene: "room" as const, x: 20, y: 30 } };
    expect(trayKinds(owned, placed)).toEqual(["desk-duck", "rug-daisy"]);
    expect(deskKinds(owned)).toEqual(["desk-duck"]);
  });

  it("places my Desk mark inside my own Desk", () => {
    const spot = deskLayout(2)[1];
    const mark = deskMark({ deskDecor: { me: "desk-duck" }, members: [{ uid: "me", isMe: true, spot }] })!;
    expect(mark.label).toBe(`Your Desk: ${decorations["desk-duck"].name}`);
    expect(mark.box.x0).toBeGreaterThan(spot.desk.x);
    expect(mark.box.x1).toBeLessThan(spot.desk.x + DESK_W);
  });
});
