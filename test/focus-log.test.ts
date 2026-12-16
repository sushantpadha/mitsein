import { ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";
import { togetherTime } from "../src/together";

describe("Focus log", () => {
  it("a stopped Focus is logged, and two Members' overlapping Focuses count as together time", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startFocus(roomId);
    await bob.client.startFocus(roomId);
    await new Promise((r) => setTimeout(r, 300));
    await alice.client.stopTimer(roomId);
    const v = await bob.see(roomId, (v) => v.members.find((m) => m.uid === alice.uid)!.timer.phase === "none" && v.focusSpans[alice.uid]?.length === 1);
    const t = togetherTime(v.focusSpans[bob.uid], { [alice.uid]: v.focusSpans[alice.uid] }, 0, Date.now() + 1000);
    expect(t.total).toBeGreaterThan(0);
    expect(t.withEach[alice.uid]).toBe(t.total);
  });

  it("logging the same Focus twice keeps one entry", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    await alice.client.startFocus(roomId);
    await alice.client.setTimerLengths(roomId, 30, 5);
    await alice.client.stopTimer(roomId);
    const v = await alice.see(roomId, (v) => v.members[0].timer.phase === "none" && v.focusSpans[alice.uid].length >= 1);
    expect(new Set(v.focusSpans[alice.uid].map((x) => x.s)).size).toBe(v.focusSpans[alice.uid].length);
  });

  it("only the owner writes their log, and only sane spans", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const t = Date.now() - 60_000;
    const entry = (db: typeof alice.db, uid: string, s: number, e: number, key = `f${s}`) => set(ref(db, `rooms/${roomId}/focusLog/${uid}/${key}`), { s, e });
    await expect(entry(bob.db, alice.uid, t, t + 1000)).rejects.toThrow(/permission/i);
    await expect(entry(alice.db, alice.uid, t, t - 1)).rejects.toThrow(/permission/i);
    await expect(entry(alice.db, alice.uid, t, t + 1000, "f1")).rejects.toThrow(/permission/i);
    await expect(entry(alice.db, alice.uid, t - 4 * 3_600_000, t)).rejects.toThrow(/permission/i);
    await expect(entry(alice.db, alice.uid, t, t + 3_600_000)).rejects.toThrow(/permission/i);
    await entry(alice.db, alice.uid, t, t + 1000);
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
