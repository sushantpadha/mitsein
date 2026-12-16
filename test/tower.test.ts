import { ref, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";
import { FRESH_TOWER } from "../src/room-client";
import { canPull, finalRisk, myTurn, pull, pullRisk, stack, zoneAt } from "../src/tower";

const denied = /permission/i;

describe("Tower rules (pure)", () => {
  it("a block comes out only below the top two layers, and never a layer's last block", () => {
    expect(canPull(FRESH_TOWER, 0, 1)).toBe(true);
    expect(canPull(FRESH_TOWER, 15, 0)).toBe(true);
    expect(canPull(FRESH_TOWER, 16, 0)).toBe(false);
    expect(canPull(FRESH_TOWER, 17, 0)).toBe(false);
    expect(canPull("277", 0, 1)).toBe(false);
    expect(canPull("677", 0, 2)).toBe(false);
  });

  it("stacks on top left to right, then starts a new layer", () => {
    expect(stack("77")).toBe("774");
    expect(stack("774")).toBe("776");
    expect(stack("776")).toBe("777");
  });

  it("a lone side block is far riskier than a lone middle", () => {
    const side = pullRisk("67777", 0, 1); // leaves only the left block
    const middle = pullRisk("77777", 0, 0); // leaves middle and right
    const lone = pullRisk("57777", 0, 0); // L+R → only right
    expect(lone).toBeGreaterThan(0.4);
    expect(middle).toBeLessThan(0.1);
    expect(side).toBeGreaterThan(0.4);
  });

  it("the meter's green zone cuts the risk and red raises it", () => {
    expect(finalRisk(0.2, "green")).toBeLessThan(0.2);
    expect(finalRisk(0.2, "red")).toBeGreaterThan(0.2);
    expect(zoneAt(0.5, 0.1)).toBe("green");
    expect(zoneAt(0, 0.1)).toBe("red");
  });

  it("falls when the roll is under the risk, and moves the block to the top either way", () => {
    const held = pull(FRESH_TOWER, 3, 1, 0.99, "amber");
    expect(held.fell).toBe(false);
    expect(held.layers).toBe("7775" + "7".repeat(14) + "4");
    expect(pull(FRESH_TOWER, 3, 1, 0, "amber").fell).toBe(true);
    expect(() => pull(FRESH_TOWER, 17, 1, 0.5, "green")).toThrow();
  });

  it("with another Tower player, no one pulls twice in a row", () => {
    expect(myTurn("me", "me", true)).toBe(false);
    expect(myTurn("you", "me", true)).toBe(true);
    expect(myTurn("me", "me", false)).toBe(true);
  });
});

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
