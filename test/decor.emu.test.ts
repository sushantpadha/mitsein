import { get, ref, remove, serverTimestamp, set, update } from "firebase/database";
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
const owned = (who: Person) => ({ at: serverTimestamp(), by: who.uid });

describe("Decoration rules", () => {
  it("a round trip: given, placed, moved, taken down, put on a Desk, and cleared on leaving", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.grantDecoration(roomId, "wall-shelf");
    await alice.client.grantDecoration(roomId, "wall-shelf");
    await bob.client.grantDecoration(roomId, "desk-duck");
    expect(await bob.client.placeDecoration(roomId, "wall-left", "wall-shelf")).toBe("placed");
    expect(await alice.client.placeDecoration(roomId, "wall-right", "wall-shelf")).toBe("placed");
    await bob.see(roomId, (v) => v.decor["wall-right"] === "wall-shelf" && !v.decor["wall-left"]);
    await bob.client.takeDown(roomId, "wall-right");
    await bob.client.setDeskDecor(roomId, "desk-duck");
    await alice.see(roomId, (v) => v.deskDecor[bob.uid] === "desk-duck" && !!v.decorations["wall-shelf"]);
    // Taking down an empty place, and clearing an empty Desk, are fine.
    await alice.client.takeDown(roomId, "rug-left");
    await alice.client.setDeskDecor(roomId, null);
    await bob.client.leaveRoom(roomId);
    await alice.see(roomId, (v) => v.members.length === 1 && !v.deskDecor[bob.uid] && !!v.decorations["desk-duck"]);
  });

  it("are for Members only", async () => {
    const { roomId, alice, mallory } = await two();
    await alice.client.grantDecoration(roomId, "wall-shelf");
    await refused(mallory, roomId, "decorations/rug-daisy", [owned(mallory)]);
    await refused(mallory, roomId, "decor/wall-left", ["wall-shelf"]);
    await set(at(alice, roomId, "decor/wall-left"), "wall-shelf");
    await refused(mallory, roomId, "decor/wall-left", [null]);
    await refused(mallory, roomId, `deskDecor/${mallory.uid}`, ["desk-duck", null]);
  });

  it("let a piece be added once, never rewritten or deleted", async () => {
    const { roomId, alice, bob } = await two();
    await refused(alice, roomId, "decorations/hat-top", [owned(alice)]);
    await refused(alice, roomId, "decorations/rug-daisy", [{ at: 5, by: alice.uid }, { at: serverTimestamp(), by: bob.uid }, { ...owned(alice), more: 1 }, true]);
    await set(at(alice, roomId, "decorations/rug-daisy"), owned(alice));
    await refused(bob, roomId, "decorations/rug-daisy", [owned(bob), null]);
    await refused(alice, roomId, "decorations/rug-daisy/by", [bob.uid, null]);
    await refused(alice, roomId, "decorations", [null]);
    await expect(remove(at(alice, roomId, "decorations/rug-daisy"))).rejects.toThrow(denied);
  });

  it("hold a shared place to an owned piece of its slot, in one place at a time", async () => {
    const { roomId, alice, bob } = await two();
    for (const kind of ["wall-shelf", "rug-daisy", "garden-gnome", "desk-duck"]) await set(at(alice, roomId, `decorations/${kind}`), owned(alice));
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
    await set(at(alice, roomId, "decorations/desk-duck"), owned(alice));
    await set(at(alice, roomId, "decorations/wall-shelf"), owned(alice));
    await set(at(alice, roomId, `deskDecor/${alice.uid}`), "desk-duck");
    await refused(bob, roomId, `deskDecor/${alice.uid}`, ["desk-duck", null]);
    await refused(alice, roomId, `deskDecor/${alice.uid}`, ["desk-globe", "wall-shelf", true]);
  });

  it("refuse a move made on stale reads, which would take down what was put there since", async () => {
    const { roomId, alice, bob } = await two();
    for (const kind of ["wall-shelf", "wall-pennant"]) await set(at(alice, roomId, `decorations/${kind}`), owned(alice));
    await set(at(alice, roomId, "decor/wall-left"), "wall-shelf");
    // Bob has read the shelf at wall-left; Alice then stands the pennant there.
    await set(at(alice, roomId, "decor/wall-left"), "wall-pennant");
    await expect(update(at(bob, roomId, "decor"), { "wall-right": "wall-shelf", "wall-left": null })).rejects.toThrow(denied);
    expect((await get(at(alice, roomId, "decor"))).val()).toEqual({ "wall-left": "wall-pennant" });
  });

  it("allow a take-down, a move, and a move onto a filled place", async () => {
    const { roomId, alice, bob } = await two();
    for (const kind of ["wall-shelf", "wall-pennant", "garden-gnome"]) await set(at(alice, roomId, `decorations/${kind}`), owned(alice));
    const stored = async () => (await get(at(alice, roomId, "decor"))).val();
    await set(at(alice, roomId, "decor/wall-left"), "wall-shelf");
    await set(at(bob, roomId, "decor/wall-left"), null);
    expect(await stored()).toBeNull();
    await set(at(alice, roomId, "decor/wall-left"), "wall-shelf");
    await update(at(bob, roomId, "decor"), { "wall-right": "wall-shelf", "wall-left": null });
    expect(await stored()).toEqual({ "wall-right": "wall-shelf" });
    await set(at(alice, roomId, "decor/wall-left"), "wall-pennant");
    await set(at(alice, roomId, "decor/garden-path"), "garden-gnome");
    await update(at(bob, roomId, "decor"), { "wall-right": "wall-pennant", "wall-left": null });
    expect(await stored()).toEqual({ "wall-right": "wall-pennant", "garden-path": "garden-gnome" });
    await update(at(bob, roomId, "decor"), { "garden-lawn": "garden-gnome", "garden-path": null });
    expect(await stored()).toEqual({ "wall-right": "wall-pennant", "garden-lawn": "garden-gnome" });
  });
});
