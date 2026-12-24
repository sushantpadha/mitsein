import { ref, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { dayOf, type Season } from "../src/calendar";
import { weekFor } from "../src/festivals";
import { fish } from "./pay";
import { roomWith, signInAs } from "./people";

const denied = /permission/i;
/** A week of `season`, passed as `?edit` does, so the round trips run any day of the week. */
const week = (season: Season) => weekFor(dayOf(Date.now(), "UTC"), season);

async function two() {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  return { roomId, alice, bob, room: ref(alice.db, `rooms/${roomId}`), mallory: await signInAs("mallory") };
}

describe("Festival rules", () => {
  it("a round trip for each: given once, seen by the other Member, with its keepsake", async () => {
    const { roomId, alice, bob } = await two();
    const id = await fish(alice, roomId), theirs = await fish(bob, roomId), third = await fish(alice, roomId);
    expect(await alice.client.takePart(roomId, { item: id }, week("spring"))).toBe("keepsake");
    expect(await bob.client.takePart(roomId, { item: theirs }, week("spring"))).toBe("given");
    expect(await alice.client.takePart(roomId, { item: third }, week("spring"))).toBe("already");
    expect(await alice.client.takePart(roomId, { item: third }, week("autumn"))).toBe("keepsake");
    expect(await alice.client.takePart(roomId, { wish: "  hello there " }, week("summer"))).toBe("keepsake");
    expect(await alice.client.takePart(roomId, { part: "hat" }, week("winter"))).toBe("keepsake");
    // A crop has no size, which the rules compare too.
    const crop = alice.store.newKey(`rooms/${roomId}/pantry`);
    await set(ref(alice.db, `rooms/${roomId}/plots/0`), { id: crop, kind: "carrot", by: alice.uid, at: serverTimestamp(), focus: 0 });
    await set(ref(alice.db, `rooms/${roomId}/focusTotal`), 180);
    expect(await alice.client.harvest(roomId, 0, crop)).toBe("harvested");
    const later = dayOf(Date.now() + 28 * 24 * 60 * 60_000, "UTC");
    expect(await alice.client.takePart(roomId, { item: crop }, weekFor(later, "spring"))).toBe("given");
    const v = await bob.see(roomId, (v) => Object.keys(v.decorations).length === 4 && !v.pantry.length);
    expect(Object.keys(v.festivals)).toHaveLength(5);
    expect(v.festivals[week("summer")][alice.uid].wish).toBe("hello there");
  });

  it("two first Members at once are both kept, with one keepsake", async () => {
    const { roomId, alice, bob } = await two();
    const results = await Promise.all([alice.client.takePart(roomId, { wish: "one" }, week("summer")), bob.client.takePart(roomId, { wish: "two" }, week("summer"))]);
    expect([...results].sort()).toEqual(["given", "keepsake"]);
    expect(Object.keys(await alice.store.get(`rooms/${roomId}/festivals/${week("summer")}`))).toHaveLength(2);
  });

  it("refuse the wrong shape, another's name, a second go, a change and an early delete", async () => {
    const { roomId, alice, bob, room, mallory } = await two();
    const a = await fish(alice, roomId), w = week("summer");
    const mine = `festivals/${w}/${alice.uid}`;
    const at = serverTimestamp();
    const gone = { [`pantry/${a}`]: null };
    const bad: [string, Record<string, unknown>][] = [
      ["nothing", { [mine]: { at } }],
      ["two things", { [mine]: { at, wish: "x", part: "hat" } }],
      ["long wish", { [mine]: { at, wish: "x".repeat(41) } }],
      ["empty wish", { [mine]: { at, wish: "" } }],
      ["untrimmed", { [mine]: { at, wish: " x" } }],
      ["not a wish", { [mine]: { at, wish: 4 } }],
      ["no such part", { [mine]: { at, part: "tail" } }],
      ["a field more", { [mine]: { at, wish: "x", extra: 1 } }],
      ["another time", { [mine]: { at: 5, wish: "x" } }],
      ["not a week", { [`festivals/soon/${alice.uid}`]: { at, wish: "x" } }],
      ["bob's", { [`festivals/${w}/${bob.uid}`]: { at, wish: "x" } }],
      ["item kept", { [mine]: { at, kind: "minnow", size: 8, item: a } }],
      ["another kind", { [mine]: { at, kind: "carrot", size: 8, item: a }, ...gone }],
      ["another size", { [mine]: { at, kind: "minnow", size: 9, item: a }, ...gone }],
      ["no size", { [mine]: { at, kind: "minnow", item: a }, ...gone }],
      ["no such item", { [mine]: { at, kind: "minnow", size: 8, item: "z".repeat(20) } }],
      ["keepsake for nothing", { "decorations/lamp-floating": { at, by: alice.uid, week: w } }],
      ["wrong keepsake", { [mine]: { at, wish: "x" }, "decorations/desk-snowman": { at, by: alice.uid, week: w } }],
      ["not a keepsake", { [mine]: { at, wish: "x" }, "decorations/rug-daisy": { at, by: alice.uid, week: w } }],
      ["two weeks", { [mine]: { at, wish: "x" }, "decorations/lamp-floating": { at, by: alice.uid, week: week("winter") } }],
    ];
    for (const [why, changes] of bad) await expect(update(room, changes), why).rejects.toThrow(denied);
    await expect(set(ref(mallory.db, `rooms/${roomId}/festivals/${w}/${mallory.uid}`), { at, wish: "x" })).rejects.toThrow(denied);
    await set(ref(alice.db, `rooms/${roomId}/${mine}`), { at, wish: "x" });
    // An old contribution buys no keepsake, and can't be changed or taken back yet.
    await expect(set(ref(alice.db, `rooms/${roomId}/decorations/lamp-floating`), { at, by: alice.uid, week: w })).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `rooms/${roomId}/${mine}/wish`), "y")).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `rooms/${roomId}/${mine}`), { at, wish: "y" })).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `rooms/${roomId}/${mine}`), null)).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/${mine}`), null)).rejects.toThrow(denied);
  });
});
