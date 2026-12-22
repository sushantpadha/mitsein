import { ref, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";
import { FRESH_TOWER } from "../src/room-client";
import { pull } from "../src/tower";

const denied = /permission/i;

describe("Tower in the Room", () => {
  const pullOnce = (layers = FRESH_TOWER, slot = 0) => pull(layers, 2, slot, 0.99, "green").layers;

  it("a Member on a Break pulls and the others see it", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    expect((await bob.see(roomId, () => true)).tower).toMatchObject({ layers: FRESH_TOWER, seq: 0, fell: false });
    await alice.client.startBreak(roomId);
    await alice.client.writeTower(roomId, { layers: pullOnce(), seq: 1, pulled: { layer: 2, slot: 0 }, best: 19 });
    const v = await bob.see(roomId, (v) => v.tower.seq === 1);
    expect(v.tower).toMatchObject({ layers: pullOnce(), by: alice.uid, pulled: { layer: 2, slot: 0 }, best: 19, fell: false });
  });

  it("can't pull off a Break, with a stale seq, or as someone else", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await expect(alice.client.writeTower(roomId, { layers: pullOnce(), seq: 1, best: 0 })).rejects.toThrow(/not on a Break/);
    await alice.client.startBreak(roomId);
    await alice.client.writeTower(roomId, { layers: pullOnce(), seq: 1, best: 0 });
    await expect(alice.client.writeTower(roomId, { layers: pullOnce(pullOnce(), 2), seq: 1, best: 0 })).rejects.toThrow(denied);
    await bob.client.startBreak(roomId);
    await expect(set(ref(bob.db, `rooms/${roomId}/tower`), { layers: FRESH_TOWER, seq: 2, by: alice.uid, at: serverTimestamp() })).rejects.toThrow(denied);
    await expect(update(ref(bob.db, `rooms/${roomId}`), { tower: null })).rejects.toThrow(denied);
  });

  it("a fallen Tower only rebuilds fresh", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startBreak(roomId);
    await alice.client.writeTower(roomId, { layers: pullOnce(), seq: 1, pulled: { layer: 2, slot: 0 }, fell: true, best: 18 });
    await bob.see(roomId, (v) => v.tower.fell);
    await expect(alice.client.writeTower(roomId, { layers: pullOnce(pullOnce(), 2), seq: 2, best: 18 })).rejects.toThrow(denied);
    await expect(alice.client.writeTower(roomId, { layers: pullOnce(), seq: 2, fell: true, best: 18 })).rejects.toThrow(denied);
    await alice.client.writeTower(roomId, { layers: FRESH_TOWER, seq: 2, best: 18 });
    const v = await bob.see(roomId, (v) => v.tower.seq === 2);
    expect(v.tower).toMatchObject({ layers: FRESH_TOWER, fell: false, best: 18 });
  });

  it("someone outside the Room can't touch it", async () => {
    const { roomId } = await roomWith("alice");
    const { people } = await roomWith("eve");
    await expect(set(ref(people[0].db, `rooms/${roomId}/tower`), { layers: FRESH_TOWER, seq: 1, by: people[0].uid, at: serverTimestamp() })).rejects.toThrow(denied);
  });
});
