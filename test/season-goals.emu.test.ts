import { ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";

const denied = /permission/i;
const WEEK = "2026-03-02";

describe("Season goal rules", () => {
  it("take only a Pantry item's own kind, once, from a Member", async () => {
    const { roomId, people: [alice, bob] } = await roomWith("alice", "bob");
    const eve = (await roomWith("eve")).people[0];
    const id = alice.client.newItemId(roomId);
    await alice.client.keepFish(roomId, id, "perch", 20);
    const path = `rooms/${roomId}/goals/${WEEK}/${id}`;
    await expect(set(ref(eve.db, path), "perch")).rejects.toThrow(denied);
    await expect(set(ref(bob.db, path), "pike")).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/goals/soon/${id}`), "perch")).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/goals/${WEEK}/nothing`), "perch")).rejects.toThrow(denied);
    await set(ref(bob.db, path), "perch");
    await expect(set(ref(alice.db, path), "perch")).rejects.toThrow(denied);
    await expect(set(ref(alice.db, path), null)).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `rooms/${roomId}/goals`), null)).rejects.toThrow(denied);
  });

  it("take a catch's credit in the write that puts it in the Pantry", async () => {
    const { roomId, people: [alice] } = await roomWith("alice");
    const id = alice.client.newItemId(roomId);
    await alice.client.keepFish(roomId, id, "perch", 20);
    await alice.client.consume(roomId, [id]);
    const goals: Record<string, Record<string, string>> = await alice.store.get(`rooms/${roomId}/goals`);
    expect(Object.values(goals)).toEqual([{ [id]: "perch" }]);
  });

  it("refuse the welcome basket", async () => {
    const alice = (await roomWith("alice")).people[0];
    const { roomId } = await alice.client.createRoom("Basket", true);
    const [id, item] = Object.entries((await alice.store.get(`rooms/${roomId}/pantry`)) as Record<string, { kind: string }>)[0];
    await expect(set(ref(alice.db, `rooms/${roomId}/goals/${WEEK}/${id}`), item.kind)).rejects.toThrow(denied);
  });
});
