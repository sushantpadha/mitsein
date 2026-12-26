// My timer through the Room client: the order of its changes, Focus credit and joined timers.
import { describe, expect, it } from "vitest";
import type { MemoryStore } from "../src/memory-store";
import { advance, now, roomWith, signInAs, signInVia, type Person } from "./memory-people";

const MIN = 60_000;

const timerOf = async (p: Person, roomId: string, who = p) => (await p.see(roomId, () => true)).members.find((m) => m.uid === who.uid)!.timer;
const stored = (p: Person, roomId: string) => p.store.get(`rooms/${roomId}/timers/${p.uid}`);
const total = async (p: Person, roomId: string) => (await p.store.get(`rooms/${roomId}/focusTotal`)) ?? 0;

describe("Changes to my timer", () => {
  it("land in the order asked: new Lengths never undo a Start pressed right after", async () => {
    const { roomId, people: [ann] } = await roomWith("ann");
    await Promise.all([ann!.client.setTimerLengths(roomId, 50, 10), ann!.client.startFocus(roomId)]);
    expect(await timerOf(ann!, roomId)).toMatchObject({ phase: "focus", focusMin: 50, leftMs: expect.any(Number) });
  });
});

describe("Focus credit", () => {
  it("is kept when the write that counts it fails, and counted by the next try", async () => {
    let failing = true;
    const refuse = (paths: string[]) => {
      if (failing && paths.some((p) => p.endsWith("/focusTotal"))) throw new Error("network error");
    };
    const flaky = (s: MemoryStore) => ({
      ...s,
      set: async (path: string, value: unknown) => (refuse([path]), s.set(path, value)),
      update: async (...a: Parameters<MemoryStore["update"]>) => (refuse(Object.keys(a[0])), s.update(...a)),
    });
    const ann = await signInVia("ann", flaky);
    const { roomId } = await ann.client.createRoom("Our Room", false);
    await ann.client.startFocus(roomId);
    advance(10 * MIN);
    await expect(ann.client.stopTimer(roomId)).rejects.toThrow("network error");
    failing = false;
    await ann.client.stopTimer(roomId);
    expect(await total(ann, roomId)).toBe(10);
  });

  it("is counted once when two of my devices end a Focus at the same time", async () => {
    const { roomId, people: [ann] } = await roomWith("ann");
    const laptop = await signInAs("ann");
    await ann!.client.startFocus(roomId);
    advance(10 * MIN);
    await Promise.all([ann!.client.stopTimer(roomId), laptop.client.stopTimer(roomId)]);
    expect(await total(ann!, roomId)).toBe(10);
  });
});

describe("A joined Focus", () => {
  async function joined(noEnd: boolean) {
    const { roomId, people } = await roomWith("ann", "bob");
    const [ann, bob] = people as [Person, Person];
    await ann.client.startFocus(roomId, noEnd);
    await bob.client.joinFocus(roomId, ann.uid);
    return { roomId, ann, bob };
  }

  it("with equal Lengths keeps the shared Break through a change of my own Lengths", async () => {
    const { roomId, ann, bob } = await joined(false);
    await bob.client.setTimerLengths(roomId, 25, 15);
    advance(26 * MIN);
    expect((await timerOf(bob, roomId)).endsAt).toBe((await timerOf(ann, roomId)).endsAt);
  });

  for (const how of ["stopTimer", "startBreak"] as const) {
    it(`with no end is over when the host's is (${how}), and counts up to then`, async () => {
      const { roomId, ann, bob } = await joined(true);
      advance(10 * MIN);
      await ann.client[how](roomId);
      const at = now();
      advance(5 * MIN);
      // Everyone sees it, even before Bob's own app has said so.
      expect((await timerOf(ann, roomId, bob)).phase).toBe("none");
      await bob.client.logFocus(roomId);
      expect(await total(bob, roomId)).toBe(20);
      expect(await stored(bob, roomId)).toMatchObject({ phase: "none" });
      const spans = (await ann.see(roomId, () => true)).focusSpans;
      expect(spans[bob.uid]).toHaveLength(1);
      expect(at - spans[bob.uid]![0]!.e).toBeLessThan(10);
    });
  }

  it("with no end goes on through the host's new Lengths, and ends with them after", async () => {
    const { roomId, ann, bob } = await joined(true);
    advance(5 * MIN);
    await ann.client.setTimerLengths(roomId, 40, 10);
    await bob.client.setTimerLengths(roomId, 30, 10);
    expect((await timerOf(bob, roomId)).phase).toBe("focus");
    advance(5 * MIN);
    await ann.client.stopTimer(roomId);
    advance(MIN);
    // The host's next Focus is another one.
    await ann.client.startFocus(roomId, true);
    expect((await timerOf(bob, roomId)).phase).toBe("none");
    await bob.client.stopTimer(roomId);
    // Ann's 10 minutes and Bob's 10, in two entries each.
    expect(await total(bob, roomId)).toBe(20);
  });

  it("with an end time keeps it when the host stops", async () => {
    const { roomId, ann, bob } = await joined(false);
    advance(10 * MIN);
    await ann.client.stopTimer(roomId);
    await bob.client.logFocus(roomId);
    expect((await timerOf(bob, roomId)).phase).toBe("focus");
    expect(await stored(bob, roomId)).toMatchObject({ phase: "focus" });
  });
});
