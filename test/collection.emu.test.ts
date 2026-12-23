import { ref, remove, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs, type Person } from "./people";

const denied = /permission/i;
const id = "a".repeat(20);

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
/** Alice's catch, in the Pantry; returns when it got there. */
async function catchOf(alice: Person, roomId: string) {
  await set(at(alice, roomId, `pantry/${id}`), { kind: "pike", by: alice.uid, at: serverTimestamp(), size: 60 });
  return (await alice.store.get(`rooms/${roomId}/pantry/${id}/at`)) as number;
}

describe("Collection rules", () => {
  it("a round trip: a Pantry item, found in its maker's name, and marked seen", async () => {
    const { roomId, alice, bob } = await two();
    // A crop needs Focus to ripen, so a catch stands in for it here.
    await catchOf(alice, roomId);
    const v = await bob.see(roomId, (v) => v.pantry.length === 1);
    await bob.client.backfillFinds(roomId, v.pantry, v.found);
    await bob.see(roomId, (v) => v.found.pike?.by === alice.uid && v.newFinds.length === 1);
    await bob.client.seenFinds(roomId, ["pike"]);
    await bob.see(roomId, (v) => v.newFinds.length === 0);
    // A bigger one still goes on top of a counted find.
    expect(await bob.client.foundUpdate(roomId, "pike", 90)).toEqual({ first: false, biggest: true });
  });

  it("let a find be counted only exactly as the Pantry item has it", async () => {
    const { roomId, alice, bob, mallory } = await two();
    const when = await catchOf(alice, roomId);
    const good = { by: alice.uid, at: when, from: id, size: 60, sizeBy: alice.uid };
    await refused(mallory, roomId, "found/pike", [good]);
    await refused(bob, roomId, "found/pike", [
      { ...good, by: bob.uid, sizeBy: bob.uid }, { ...good, at: when - 1 }, { ...good, size: 61 }, { ...good, sizeBy: bob.uid },
      { by: alice.uid, at: when, from: id }, { ...good, from: "b".repeat(20) }, { ...good, from: 5 }, { ...good, old: false },
      { by: alice.uid, at: when, size: 60, sizeBy: alice.uid }, { by: bob.uid, at: serverTimestamp(), old: true },
    ]);
    // Another kind's item vouches for nothing.
    await refused(bob, roomId, "found/carp", [good]);
    await refused(bob, roomId, "found/carrot", [{ by: alice.uid, at: when, from: id }]);
    await set(at(bob, roomId, "found/pike"), { ...good, old: true });
  });

  it("never let a first find be overwritten, by either way of writing one", async () => {
    const { roomId, alice, bob } = await two();
    const when = await catchOf(alice, roomId);
    await set(at(bob, roomId, "found/pike"), { by: bob.uid, at: serverTimestamp(), size: 50, sizeBy: bob.uid });
    await refused(alice, roomId, "found/pike", [{ by: alice.uid, at: when, from: id, size: 60, sizeBy: alice.uid }, null]);
    await refused(alice, roomId, "found/pike/from", [id]);
    await refused(alice, roomId, "found/pike/by", [alice.uid]);
    await refused(alice, roomId, "found/pike/old", [true]);
    await expect(update(at(alice, roomId, "found/pike"), { by: alice.uid, at: when, from: id })).rejects.toThrow(denied);
  });

  it("keep a counted find's source", async () => {
    const { roomId, alice, bob } = await two();
    const when = await catchOf(alice, roomId);
    await set(at(bob, roomId, "found/pike"), { by: alice.uid, at: when, from: id, size: 60, sizeBy: alice.uid, old: true });
    for (const part of ["from", "old", "by"]) await expect(remove(at(bob, roomId, `found/pike/${part}`)), part).rejects.toThrow(denied);
  });

  it("let a Member mark only their own finds as seen", async () => {
    const { roomId, alice, bob, mallory } = await two();
    const mine = `members/${alice.uid}/foundSeen/pike`;
    await refused(bob, roomId, mine, [true]);
    await refused(mallory, roomId, mine, [true]);
    await refused(alice, roomId, mine, [false, 1, "yes"]);
    await refused(alice, roomId, `members/${alice.uid}/foundSeen/Pike!`, [true]);
    await refused(alice, roomId, `members/${alice.uid}/foundSeen`, [true, "pike"]);
    await set(at(alice, roomId, mine), true);
  });
});
