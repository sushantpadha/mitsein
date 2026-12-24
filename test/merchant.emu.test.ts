import { ref, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { merchantOn } from "../src/merchant";
import { fish, paying } from "./pay";
import { roomWith, signInAs } from "./people";

const denied = /permission/i;
/** A Wednesday, passed as `?edit` does, so the round trip runs any day of the week. */
const wed = "2026-03-04";

async function two() {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  return { roomId, alice, bob, room: ref(alice.db, `rooms/${roomId}`), mallory: await signInAs("mallory") };
}

describe("Merchant rules", () => {
  it("a round trip: grown, traded for the first offer, and seen by the other Member", async () => {
    const { roomId, alice, bob } = await two();
    const { tz } = await alice.see(roomId, () => true);
    const [offer] = merchantOn(roomId, wed, tz, {}, true).offers;
    const ids: string[] = [];
    for (const [i, want] of offer.wants.entries()) {
      const id = alice.store.newKey(`rooms/${roomId}/pantry`);
      const kind = want === "crop" ? "carrot" : want === "flower" ? "sunflower" : want;
      await set(ref(alice.db, `rooms/${roomId}/plots/${i}`), { id, kind, by: alice.uid, at: serverTimestamp(), focus: 0 });
      ids.push(id);
    }
    // The rules take at most 180 minutes a write.
    for (let min = 180; min <= 900; min += 180) await set(ref(alice.db, `rooms/${roomId}/focusTotal`), min);
    for (const [i, id] of ids.entries()) expect(await alice.client.harvest(roomId, i, id)).toBe("harvested");
    expect(await alice.client.trade(roomId, offer.kind, ids, wed)).toBe("traded");
    await bob.see(roomId, (v) => !!v.decorations[offer.kind] && !v.pantry.length);
    expect(await bob.client.trade(roomId, offer.kind, ids, wed)).toBe("sold");
  });

  it("give a piece for one to three things that leave the Pantry in the same write", async () => {
    const { roomId, alice, room, mallory } = await two();
    const [a, b, c, d] = [await fish(alice, roomId), await fish(alice, roomId), await fish(alice, roomId), await fish(alice, roomId)];
    const piece = (over: Record<string, unknown>) => ({ at: serverTimestamp(), by: alice.uid, ...over });
    const gone = (...ids: string[]) => Object.fromEntries(ids.map((id) => [`pantry/${id}`, null]));
    const none = "z".repeat(20);
    const bad: [string, Record<string, unknown>][] = [
      ["for nothing", { "decorations/rug-daisy": piece({}) }],
      ["paid from the second", { "decorations/rug-daisy": piece({ paid2: a }), ...gone(a) }],
      ["item kept", { "decorations/rug-daisy": piece({ paid1: a }) }],
      ["second kept", { "decorations/rug-daisy": piece({ paid1: a, paid2: b }), ...gone(a) }],
      ["third kept", { "decorations/rug-daisy": piece({ paid1: a, paid2: b, paid3: c }), ...gone(a, b) }],
      ["no such item", { "decorations/rug-daisy": piece({ paid1: none }) }],
      ["no such second", { "decorations/rug-daisy": piece({ paid1: a, paid2: none }), ...gone(a) }],
      ["one item twice", { "decorations/rug-daisy": piece({ paid1: a, paid2: a }), ...gone(a) }],
      ["one item twice, third", { "decorations/rug-daisy": piece({ paid1: a, paid2: b, paid3: a }), ...gone(a, b) }],
      ["four", { "decorations/rug-daisy": piece({ paid1: a, paid2: b, paid3: c, paid4: d }), ...gone(a, b, c, d) }],
      ["a path", { "decorations/rug-daisy": piece({ paid1: `${a}/kind` }), [`pantry/${a}/kind`]: null }],
      ["not an id", { "decorations/rug-daisy": piece({ paid1: 5 }) }],
    ];
    for (const [why, changes] of bad) await expect(update(room, changes), why).rejects.toThrow(denied);
    // An item made by the same write was not the Room's to give.
    const fresh = "y".repeat(20);
    await expect(set(ref(alice.db, `rooms/${roomId}/decorations/rug-daisy`), piece({ paid1: fresh }))).rejects.toThrow(denied);
    await expect(update(ref(mallory.db, `rooms/${roomId}`), paying(mallory, "rug-daisy", [a]))).rejects.toThrow(denied);
    await update(room, paying(alice, "rug-daisy", [a, b, c]));
    await expect(set(ref(alice.db, `rooms/${roomId}/decorations/rug-daisy/paid1`), d)).rejects.toThrow(denied);
    expect(Object.keys(await alice.store.get(`rooms/${roomId}/pantry`))).toEqual([d]);
  });

  it("of two trades for one piece, or with one item, only one lands, and the other loses nothing", async () => {
    const { roomId, alice, bob, room } = await two();
    const theirs = ref(bob.db, `rooms/${roomId}`);
    const a = await fish(alice, roomId), b = await fish(bob, roomId), c = await fish(alice, roomId);
    const pantry = async () => Object.keys((await alice.store.get(`rooms/${roomId}/pantry`)) ?? {}).sort();
    const one = await Promise.allSettled([update(room, paying(alice, "rug-daisy", [a])), update(theirs, paying(bob, "rug-daisy", [b]))]);
    expect(one.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await pantry()).toEqual([one[0].status === "fulfilled" ? b : a, c].sort());
    const both = await Promise.allSettled([update(room, paying(alice, "rug-patch", [c])), update(theirs, paying(bob, "rug-stripes", [c]))]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await pantry()).toEqual([one[0].status === "fulfilled" ? b : a]);
    expect(Object.keys(await alice.store.get(`rooms/${roomId}/decorations`))).toHaveLength(2);
  });
});
