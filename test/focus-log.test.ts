import { describe, expect, it } from "vitest";
import { roomWith } from "./memory-people";

describe("Focus log", () => {
  it("logging the same Focus twice keeps one entry", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    await alice.client.startFocus(roomId);
    await alice.client.setTimerLengths(roomId, 30, 5);
    await alice.client.stopTimer(roomId);
    const v = await alice.see(roomId, (v) => v.members[0].timer.phase === "none" && v.focusSpans[alice.uid].length >= 1);
    expect(new Set(v.focusSpans[alice.uid].map((x) => x.s)).size).toBe(v.focusSpans[alice.uid].length);
  });

  it("leaving the Room clears the leaver's log", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await bob.client.startFocus(roomId);
    await bob.client.stopTimer(roomId);
    await alice.see(roomId, (v) => (v.focusSpans[bob.uid]?.length ?? 0) === 1);
    await bob.client.leaveRoom(roomId);
    const v = await alice.see(roomId, (v) => v.members.length === 1);
    expect(v.focusSpans[bob.uid]).toBeUndefined();
  });
});
