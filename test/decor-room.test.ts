import { describe, expect, it } from "vitest";
import { now, roomWith, signInAs } from "./memory-people";

async function two() {
  const { roomId, joinKey, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  for (const kind of ["wall-shelf", "wall-pennant", "desk-duck"]) await alice.client.grantDecoration(roomId, kind);
  return { roomId, joinKey, alice, bob };
}

describe("Decorations in a Room", () => {
  it("any Member can place, move or put away any owned piece across scenes, and the Room keeps it", async () => {
    const { roomId, alice, bob } = await two();
    expect(await alice.client.placeDecorSpot(roomId, "wall-shelf", { scene: "room", x: 40, y: 30 })).toBe("placed");
    await bob.see(roomId, (v) => v.decorSpots["wall-shelf"]?.x === 40 && v.decorSpots["wall-shelf"]?.scene === "room", now);
    expect(await bob.client.placeDecorSpot(roomId, "wall-shelf", { scene: "farm", x: 88, y: 92 })).toBe("placed");
    await alice.see(roomId, (v) => v.decorSpots["wall-shelf"]?.scene === "farm" && v.decorSpots["wall-shelf"]?.x === 88, now);
    await bob.client.putAwayDecor(roomId, "wall-shelf");
    const v = await alice.see(roomId, (v) => !v.decorSpots["wall-shelf"], now);
    expect(Object.keys(v.decorations).sort()).toEqual(["desk-duck", "wall-pennant", "wall-shelf"]);
  });

  it("only a piece the Room owns can be placed", async () => {
    const { roomId, alice } = await two();
    expect(await alice.client.placeDecorSpot(roomId, "rug-daisy", { scene: "room", x: 50, y: 50 })).toBe("not-owned");
  });

  it("falls back to legacy decor until a piece is moved or put away, and never writes legacy decor", async () => {
    const { roomId, alice } = await two();
    await alice.store.set(`rooms/${roomId}/decor/wall-left`, "wall-shelf");
    await alice.store.set(`rooms/${roomId}/decor/wall-right`, "wall-pennant");
    let v = await alice.see(roomId, (v) => !!v.decorSpots["wall-shelf"], now);
    expect(v.decorSpots["wall-shelf"]).toEqual({ scene: "room", x: 10, y: 25 });
    expect(v.decorSpots["wall-pennant"]).toEqual({ scene: "room", x: 161, y: 25 });
    // Put away writes `false`, suppressing legacy `decor` without touching it.
    await alice.client.putAwayDecor(roomId, "wall-shelf");
    await alice.client.placeDecorSpot(roomId, "wall-pennant", { scene: "garden", x: 60, y: 90 });
    v = await alice.see(roomId, (v) => !v.decorSpots["wall-shelf"] && v.decorSpots["wall-pennant"]?.scene === "garden", now);
    expect(await alice.store.get(`rooms/${roomId}/decor`)).toEqual({ "wall-left": "wall-shelf", "wall-right": "wall-pennant" });
  });

  it("a desk-kind piece can be on Desks and placed freely at the same time, independently", async () => {
    const { roomId, joinKey, alice, bob } = await two();
    await alice.client.setDeskDecor(roomId, "desk-duck");
    await bob.client.setDeskDecor(roomId, "desk-duck");
    await bob.client.placeDecorSpot(roomId, "desk-duck", { scene: "garden", x: 50, y: 100 });
    await bob.client.grantDecoration(roomId, "lamp-lantern");
    let v = await alice.see(roomId, (v) => !!v.deskDecor[bob.uid] && !!v.decorSpots["desk-duck"], now);
    expect(v.deskDecor).toEqual({ [alice.uid]: "desk-duck", [bob.uid]: "desk-duck" });
    expect(v.decorSpots["desk-duck"]).toEqual({ scene: "garden", x: 50, y: 100 });
    await bob.client.leaveRoom(roomId);
    v = await alice.see(roomId, (v) => v.members.length === 1, now);
    expect(v.deskDecor).toEqual({ [alice.uid]: "desk-duck" });
    expect(v.decorSpots["desk-duck"]).toEqual({ scene: "garden", x: 50, y: 100 });
    expect(v.decorations["lamp-lantern"]).toBeDefined();
    const again = await signInAs("bob");
    await again.client.joinRoom(joinKey);
    expect((await again.see(roomId, (v) => v.members.length === 2, now)).deskDecor[bob.uid]).toBeUndefined();
  });

  it("keeps a kind from a newer version when this one changes spots", async () => {
    const { roomId, alice } = await two();
    await alice.store.set(`rooms/${roomId}/decorations/wall-hologram`, { at: 1, by: alice.uid });
    await alice.store.set(`rooms/${roomId}/decorSpots/wall-hologram`, { scene: "room", x: 44, y: 28 });
    await alice.client.placeDecorSpot(roomId, "wall-shelf", { scene: "garden", x: 60, y: 80 });
    const v = await alice.see(roomId, (v) => !!v.decorSpots["wall-shelf"], now);
    expect(v.decorSpots["wall-hologram"]).toEqual({ scene: "room", x: 44, y: 28 });
  });
});
