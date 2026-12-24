import { ref, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs } from "./people";

const denied = /permission/i;
const place = (over: Record<string, unknown> = {}) => ({ scene: "room", x: 40, y: 80, at: serverTimestamp(), ...over });

describe("Place rules", () => {
  it("accept my own walk, on no timer and on a Break, and others see it", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.connect(roomId, "desktop").markActive();
    await alice.client.walkTo(roomId, { scene: "room", x: 40, y: 80 });
    await bob.see(roomId, (v) => v.members[0].where.placed);
    await alice.client.startBreak(roomId);
    await alice.client.walkTo(roomId, { scene: "room", x: 120, y: 90 });
    await bob.see(roomId, (v) => v.members[0].where.at.x === 120 && v.members[0].activity === "stand");
    await alice.client.stopTimer(roomId);
    await bob.see(roomId, (v) => v.members[0].where.pose === "desk");
    await alice.client.leaveRoom(roomId);
  });

  it("let only a Member write their own Place", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await expect(set(ref(bob.db, `rooms/${roomId}/places/${alice.uid}`), place())).rejects.toThrow(denied);
    await alice.client.walkTo(roomId, { scene: "room", x: 40, y: 80 });
    await expect(set(ref(bob.db, `rooms/${roomId}/places/${alice.uid}`), null)).rejects.toThrow(denied);
    await expect(update(ref(bob.db, `rooms/${roomId}/places/${alice.uid}`), { x: 0 })).rejects.toThrow(denied);
    const mallory = await signInAs("mallory");
    await expect(set(ref(mallory.db, `rooms/${roomId}/places/${mallory.uid}`), place())).rejects.toThrow(denied);
    await expect(set(ref(mallory.db, `rooms/${roomId}/places/${alice.uid}`), place())).rejects.toThrow(denied);
  });

  it("refuse anything out of shape or bounds", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    const mine = ref(alice.db, `rooms/${roomId}/places/${alice.uid}`);
    await set(mine, place({ x: 0, y: 0 }));
    await set(mine, place({ scene: "garden", x: 160, y: 128 }));
    await set(mine, place({ scene: "farm", x: 160, y: 128 }));
    const bad = [
      place({ x: -1 }), place({ x: 161 }), place({ y: -1 }), place({ y: 129 }), place({ x: 1.5 }), place({ y: "80" }),
      place({ scene: "attic" }), place({ at: Date.now() - 60_000 }), place({ at: Date.now() + 60_000 }), place({ extra: "x".repeat(1000) }),
      { x: 1, y: 1, at: serverTimestamp() }, { scene: "room", x: 1, y: 1 }, "here",
    ];
    for (const value of bad) await expect(set(mine, value), JSON.stringify(value)).rejects.toThrow(denied);
  });

  it("refuse a forged timer change time far ahead, or one that isn't a number", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    const timer = ref(alice.db, `rooms/${roomId}/timers/${alice.uid}`);
    const none = { phase: "none", focusMin: 25, breakMin: 5 };
    await set(timer, { ...none, changedAt: serverTimestamp() });
    await expect(set(timer, { ...none, changedAt: Date.now() + 3_600_000 })).rejects.toThrow(denied);
    await expect(set(timer, { ...none, changedAt: "now" })).rejects.toThrow(denied);
  });
});

describe("Break Activity rules", () => {
  it("accept sitting at my Desk on a Break, not without one", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startBreak(roomId);
    await alice.client.setBreakActivity(roomId, "desk");
    await bob.see(roomId, (v) => v.members[0].activity === "desk");
    await alice.client.startBreak(roomId, "football");
    await bob.see(roomId, (v) => v.members[0].activity === "football");
    await alice.client.stopTimer(roomId);
    await expect(set(ref(alice.db, `rooms/${roomId}/timers/${alice.uid}/activity`), "desk")).rejects.toThrow(denied);
    await alice.client.walkTo(roomId, { scene: "room", x: 40, y: 80 });
    await alice.client.sitDown(roomId);
  });
});
