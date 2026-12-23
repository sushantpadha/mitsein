import { ref, remove, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs, type Person } from "./people";

const denied = /permission/i;
const id = "a".repeat(20);
const angling = (over: Record<string, unknown> = {}) => ({ spot: 0, pose: "wait", at: serverTimestamp(), ...over });
const record = (by: Person, over: Record<string, unknown> = {}) => ({ by: by.uid, at: serverTimestamp(), size: 60, sizeBy: by.uid, ...over });
const caught = (by: Person, over: Record<string, unknown> = {}) => ({ kind: "pike", by: by.uid, at: serverTimestamp(), size: 60, ...over });

async function two() {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  return { roomId, alice, bob, mallory: await signInAs("mallory") };
}
const at = (who: Person, roomId: string, path: string) => ref(who.db, `rooms/${roomId}/${path}`);
/** Each of `values` is refused at `path`. */
async function refused(who: Person, roomId: string, path: string, values: unknown[]) {
  for (const value of values) await expect(set(at(who, roomId, path), value), `${path} ${JSON.stringify(value)}`).rejects.toThrow(denied);
}

describe("Fishing rules", () => {
  it("a round trip: two anglers, a bite, a catch kept, seen by the other", async () => {
    const { roomId, alice, bob } = await two();
    for (const p of [alice, bob]) await p.client.connect(roomId, "desktop").markActive();
    await alice.client.startBreak(roomId, "fish");
    await bob.client.startBreak(roomId, "fish");
    await bob.see(roomId, (v) => v.members.every((m) => m.where.pose === "fish"));
    await alice.client.setFishing(roomId, "bite");
    await bob.see(roomId, (v) => v.members.find((m) => m.uid === alice.uid)?.fishing?.pose === "bite");
    expect(await alice.client.landed(roomId, "pike", 60)).toEqual({ first: true, biggest: false });
    expect(await bob.client.landed(roomId, "pike", 82)).toEqual({ first: false, biggest: true });
    const item = alice.client.newItemId(roomId);
    expect(await alice.client.keepFish(roomId, item, "pike", 60)).toBe("kept");
    await bob.see(roomId, (v) => v.biggest?.size === 82 && v.pantry[0]?.id === item && v.pantry[0].size === 60);
    expect(await bob.client.consume(roomId, [item])).toBe(true);
    await bob.client.setBreakActivity(roomId, "couch");
    await bob.client.setBreakActivity(roomId, "fish");
    await alice.client.clearFishing(roomId);
    await alice.client.leaveRoom(roomId);
    await bob.client.leaveRoom(roomId);
  });

  it("keep outsiders out", async () => {
    const { roomId, alice, mallory } = await two();
    await refused(mallory, roomId, `fishing/${mallory.uid}`, [angling()]);
    await refused(mallory, roomId, "found/pike", [record(mallory)]);
    await refused(mallory, roomId, `pantry/${id}`, [caught(mallory)]);
    await set(at(alice, roomId, `fishing/${alice.uid}`), angling());
    await set(at(alice, roomId, "found/pike"), record(alice));
    await expect(remove(at(mallory, roomId, `fishing/${alice.uid}`))).rejects.toThrow(denied);
    await refused(mallory, roomId, "found/pike/size", [200]);
  });

  it("let a Member write only their own line, in shape", async () => {
    const { roomId, alice, bob } = await two();
    const mine = `fishing/${alice.uid}`;
    await refused(bob, roomId, mine, [angling()]);
    await refused(alice, roomId, mine, [
      angling({ spot: 4 }), angling({ spot: -1 }), angling({ spot: 0.5 }), angling({ spot: "0" }), angling({ pose: "dance" }),
      angling({ at: 5 }), angling({ kind: "Pike!" }), angling({ kind: "x".repeat(25) }), angling({ size: 0 }), angling({ size: 301 }),
      angling({ size: 1.5 }), angling({ extra: 1 }), { spot: 0, pose: "wait" }, "wait",
    ]);
    await set(at(alice, roomId, mine), angling({ pose: "catch", kind: "pike", size: 82 }));
    await expect(remove(at(bob, roomId, mine))).rejects.toThrow(denied);
    for (const part of ["spot", "pose", "at"]) await expect(remove(at(alice, roomId, `${mine}/${part}`)), part).rejects.toThrow(denied);
    await remove(at(alice, roomId, mine));
  });

  it("take the fish activity only on a Break", async () => {
    const { roomId, alice } = await two();
    await alice.client.startFocus(roomId);
    await refused(alice, roomId, `timers/${alice.uid}/activity`, ["fish"]);
  });

  it("keep a first find as it was, as me, now", async () => {
    const { roomId, alice, bob } = await two();
    await refused(bob, roomId, "found/pike", [
      record(alice), record(bob, { sizeBy: alice.uid }), record(bob, { at: 5 }), record(bob, { size: 0 }), record(bob, { size: 301 }),
      record(bob, { size: 1.5 }), record(bob, { size: "60" }), record(bob, { extra: 1 }), { by: bob.uid, at: serverTimestamp(), size: 60 },
      { by: bob.uid, at: serverTimestamp(), sizeBy: bob.uid }, { by: bob.uid }, true,
    ]);
    await refused(bob, roomId, "found/Pike!", [record(bob)]);
    await set(at(alice, roomId, "found/pike"), record(alice));
    await refused(bob, roomId, "found/pike", [record(bob), record(bob, { size: 90 }), null]);
    await refused(bob, roomId, "found/pike/by", [bob.uid]);
    await refused(bob, roomId, "found/pike/at", [5]);
    for (const part of ["by", "at", "size", "sizeBy"]) await expect(remove(at(bob, roomId, `found/pike/${part}`)), part).rejects.toThrow(denied);
    await expect(remove(at(alice, roomId, "found"))).rejects.toThrow(denied);
  });

  it("only raise the biggest, in the catcher's own name", async () => {
    const { roomId, alice, bob } = await two();
    await set(at(alice, roomId, "found/pike"), record(alice));
    const bigger = (size: number, sizeBy: string) => update(at(bob, roomId, "found/pike"), { size, sizeBy });
    await expect(bigger(59, bob.uid)).rejects.toThrow(denied);
    await expect(bigger(60, bob.uid)).rejects.toThrow(denied);
    await expect(bigger(90, alice.uid)).rejects.toThrow(denied);
    await refused(bob, roomId, "found/pike/size", [90, 59, 301]);
    await refused(bob, roomId, "found/pike/sizeBy", [bob.uid]);
    await bigger(90, bob.uid);
    await expect(update(at(alice, roomId, "found/pike"), { size: 80, sizeBy: alice.uid })).rejects.toThrow(denied);
  });

  it("take only my own catch into the Pantry, in shape, and never change it", async () => {
    const { roomId, alice, bob } = await two();
    await refused(bob, roomId, `pantry/${id}`, [
      caught(alice), caught(bob, { size: 0 }), caught(bob, { size: 301 }), caught(bob, { size: 1.5 }), caught(bob, { size: "60" }),
      caught(bob, { kind: "Pike!" }), caught(bob, { kind: "x".repeat(25) }), caught(bob, { at: 5 }), caught(bob, { extra: 1 }),
      { by: bob.uid, size: 60 },
    ]);
    await set(at(bob, roomId, `pantry/${id}`), caught(bob));
    await refused(alice, roomId, `pantry/${id}`, [caught(alice)]);
    await refused(alice, roomId, `pantry/${id}/size`, [200]);
    await refused(alice, roomId, `pantry/${id}/by`, [alice.uid]);
    await expect(remove(at(alice, roomId, `pantry/${id}/size`))).rejects.toThrow(denied);
    await remove(at(alice, roomId, `pantry/${id}`));
  });
});
