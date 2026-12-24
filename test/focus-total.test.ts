import { describe, expect, it } from "vitest";
import { now, roomWith, signInAs } from "./memory-people";

const MIN = 60_000;

describe("Room Focus total", () => {
  it("counts a Focus once when two of a Member's devices end it at the same time", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    const laptop = await signInAs("alice");
    const t = now();
    await alice.store.set(`rooms/${roomId}/timers/${alice.uid}`, { phase: "focus", startedAt: t - 10 * MIN, endsAt: t + 15 * MIN, focusMin: 25, breakMin: 5 });
    await Promise.all([alice.client.stopTimer(roomId), laptop.client.stopTimer(roomId)]);
    const v = await alice.see(roomId, (v) => v.focusTotal > 0);
    expect(v.focusTotal).toBe(10);
  });
});
