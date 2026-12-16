import { goOffline, ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs } from "./people";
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

  it("when a Focus ends its owner moves into a Break, which then ends", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startFocus(roomId);
    const v = await bob.see(roomId, (v) => timerOf(v, alice.uid).phase === "focus");
    const focusEnd = timerOf(v, alice.uid).endsAt!;
    const inBreak = await bob.see(roomId, () => true, () => focusEnd + 1000);
    expect(timerOf(inBreak, alice.uid)).toMatchObject({ phase: "break", endsAt: focusEnd + 5 * MIN });
    await bob.see(roomId, (v) => timerOf(v, alice.uid).phase === "none", () => focusEnd + 5 * MIN + 1000);
  });

  it("lengths can be changed and stick across devices", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice] = people;
    await alice.client.setTimerLengths(roomId, 50, 10);
    const aliceLaptop = await signInAs("alice");
    const before = Date.now();
    await aliceLaptop.client.startFocus(roomId);
    const v = await alice.see(roomId, (v) => timerOf(v, alice.uid).phase === "focus");
    const t = timerOf(v, alice.uid);
    expect(t).toMatchObject({ focusMin: 50, breakMin: 10 });
    expect(Math.abs(t.endsAt! - before - 50 * MIN)).toBeLessThan(2000);
  });

  it("a Focus can end early into a Break, and the timer can be stopped", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startFocus(roomId);
    await alice.client.startBreak(roomId);
    await bob.see(roomId, (v) => timerOf(v, alice.uid).phase === "break");
    await alice.client.stopTimer(roomId);
    await bob.see(roomId, (v) => timerOf(v, alice.uid).phase === "none");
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
  it("a Break someone starts is an open Invitation to the others, not to themselves", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startBreak(roomId);
    const v = await bob.see(roomId, (v) => v.invitations.length === 1);
    expect(v.invitations[0]).toMatchObject({ host: alice.uid, hostName: "Alice" });
    const own = await alice.see(roomId, (v) => timerOf(v, alice.uid).phase === "break");
    expect(own.invitations).toEqual([]);
  });

  it("a Focus that rolls into a Break also invites", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startFocus(roomId);
    const v = await bob.see(roomId, (v) => timerOf(v, alice.uid).phase === "focus");
    expect(v.invitations).toEqual([]);
    const end = timerOf(v, alice.uid).endsAt!;
    await bob.see(roomId, (v) => v.invitations.some((i) => i.host === alice.uid), () => end + 1000);
  });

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

  it("an Invitation closes when the host's Break stops or ends", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startBreak(roomId);
    const v = await bob.see(roomId, (v) => v.invitations.length === 1);
    await bob.see(roomId, (v) => v.invitations.length === 0, () => v.invitations[0].endsAt + 1);
    await alice.client.stopTimer(roomId);
    await bob.see(roomId, (v) => v.invitations.length === 0);
  });

  it("a joined Break goes on alone, no longer 'with' the host, once the host ends theirs early", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startBreak(roomId);
    await bob.see(roomId, (v) => v.invitations.length === 1);
    await bob.client.joinBreak(roomId, alice.uid);
    await bob.see(roomId, (v) => timerOf(v, bob.uid).joinedBreakOf === alice.uid);
    await alice.client.stopTimer(roomId);
    const v = await bob.see(roomId, (v) => timerOf(v, alice.uid).phase === "none");
    expect(timerOf(v, bob.uid).phase).toBe("break");
    expect(timerOf(v, bob.uid).joinedBreakOf).toBeUndefined();
    // Alice sees the same, and Bob's lone Break isn't an Invitation she could join.
    const a = await alice.see(roomId, (v) => timerOf(v, alice.uid).phase === "none");
    expect(timerOf(a, bob.uid).joinedBreakOf).toBeUndefined();
    expect(a.invitations).toEqual([]);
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
    // When it ends, each rolls into their own Break.
    const end = timerOf(v, alice.uid).endsAt!;
    const after = await alice.see(roomId, () => true, () => end + 1000);
    expect(timerOf(after, bob.uid)).toMatchObject({ phase: "break", endsAt: end + 5 * MIN });
  });

  it("a joined Focus is no longer 'with' the host once the host stops", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startFocus(roomId);
    await bob.see(roomId, (v) => timerOf(v, alice.uid).phase === "focus");
    await bob.client.joinFocus(roomId, alice.uid);
    await bob.see(roomId, (v) => timerOf(v, bob.uid).joinedFocusOf === alice.uid);
    await alice.client.stopTimer(roomId);
    const v = await bob.see(roomId, (v) => timerOf(v, alice.uid).phase === "none");
    expect(timerOf(v, bob.uid)).toMatchObject({ phase: "focus" });
    expect(timerOf(v, bob.uid).joinedFocusOf).toBeUndefined();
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
});

describe("Offline Focus", () => {
  it("a Focus that ends while its Member is Offline still becomes a Break the others can join", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    alice.client.connect(roomId, "desktop");
    // A Focus about to end, so the test needn't wait 25 minutes.
    const t = Date.now();
    const endsAt = t + 1500;
    await set(ref(alice.db, `rooms/${roomId}/timers/${alice.uid}`), { phase: "focus", startedAt: t - 25 * MIN, endsAt, focusMin: 25, breakMin: 5 });
    await bob.see(roomId, (v) => v.members.some((m) => m.uid === alice.uid && m.presence === "online"));
    goOffline(alice.db);
    await bob.see(roomId, (v) => v.members.some((m) => m.uid === alice.uid && m.presence === "offline"));
    // Nobody writes anything when the Focus ends: Bob's own clock rolls it into her Break.
    await new Promise((r) => setTimeout(r, Math.max(0, endsAt - Date.now() + 200)));
    const v = await bob.see(roomId, (v) => v.invitations.some((i) => i.host === alice.uid));
    expect(v.invitations.find((i) => i.host === alice.uid)!.endsAt).toBe(endsAt + 5 * MIN);
    await bob.client.joinBreak(roomId, alice.uid);
    const joined = await bob.see(roomId, (v) => timerOf(v, bob.uid).phase === "break");
    expect(timerOf(joined, bob.uid)).toMatchObject({ endsAt: endsAt + 5 * MIN, joinedBreakOf: alice.uid });
  });
});
