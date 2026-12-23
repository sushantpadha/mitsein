import { describe, expect, it } from "vitest";
import { decorPlaces, standsAtPlace } from "../src/decor";
import type { RoomView } from "../src/view-model";
import { now, roomWith, signInAs } from "./memory-people";

async function two() {
  const { roomId, joinKey, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  for (const kind of ["wall-shelf", "wall-pennant", "desk-duck"]) await alice.client.grantDecoration(roomId, kind);
  return { roomId, joinKey, alice, bob };
}

describe("Decorations in a Room", () => {
  it("any Member changes a shared place, and a piece taken down is kept", async () => {
    const { roomId, alice, bob } = await two();
    expect(await alice.client.placeDecoration(roomId, "wall-left", "wall-shelf")).toBe("placed");
    await bob.see(roomId, (v) => v.decor["wall-left"] === "wall-shelf", now);
    await bob.client.takeDown(roomId, "wall-left");
    const v = await alice.see(roomId, (v) => !v.decor["wall-left"], now);
    expect(Object.keys(v.decorations).sort()).toEqual(["desk-duck", "wall-pennant", "wall-shelf"]);
  });

  it("only a piece the Room owns can be placed", async () => {
    const { roomId, alice } = await two();
    expect(await alice.client.placeDecoration(roomId, "rug-left", "rug-daisy")).toBe("not-owned");
  });

  it("two people changing one place at once leave one of the two pieces there, and both still owned", async () => {
    const { roomId, alice, bob } = await two();
    await Promise.all([alice.client.placeDecoration(roomId, "wall-left", "wall-shelf"), bob.client.placeDecoration(roomId, "wall-left", "wall-pennant")]);
    const a = await alice.see(roomId, (v) => !!v.decor["wall-left"], now);
    const b = await bob.see(roomId, (v) => !!v.decor["wall-left"], now);
    expect(a.decor).toEqual(b.decor);
    expect(["wall-shelf", "wall-pennant"]).toContain(a.decor["wall-left"]);
    expect(a.decorations["wall-shelf"] && a.decorations["wall-pennant"]).toBeTruthy();
  });

  it("a piece stands in one place: two people putting it in two at once leave it in one", async () => {
    const { roomId, alice, bob } = await two();
    await Promise.all([alice.client.placeDecoration(roomId, "wall-left", "wall-shelf"), bob.client.placeDecoration(roomId, "wall-right", "wall-shelf")]);
    const stored = await alice.store.get(`rooms/${roomId}/decor`);
    expect(Object.values(stored)).toEqual(["wall-shelf"]);
  });

  it("each Desk shows its own Member's choice, gone when they leave; the Room keeps the rest", async () => {
    const { roomId, joinKey, alice, bob } = await two();
    await alice.client.setDeskDecor(roomId, "desk-duck");
    await bob.client.setDeskDecor(roomId, "desk-duck");
    await bob.client.placeDecoration(roomId, "wall-left", "wall-shelf");
    await bob.client.grantDecoration(roomId, "lamp-lantern");
    let v = await alice.see(roomId, (v) => !!v.deskDecor[bob.uid], now);
    expect(v.deskDecor).toEqual({ [alice.uid]: "desk-duck", [bob.uid]: "desk-duck" });
    await bob.client.leaveRoom(roomId);
    v = await alice.see(roomId, (v) => v.members.length === 1, now);
    expect(v.deskDecor).toEqual({ [alice.uid]: "desk-duck" });
    expect(v.decor["wall-left"]).toBe("wall-shelf");
    expect(v.decorations["lamp-lantern"]).toBeDefined();
    const again = await signInAs("bob");
    await again.client.joinRoom(joinKey);
    expect((await again.see(roomId, (v) => v.members.length === 2, now)).deskDecor[bob.uid]).toBeUndefined();
  });

  it("keeps a kind from a newer version when this one changes places", async () => {
    const { roomId, alice } = await two();
    await alice.store.set(`rooms/${roomId}/decorations/wall-hologram`, { at: 1, by: alice.uid });
    await alice.store.set(`rooms/${roomId}/decor/wall-left`, "wall-hologram");
    await alice.client.placeDecoration(roomId, "wall-right", "wall-shelf");
    const v = await alice.see(roomId, (v) => !!v.decor["wall-right"], now);
    expect(v.decor["wall-left"]).toBe("wall-hologram");
  });

  it("a Place a Break Activity has overridden is not standing there", async () => {
    const { roomId, alice } = await two();
    const wall = decorPlaces.find((p) => p.id === "wall-left")!;
    const me = (v: RoomView) => v.members.find((m) => m.isMe)!;
    const presence = alice.client.connect(roomId, "desktop");
    await alice.client.startBreak(roomId, "stand");
    await alice.client.walkTo(roomId, { scene: "room", ...wall.spot });
    await alice.see(roomId, (v) => standsAtPlace(me(v), wall), now);
    await alice.client.setBreakActivity(roomId, "couch");
    const v = await alice.see(roomId, (v) => me(v).activity === "couch", now);
    expect(me(v).place).toMatchObject(wall.spot);
    expect(standsAtPlace(me(v), wall)).toBe(false);
    await presence.disconnect();
  });
});
