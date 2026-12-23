import { ref, remove, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs, type Person } from "./people";

const denied = /permission/i;
const id = "a".repeat(20);
const sown = (by: Person, over: Record<string, unknown> = {}) => ({ id, kind: "carrot", by: by.uid, at: serverTimestamp(), focus: 0, ...over });

async function two() {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  return { roomId, alice, bob, mallory: await signInAs("mallory") };
}
/** `who` logs `minutes` of Focus by writing the total, which the rules let a Member raise. */
const grow = (who: Person, roomId: string, minutes: number) => set(ref(who.db, `rooms/${roomId}/focusTotal`), minutes);

describe("Garden rules", () => {
  it("a round trip: plant, water, harvest and use, seen by the other Member", async () => {
    const { roomId, alice, bob } = await two();
    expect(await alice.client.plant(roomId, 0, "carrot")).toBe("planted");
    await bob.see(roomId, (v) => !!v.plots[0]);
    const crop: string = (await bob.store.get(`rooms/${roomId}/plots/0`)).id;
    expect(await bob.client.water(roomId, 0, crop)).toMatch(/watered|done/);
    await grow(alice, roomId, 100);
    expect(await bob.client.harvest(roomId, 0, crop)).toBe("harvested");
    await alice.see(roomId, (v) => !v.plots[0] && v.pantry[0]?.id === crop && v.pantry[0].by === alice.uid);
    expect(await alice.client.harvest(roomId, 0, crop)).toBe("gone");
    expect(await alice.client.consume(roomId, [crop])).toBe(true);
    expect(await bob.client.consume(roomId, [crop])).toBe(false);
    await alice.client.plant(roomId, 1, "tomato");
    const other = (await alice.store.get(`rooms/${roomId}/plots/1`)).id;
    expect(await bob.client.clearPlot(roomId, 1, other)).toBe("cleared");
    await alice.client.leaveRoom(roomId);
    await bob.client.leaveRoom(roomId);
  });

  it("keep outsiders out", async () => {
    const { roomId, alice, mallory } = await two();
    await expect(set(ref(mallory.db, `rooms/${roomId}/plots/0`), sown(mallory))).rejects.toThrow(denied);
    await set(ref(alice.db, `rooms/${roomId}/plots/0`), sown(alice));
    await expect(remove(ref(mallory.db, `rooms/${roomId}/plots/0`))).rejects.toThrow(denied);
    await expect(update(ref(mallory.db, `rooms/${roomId}/plots/0`), { boost: 30, wateredOn: "2026-03-04" })).rejects.toThrow(denied);
    await expect(update(ref(mallory.db, `rooms/${roomId}`), { "plots/0": null, [`pantry/${id}`]: { kind: "carrot", by: alice.uid, at: serverTimestamp() } })).rejects.toThrow(denied);
  });

  it("plant only an empty Plot, as me, now, from the Room's total, in shape", async () => {
    const { roomId, alice, bob } = await two();
    await grow(alice, roomId, 50);
    const at = (i: number | string) => ref(alice.db, `rooms/${roomId}/plots/${i}`);
    const good = sown(alice, { focus: 50 });
    const bad = [
      sown(bob, { focus: 50 }), sown(alice, { focus: 0 }), sown(alice, { focus: 51 }), sown(alice, { focus: 50, at: Date.now() - 60_000 }),
      { ...good, id: "short" }, { ...good, id: "x".repeat(21) }, { ...good, kind: "Carrot!" }, { ...good, kind: "x".repeat(25) },
      { ...good, boost: 20 }, { ...good, wateredOn: "2026-03-04" }, { ...good, extra: "x" }, { id, kind: "carrot" }, "carrot",
    ];
    for (const value of bad) await expect(set(at(0), value), JSON.stringify(value)).rejects.toThrow(denied);
    await expect(set(at(6), good)).rejects.toThrow(denied);
    await set(at(0), good);
    await expect(set(at(0), sown(alice, { focus: 50, id: "b".repeat(20) }))).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/plots/0`), sown(bob, { focus: 50 }))).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `rooms/${roomId}/plots/0/kind`), "tomato")).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `rooms/${roomId}/plots/0/by`), bob.uid)).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `rooms/${roomId}/plots/0/focus`), 0)).rejects.toThrow(denied);
  });

  it("water by no more than the step, once for a day string", async () => {
    const { roomId, alice, bob } = await two();
    await set(ref(alice.db, `rooms/${roomId}/plots/0`), sown(alice));
    const water = (who: Person, boost: unknown, wateredOn: unknown, i = 0) => update(ref(who.db, `rooms/${roomId}/plots/${i}`), { boost, wateredOn });
    for (const [who, boost, day] of [[alice, 21, "2026-03-04"], [bob, 31, "2026-03-04"], [bob, 0, "2026-03-04"], [bob, -10, "2026-03-04"], [bob, "30", "2026-03-04"], [bob, 30, "today"], [bob, 30, "2026-13-40"], [bob, 30, 5]] as const)
      await expect(water(who, boost, day), `${boost} ${day}`).rejects.toThrow(denied);
    await expect(water(bob, 30, "2026-03-04", 1)).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/plots/0/boost`), 30)).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/plots/0/wateredOn`), "2026-03-04")).rejects.toThrow(denied);
    await water(bob, 30, "2026-03-04");
    await expect(water(alice, 50, "2026-03-04")).rejects.toThrow(denied);
    await expect(update(ref(alice.db, `rooms/${roomId}/plots/0`), { id: "b".repeat(20), boost: 50, wateredOn: "2026-03-05" })).rejects.toThrow(denied);
    await water(alice, 50, "2026-03-05");
    // Neither wiping the day, to water again the same day, nor going back to an earlier one.
    await expect(water(bob, 80, null)).rejects.toThrow(denied);
    await expect(water(bob, 80, "2026-03-04")).rejects.toThrow(denied);
    await expect(water(bob, null, "2026-03-06")).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/plots/0/wateredOn`), null)).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/plots/0/boost`), null)).rejects.toThrow(denied);
    await water(bob, 80, "2026-03-06");
  });

  it("put a crop in the Pantry only by taking it from its Plot", async () => {
    const { roomId, alice, bob } = await two();
    const room = ref(bob.db, `rooms/${roomId}`);
    const item = (over: Record<string, unknown> = {}) => ({ kind: "carrot", by: alice.uid, at: serverTimestamp(), ...over });
    await expect(set(ref(bob.db, `rooms/${roomId}/pantry/${id}`), item())).rejects.toThrow(denied);
    await set(ref(alice.db, `rooms/${roomId}/plots/3`), sown(alice));
    // Without emptying the Plot, under another id, or as something else.
    await expect(set(ref(bob.db, `rooms/${roomId}/pantry/${id}`), item())).rejects.toThrow(denied);
    for (const changes of [
      { [`pantry/${"b".repeat(20)}`]: item() },
      { [`pantry/${id}`]: item({ kind: "sunflower" }) },
      { [`pantry/${id}`]: item({ by: bob.uid }) },
      { [`pantry/${id}`]: item({ at: 5 }) },
      { [`pantry/${id}`]: item({ size: 3 }) },
      { [`pantry/${id}`]: { kind: "carrot" } },
    ])
      await expect(update(room, { "plots/3": null, ...changes }), JSON.stringify(changes)).rejects.toThrow(denied);
    await update(room, { "plots/3": null, [`pantry/${id}`]: item() });
    await expect(set(ref(bob.db, `rooms/${roomId}/pantry/${id}/kind`), "tomato")).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/pantry/${id}`), item())).rejects.toThrow(denied);
    await remove(ref(bob.db, `rooms/${roomId}/pantry/${id}`));
    await expect(update(room, { [`pantry/${id}`]: null })).rejects.toThrow(denied);
    await expect(remove(ref(bob.db, `rooms/${roomId}/plots/3`))).rejects.toThrow(denied);
  });
});
