import { ref, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";
import { MUG_FULL } from "../src/room-client";
import type { RoomView } from "../src/view-model";

const member = (v: RoomView, uid: string) => v.members.find((m) => m.uid === uid)!;
const denied = /permission/i;

describe("Drinks", () => {
  it("a Refill sets the Mug full with the new Drink, replacing what was left; a bare Refill keeps the last", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.sip(roomId, "mug");
    await alice.client.sip(roomId, "mug");
    await alice.client.refill(roomId, "cocoa");
    const v = await bob.see(roomId, (v) => member(v, alice.uid).mug.drink === "cocoa");
    expect(member(v, alice.uid).mug.sips).toBe(MUG_FULL);
    await alice.client.sip(roomId, "mug");
    await alice.client.refill(roomId);
    await bob.see(roomId, (v) => member(v, alice.uid).mug.drink === "cocoa" && member(v, alice.uid).mug.sips === MUG_FULL);
  });

  it("a bad Drink is permission_denied", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const mug = ref(alice.db, `rooms/${roomId}/mugs/${alice.uid}`);
    await expect(set(mug, { level: MUG_FULL, refilledAt: serverTimestamp(), drink: "beer" })).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `rooms/${roomId}/mugs/${alice.uid}/drink`), 7)).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `rooms/${roomId}/mugs/${bob.uid}/drink`), "beer")).rejects.toThrow(denied);
    await expect(
      update(ref(alice.db, `rooms/${roomId}`), {
        "events/x1": { type: "physical", from: alice.uid, to: bob.uid, kind: "fill-mug", at: serverTimestamp(), drink: "beer" },
      }),
    ).rejects.toThrow(denied);
    await set(mug, { level: MUG_FULL, refilledAt: serverTimestamp(), drink: "tea" });
  });
});
