import { get, ref, remove, set, update } from "firebase/database";
import { buy, fish, paying } from "./pay";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs, type Person } from "./people";

const denied = /permission/i;

async function two() {
  const { roomId, joinKey, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  return { roomId, joinKey, alice, bob, mallory: await signInAs("mallory") };
}
const at = (who: Person, roomId: string, path: string) => ref(who.db, `rooms/${roomId}/${path}`);
/** Each of `values` is refused at `path`. */
async function refused(who: Person, roomId: string, path: string, values: unknown[]) {
  for (const value of values) await expect(set(at(who, roomId, path), value), `${path} ${JSON.stringify(value)}`).rejects.toThrow(denied);
}

describe("Decoration rules", () => {
  it("a round trip: bought, placed freely across scenes, moved, put away, put on a Desk, and Desk cleared on leaving", async () => {
    const { roomId, alice, bob } = await two();
    await buy(alice, roomId, "wall-shelf");
    await buy(bob, roomId, "desk-duck");
    expect(await bob.client.placeDecorSpot(roomId, "wall-shelf", { scene: "room", x: 44, y: 28 })).toBe("placed");
    expect(await alice.client.placeDecorSpot(roomId, "wall-shelf", { scene: "farm", x: 100, y: 90 })).toBe("placed");
    await bob.see(roomId, (v) => v.decorSpots["wall-shelf"]?.scene === "farm" && v.decorSpots["wall-shelf"]?.x === 100);
    await bob.client.putAwayDecor(roomId, "wall-shelf");
    await alice.see(roomId, (v) => !v.decorSpots["wall-shelf"] && !!v.decorations["wall-shelf"]);
    expect((await get(at(alice, roomId, "decorSpots/wall-shelf"))).val()).toBe(false);
    // Desk piece can be both placed freely and on a Desk independently.
    await bob.client.placeDecorSpot(roomId, "desk-duck", { scene: "garden", x: 60, y: 110 });
    await bob.client.setDeskDecor(roomId, "desk-duck");
    await alice.see(roomId, (v) => v.deskDecor[bob.uid] === "desk-duck" && v.decorSpots["desk-duck"]?.scene === "garden");
    await alice.client.setDeskDecor(roomId, null);
    await bob.client.leaveRoom(roomId);
    await alice.see(roomId, (v) => v.members.length === 1 && !v.deskDecor[bob.uid] && v.decorSpots["desk-duck"]?.scene === "garden" && !!v.decorations["wall-shelf"]);
  });

  it("decorSpots accept valid spots across all scenes and false, and refuse invalid writes", async () => {
    const { roomId, alice, bob, mallory } = await two();
    await buy(alice, roomId, "wall-shelf");
    await buy(alice, roomId, "desk-duck");
    // Accept valid scenes, edge bounds, and false.
    await set(at(alice, roomId, "decorSpots/wall-shelf"), { scene: "room", x: 0, y: 0 });
    await set(at(bob, roomId, "decorSpots/wall-shelf"), { scene: "garden", x: 176, y: 144 });
    await set(at(alice, roomId, "decorSpots/wall-shelf"), { scene: "farm", x: 88, y: 72 });
    await set(at(bob, roomId, "decorSpots/wall-shelf"), false);
    // Non-member refused.
    await refused(mallory, roomId, "decorSpots/wall-shelf", [{ scene: "room", x: 50, y: 50 }, false]);
    // Unowned kind refused.
    await refused(alice, roomId, "decorSpots/rug-daisy", [{ scene: "room", x: 50, y: 50 }, false]);
    // Bad shapes, unknown scene, out-of-bounds, non-integers, extra keys, true, null refused.
    await refused(alice, roomId, "decorSpots/wall-shelf", [
      true,
      null,
      "wall-shelf",
      {},
      { scene: "room", x: 50 },
      { scene: "attic", x: 50, y: 50 },
      { scene: "room", x: -1, y: 50 },
      { scene: "room", x: 177, y: 50 },
      { scene: "room", x: 50, y: -1 },
      { scene: "room", x: 50, y: 145 },
      { scene: "room", x: 50.5, y: 50 },
      { scene: "room", x: 50, y: 50.2 },
      { scene: "room", x: "50", y: 50 },
      { scene: "room", x: 50, y: 50, extra: 1 },
    ]);
    await expect(remove(at(alice, roomId, "decorSpots/wall-shelf"))).rejects.toThrow(denied);
  });

  it("are for Members only", async () => {
    const { roomId, alice, mallory } = await two();
    await buy(alice, roomId, "wall-shelf");
    // Even naming a real item, which would otherwise buy the piece.
    await expect(update(ref(mallory.db, `rooms/${roomId}`), paying(mallory, "rug-daisy", [await fish(alice, roomId)]))).rejects.toThrow(denied);
    await refused(mallory, roomId, "decor/wall-left", ["wall-shelf"]);
    await set(at(alice, roomId, "decor/wall-left"), "wall-shelf");
    await refused(mallory, roomId, "decor/wall-left", [null]);
    await refused(mallory, roomId, `deskDecor/${mallory.uid}`, ["desk-duck", null]);
  });

  it("let a piece be added once, never rewritten or deleted", async () => {
    const { roomId, alice, bob } = await two();
    const coin = await fish(alice, roomId);
    const room = ref(alice.db, `rooms/${roomId}`);
    await expect(update(room, paying(alice, "hat-top", [coin]))).rejects.toThrow(denied);
    // Each with a good payment, so it is the piece that is refused.
    for (const over of [{ at: 5 }, { by: bob.uid }, { more: 1 }]) await expect(update(room, paying(alice, "rug-daisy", [coin], over)), JSON.stringify(over)).rejects.toThrow(denied);
    await refused(alice, roomId, "decorations/rug-daisy", [true]);
    await update(room, paying(alice, "rug-daisy", [coin]));
    await expect(update(ref(bob.db, `rooms/${roomId}`), paying(bob, "rug-daisy", [await fish(bob, roomId)]))).rejects.toThrow(denied);
    await refused(bob, roomId, "decorations/rug-daisy", [null]);
    await refused(alice, roomId, "decorations/rug-daisy/by", [bob.uid, null]);
    await refused(alice, roomId, "decorations", [null]);
    await expect(remove(at(alice, roomId, "decorations/rug-daisy"))).rejects.toThrow(denied);
  });

  it("still holds legacy decor places to an owned piece of its slot, in one place at a time", async () => {
    const { roomId, alice, bob } = await two();
    for (const kind of ["wall-shelf", "rug-daisy", "garden-gnome", "desk-duck"]) await buy(alice, roomId, kind);
    await refused(bob, roomId, "decor/wall-left", ["wall-pennant", "rug-daisy", "desk-duck", "wall-shelf/by", 5]);
    await refused(bob, roomId, "decor/attic", ["wall-shelf"]);
    await refused(bob, roomId, "decor/desk", ["desk-duck"]);
    await set(at(bob, roomId, "decor/wall-left"), "wall-shelf");
    await refused(bob, roomId, "decor/wall-right", ["wall-shelf"]);
    await set(at(bob, roomId, "decor/garden-fence"), "garden-gnome");
    await refused(bob, roomId, "decor/garden-path", ["garden-gnome"]);
    // Moved in one write.
    await update(at(bob, roomId, "decor"), { "wall-right": "wall-shelf", "wall-left": null });
  });

  it("let only its Member change a Desk", async () => {
    const { roomId, alice, bob } = await two();
    await buy(alice, roomId, "desk-duck");
    await buy(alice, roomId, "wall-shelf");
    await set(at(alice, roomId, `deskDecor/${alice.uid}`), "desk-duck");
    await refused(bob, roomId, `deskDecor/${alice.uid}`, ["desk-duck", null]);
    await refused(alice, roomId, `deskDecor/${alice.uid}`, ["desk-globe", "wall-shelf", true]);
  });

  it("still refuses a legacy decor move made on stale reads", async () => {
    const { roomId, alice, bob } = await two();
    for (const kind of ["wall-shelf", "wall-pennant"]) await buy(alice, roomId, kind);
    await set(at(alice, roomId, "decor/wall-left"), "wall-shelf");
    await set(at(alice, roomId, "decor/wall-left"), "wall-pennant");
    await expect(update(at(bob, roomId, "decor"), { "wall-right": "wall-shelf", "wall-left": null })).rejects.toThrow(denied);
    expect((await get(at(alice, roomId, "decor"))).val()).toEqual({ "wall-left": "wall-pennant" });
  });
});
