import { ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";
import type { RoomView } from "../src/view-model";

const MIN = 60_000;
const timerOf = (v: RoomView, uid: string) => v.members.find((m) => m.uid === uid)!.timer;

describe("Focus timers", () => {
  it("a Focus runs 25 minutes by default and everyone sees its phase and time left", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const before = Date.now();
    await alice.client.startFocus(roomId);
    const v = await bob.see(roomId, (v) => timerOf(v, alice.uid).phase === "focus");
    const t = timerOf(v, alice.uid);
    expect(t.endsAt! - before).toBeGreaterThanOrEqual(25 * MIN - 2000);
    expect(t.endsAt! - before).toBeLessThanOrEqual(25 * MIN + 2000);
    const later = await bob.see(roomId, (v) => timerOf(v, alice.uid).phase === "focus", () => before + 10 * MIN);
    expect(timerOf(later, alice.uid).leftMs).toBeGreaterThan(14 * MIN);
    expect(timerOf(later, alice.uid).leftMs).toBeLessThan(16 * MIN);
  });

  it("nobody can write another Member's timer", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await expect(
      set(ref(bob.db, `rooms/${roomId}/timers/${alice.uid}`), { phase: "none", focusMin: 25, breakMin: 5 }),
    ).rejects.toThrow(/permission/i);
  });
});

describe("Breaks together", () => {
  it("joining a Break shares its end time and opens no new Invitation", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "carol");
    const [alice, bob, carol] = people;
    await alice.client.startBreak(roomId);
    const v = await bob.see(roomId, (v) => v.invitations.length === 1);
    await bob.client.joinBreak(roomId, alice.uid);
    const joined = await carol.see(roomId, (v) => timerOf(v, bob.uid).phase === "break");
    expect(timerOf(joined, bob.uid).endsAt).toBe(v.invitations[0].endsAt);
    expect(timerOf(joined, bob.uid).joinedBreakOf).toBe(alice.uid);
    expect(joined.invitations.map((i) => i.host)).toEqual([alice.uid]);
    // Already in it: Bob no longer sees the Invitation.
    await bob.see(roomId, (v) => v.invitations.length === 0);
  });

  it("lengths can still be changed after the host of a joined Break leaves", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startBreak(roomId);
    await bob.see(roomId, (v) => v.invitations.length === 1);
    await bob.client.joinBreak(roomId, alice.uid);
    await alice.client.leaveRoom(roomId);
    await bob.see(roomId, (v) => v.members.length === 1);
    await bob.client.setTimerLengths(roomId, 30, 10);
    const v = await bob.see(roomId, (v) => timerOf(v, bob.uid).focusMin === 30);
    expect(timerOf(v, bob.uid)).toMatchObject({ phase: "break", breakMin: 10 });
  });
});

describe("Focus together", () => {
  it("joining a Focus shares its end time, and everyone sees who it is with", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "carol");
    const [alice, bob, carol] = people;
    await alice.client.startFocus(roomId);
    const v = await bob.see(roomId, (v) => timerOf(v, alice.uid).phase === "focus");
    await bob.client.joinFocus(roomId, alice.uid);
    const joined = await carol.see(roomId, (v) => timerOf(v, bob.uid).phase === "focus");
    expect(timerOf(joined, bob.uid)).toMatchObject({ endsAt: timerOf(v, alice.uid).endsAt, joinedFocusOf: alice.uid });
    // Carol joins Bob's joined Focus and lands on Alice's.
    await carol.client.joinFocus(roomId, bob.uid);
    const c = await alice.see(roomId, (v) => timerOf(v, carol.uid).phase === "focus");
    expect(timerOf(c, carol.uid).joinedFocusOf).toBe(alice.uid);
    // When it ends, each rolls into a Break of the starter's length.
    const end = timerOf(v, alice.uid).endsAt!;
    const after = await alice.see(roomId, () => true, () => end + 1000);
    expect(timerOf(after, bob.uid)).toMatchObject({ phase: "break", endsAt: end + 5 * MIN });
  });

  it("the rules refuse joinedFocusOf on a Break or for someone who isn't a Member", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const t = Date.now();
    const mine = ref(bob.db, `rooms/${roomId}/timers/${bob.uid}`);
    await expect(set(mine, { phase: "break", startedAt: t, endsAt: t + MIN, focusMin: 25, breakMin: 5, joinedFocusOf: alice.uid })).rejects.toThrow(/permission/i);
    await expect(set(mine, { phase: "focus", startedAt: t, endsAt: t + MIN, focusMin: 25, breakMin: 5, joinedFocusOf: "nobody" })).rejects.toThrow(/permission/i);
    await set(mine, { phase: "focus", startedAt: t, endsAt: t + MIN, focusMin: 25, breakMin: 5, joinedFocusOf: alice.uid });
  });

  it("a Focus with no end can be started, and joined with the starter's Break", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.setTimerLengths(roomId, 50, 10);
    await alice.client.startFocus(roomId, true);
    await bob.client.joinFocus(roomId, alice.uid);
    const v = await alice.see(roomId, (v) => timerOf(v, bob.uid).phase === "focus");
    expect(timerOf(v, bob.uid)).toMatchObject({ openMs: expect.any(Number), roundBreak: 10, breakMin: 5 });
    await bob.client.startBreak(roomId);
    await alice.see(roomId, (v) => timerOf(v, bob.uid).phase === "break");
  });

  it("a Focus with no end can be joined by someone whose clock is a little behind the starter's", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const t = Date.now() + 2000; // as alice's clock would have it, 2 s ahead of bob's
    await set(ref(alice.db, `rooms/${roomId}/timers/${alice.uid}`), { phase: "focus", startedAt: t, endsAt: t + 180 * MIN, open: true, focusMin: 25, breakMin: 5 });
    await bob.client.joinFocus(roomId, alice.uid);
  });

  it("the rules refuse a Focus with no end that runs past three hours, either field on a Break, and an odd Break length", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [, bob] = people;
    const t = Date.now();
    const mine = ref(bob.db, `rooms/${roomId}/timers/${bob.uid}`);
    const base = { phase: "focus", startedAt: t, endsAt: t + 180 * MIN, focusMin: 25, breakMin: 5 };
    for (const bad of [{ endsAt: t + 181 * MIN, open: true }, { open: "yes" }, { phase: "break", endsAt: t + MIN, open: true }, { phase: "break", endsAt: t + MIN, roundBreak: 5 }, { roundBreak: 0 }, { roundBreak: 61 }])
      await expect(set(mine, { ...base, ...bad }), JSON.stringify(bad)).rejects.toThrow(/permission/i);
    await set(mine, { ...base, open: true, roundBreak: 10 });
  });
});
