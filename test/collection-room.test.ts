import { describe, expect, it } from "vitest";
import { crops } from "../src/content/crops";
import { advance, now, roomWith, type Person } from "./memory-people";

const HOUR = 3_600_000;

async function two() {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  return { roomId, alice, bob };
}
/** A crop planted by `who` in Plot `i`, ripe; returns its id. */
async function ripeCrop(who: Person, roomId: string, i: number, kind: keyof typeof crops = "carrot") {
  await who.client.plant(roomId, i, kind);
  await who.store.set(`rooms/${roomId}/focusTotal`, ((await who.store.get(`rooms/${roomId}/focusTotal`)) ?? 0) + crops[kind].minutes);
  return (await who.store.get(`rooms/${roomId}/plots/${i}/id`)) as string;
}
const look = (who: Person, roomId: string) => who.see(roomId, () => true, now);

describe("The Collection", () => {
  it("counts a harvest as found by whoever grew it, and keeps that first find", async () => {
    const { roomId, alice, bob } = await two();
    const first = await ripeCrop(alice, roomId, 0);
    await bob.client.harvest(roomId, 0, first);
    const seen = await bob.see(roomId, (v) => !!v.found.carrot);
    expect(seen.found.carrot.by).toBe(alice.uid);
    advance(HOUR);
    await bob.client.harvest(roomId, 1, await ripeCrop(bob, roomId, 1));
    const later = await alice.see(roomId, (v) => v.pantry.length === 2);
    expect(later.found.carrot).toEqual(seen.found.carrot);
  });

  it("keeps one first find when two come at once", async () => {
    const { roomId, alice, bob } = await two();
    const results = await Promise.all([alice.client.landed(roomId, "pike", 60), bob.client.landed(roomId, "pike", 82)]);
    expect(results.filter((r) => r.first)).toHaveLength(1);
    const winner = results[0].first ? alice : bob;
    for (const p of [alice, bob]) {
      const v = await p.see(roomId, (v) => v.biggest?.size === 82);
      expect(v.found.pike.by).toBe(winner.uid);
    }
  });

  it("keeps one first find when two harvests of a new crop land at once, and loses neither", async () => {
    const { roomId, alice, bob } = await two();
    const a = await ripeCrop(alice, roomId, 0), b = await ripeCrop(bob, roomId, 1);
    expect(await Promise.all([alice.client.harvest(roomId, 0, a), bob.client.harvest(roomId, 1, b)])).toEqual(["harvested", "harvested"]);
    const v = await alice.see(roomId, (v) => v.pantry.length === 2 && !!v.found.carrot);
    expect([alice.uid, bob.uid]).toContain(v.found.carrot.by);
  });

  it("never loses a harvest when the find won't save", async () => {
    const { roomId, alice, bob } = await two();
    const id = await ripeCrop(alice, roomId, 0);
    const update = alice.store.update;
    alice.store.update = (changes, expect) => (Object.keys(changes).some((p) => p.includes("/found/")) ? Promise.reject(new Error("PERMISSION_DENIED")) : update(changes, expect));
    expect(await alice.client.harvest(roomId, 0, id)).toBe("harvested");
    const v = await bob.see(roomId, (v) => v.pantry.length === 1);
    expect(v.found.carrot).toBeUndefined();
    // The next client to look counts it.
    await bob.client.backfillFinds(roomId, v.pantry, v.found);
    expect((await bob.see(roomId, (v) => !!v.found.carrot)).found.carrot.by).toBe(alice.uid);
  });

  it("waits for a Member who was away, until they have been shown it", async () => {
    const { roomId, alice, bob } = await two();
    bob.store.goOffline();
    advance(HOUR);
    await alice.client.harvest(roomId, 0, await ripeCrop(alice, roomId, 0));
    await alice.client.landed(roomId, "perch", 30);
    advance(HOUR);
    bob.store.goOnline();
    const back = await bob.see(roomId, (v) => v.newFinds.length === 2);
    expect(back.newFinds.map((f) => [f.kind, f.by])).toEqual([["carrot", alice.uid], ["perch", alice.uid]]);
    await bob.client.seenFinds(roomId, back.newFinds.map((f) => f.kind));
    await bob.see(roomId, (v) => v.newFinds.length === 0);
    // Alice has her own marks.
    expect((await look(alice, roomId)).newFinds).toHaveLength(2);
  });

  it("counts what was in the Pantry already: once, from the earliest item, in its maker's name and date, quietly", async () => {
    const { roomId, alice, bob } = await two();
    const put = (who: Person, id: string, value: object) => who.store.set(`rooms/${roomId}/pantry/${id}`, value);
    const then = now();
    await put(alice, "a".repeat(20), { kind: "tomato", by: alice.uid, at: then });
    await put(alice, "b".repeat(20), { kind: "pike", by: alice.uid, at: then + 1, size: 70 });
    await put(bob, "c".repeat(20), { kind: "tomato", by: bob.uid, at: then + 2 });
    await alice.client.leaveRoom(roomId);
    advance(48 * HOUR);
    const before = await bob.see(roomId, (v) => v.pantry.length === 3);
    let writes = 0;
    const update = bob.store.update;
    bob.store.update = (changes, expect) => (writes++, update(changes, expect));
    await bob.client.backfillFinds(roomId, before.pantry, before.found);
    const after = await bob.see(roomId, (v) => Object.keys(v.found).length === 2);
    expect(after.found.tomato).toMatchObject({ by: alice.uid, at: then });
    expect(after.found.pike).toMatchObject({ by: alice.uid, at: then + 1, size: 70, sizeBy: alice.uid });
    expect(after.newFinds).toEqual([]);
    expect(writes).toBe(2);
    // Not again, even from the old view.
    await bob.client.backfillFinds(roomId, before.pantry, before.found);
    expect(writes).toBe(2);
  });

  it("is safe with several clients counting at once, and does not retry a refusal", async () => {
    const { roomId, alice, bob } = await two();
    await alice.store.set(`rooms/${roomId}/pantry/${"a".repeat(20)}`, { kind: "tomato", by: alice.uid, at: now() });
    const v = await alice.see(roomId, (v) => v.pantry.length === 1);
    await Promise.all([alice.client.backfillFinds(roomId, v.pantry, v.found), bob.client.backfillFinds(roomId, v.pantry, v.found)]);
    expect((await bob.see(roomId, (v) => !!v.found.tomato)).found.tomato.by).toBe(alice.uid);
  });

  it("keeps a kind from a newer client", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.foundUpdate(roomId, "moon-melon");
    const v = await bob.see(roomId, (v) => v.newFinds.length === 1);
    expect(v.found["moon-melon"].by).toBe(alice.uid);
  });
});
