import { ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs } from "./people";

const MIN = 60_000;

describe("Room Focus total", () => {
  it("grows by a logged Focus once, however many times it is logged", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const t = Date.now();
    await set(ref(alice.db, `rooms/${roomId}/timers/${alice.uid}`), { phase: "focus", startedAt: t - 10 * MIN, endsAt: t + 15 * MIN, focusMin: 25, breakMin: 5 });
    await alice.client.stopTimer(roomId);
    await bob.see(roomId, (v) => v.focusTotal === 10);
    // Bob's Focus adds to the same total.
    await set(ref(bob.db, `rooms/${roomId}/timers/${bob.uid}`), { phase: "focus", startedAt: t - 5 * MIN, endsAt: t - MIN, focusMin: 25, breakMin: 5 });
    await bob.client.startFocus(roomId);
    await alice.see(roomId, (v) => v.focusTotal === 14);
    await bob.client.stopTimer(roomId);
    await new Promise((r) => setTimeout(r, 300));
    const v = await alice.see(roomId, () => true);
    expect(v.focusTotal).toBe(14);
  });

  it("counts a Focus once when two devices end it, and its entry can't be written again", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    const laptop = await signInAs("alice");
    const s = Date.now() - 10 * MIN;
    await set(ref(alice.db, `rooms/${roomId}/timers/${alice.uid}`), { phase: "focus", startedAt: s, endsAt: s + 25 * MIN, focusMin: 25, breakMin: 5 });
    await Promise.all([alice.client.stopTimer(roomId), laptop.client.stopTimer(roomId)]);
    await alice.see(roomId, (v) => v.focusTotal === 10);
    const entry = ref(alice.db, `rooms/${roomId}/focusLog/${alice.uid}/f${s}`);
    await expect(set(entry, { s, e: s + 5 * MIN })).rejects.toThrow(/permission/i);
  });

  it("can't be lowered, or raised by more than 180 at once", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const total = ref(bob.db, `rooms/${roomId}/focusTotal`);
    await expect(set(total, 181)).rejects.toThrow(/permission/i);
    await set(total, 100);
    await expect(set(ref(alice.db, `rooms/${roomId}/focusTotal`), 50)).rejects.toThrow(/permission/i);
    await expect(set(total, null)).rejects.toThrow(/permission/i);
  });
});
