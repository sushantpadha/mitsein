import { ref, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";
import { BOTTLE_FULL, MUG_FULL } from "../src/room-client";
import type { RoomView } from "../src/view-model";

const member = (v: RoomView, uid: string) => v.members.find((m) => m.uid === uid)!;
const denied = /permission/i;

describe("Drinking by sips", () => {
  it("every new Member gets a full Mug and Water Bottle", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const v = await people[0].see(roomId, (v) => v.members.length === 2);
    for (const m of v.members) {
      expect(m.mug).toMatchObject({ sips: MUG_FULL, level: 1 });
      expect(m.bottle).toMatchObject({ sips: BOTTLE_FULL, level: 1 });
    }
  });

  it("a sip lowers the owner's level by one and everyone sees it; a Refill fills it", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.sip(roomId, "mug");
    await alice.client.sip(roomId, "bottle");
    await alice.client.sip(roomId, "bottle");
    await bob.see(roomId, (v) => member(v, alice.uid).mug.sips === MUG_FULL - 1 && member(v, alice.uid).bottle.sips === BOTTLE_FULL - 2);
    await alice.client.refill(roomId);
    await alice.client.refillBottle(roomId);
    await bob.see(roomId, (v) => member(v, alice.uid).mug.sips === MUG_FULL && member(v, alice.uid).bottle.sips === BOTTLE_FULL);
  });

  it("an empty drink stays empty", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    for (let i = 0; i < BOTTLE_FULL + 2; i++) await alice.client.sip(roomId, "bottle");
    const v = await alice.see(roomId, (v) => member(v, alice.uid).bottle.sips === 0);
    expect(member(v, alice.uid).bottle.level).toBe(0);
  });

  it("a Room from before v3, with no level, sips from full", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    // The pre-v3 shape: a Mug with only refilledAt.
    await set(ref(alice.db, `rooms/${roomId}/mugs/${alice.uid}`), { refilledAt: serverTimestamp() });
    await alice.see(roomId, (v) => member(v, alice.uid).mug.sips === MUG_FULL);
    await alice.client.sip(roomId, "mug");
    await alice.see(roomId, (v) => member(v, alice.uid).mug.sips === MUG_FULL - 1);
  });

  it("the owner can write only one sip down or FULL", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    const level = ref(alice.db, `rooms/${roomId}/mugs/${alice.uid}/level`);
    await set(level, MUG_FULL - 1);
    for (const bad of [MUG_FULL - 3, MUG_FULL + 1, -1, "7", 6.5]) await expect(set(level, bad)).rejects.toThrow(denied);
    await set(level, MUG_FULL);
    const bottle = ref(alice.db, `rooms/${roomId}/bottles/${alice.uid}/level`);
    await expect(set(bottle, MUG_FULL)).rejects.toThrow(denied);
    await set(bottle, BOTTLE_FULL - 1);
  });

  it("anyone else may fill a Member's drink to FULL, but never lower it or touch refilledAt", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    for (const drink of ["mugs", "bottles"]) {
      const full = drink === "mugs" ? MUG_FULL : BOTTLE_FULL;
      const level = ref(bob.db, `rooms/${roomId}/${drink}/${alice.uid}/level`);
      await expect(set(level, full - 1)).rejects.toThrow(denied);
      await expect(set(level, null)).rejects.toThrow(denied);
      await expect(set(level, full + 1)).rejects.toThrow(denied);
      await expect(update(ref(bob.db, `rooms/${roomId}/${drink}/${alice.uid}`), { level: full, refilledAt: serverTimestamp() })).rejects.toThrow(denied);
      await expect(set(ref(bob.db, `rooms/${roomId}/${drink}/${alice.uid}/refilledAt`), serverTimestamp())).rejects.toThrow(denied);
      await set(level, full);
    }
  });
});
