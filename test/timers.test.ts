import { describe, expect, it } from "vitest";
import { advance, now, roomWith, signInAs } from "./memory-people";
import type { RoomView } from "../src/view-model";

const MIN = 60_000;
const timerOf = (v: RoomView, uid: string) => v.members.find((m) => m.uid === uid)!.timer;

describe("Focus timers", () => {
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
    const before = now();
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

  it("a Break that ends when mine does isn't offered to me, but a longer or shorter one is", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "carol");
    const [alice, bob, carol] = people;
    await carol.client.setTimerLengths(roomId, 25, 10);
    await alice.client.startFocus(roomId);
    await bob.client.joinFocus(roomId, alice.uid);
    // Carol's own, a few seconds after: a joined one would share Alice's Break too.
    await carol.client.startFocus(roomId);
    const v = await alice.see(roomId, (v) => [bob, carol].every((p) => timerOf(v, p.uid).phase === "focus"));
    const later = () => timerOf(v, alice.uid).endsAt! + 1000;
    const hosts = async (p: typeof alice) => (await p.see(roomId, (v) => timerOf(v, p.uid).phase === "break", later)).invitations.map((i) => i.host).sort();
    expect(await hosts(alice)).toEqual([carol.uid]);
    expect(await hosts(bob)).toEqual([carol.uid]);
    expect(await hosts(carol)).toEqual([alice.uid, bob.uid].sort());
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
});

describe("Focus together", () => {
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
});

describe("Offline Focus", () => {
  it("a Focus that ends while its Member is Offline still becomes a Break the others can join", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    alice.client.connect(roomId, "desktop");
    // A Focus about to end.
    const t = now();
    const endsAt = t + 1500;
    await alice.store.set(`rooms/${roomId}/timers/${alice.uid}`, { phase: "focus", startedAt: t - 25 * MIN, endsAt, focusMin: 25, breakMin: 5 });
    await bob.see(roomId, (v) => v.members.some((m) => m.uid === alice.uid && m.presence === "online"));
    alice.store.goOffline();
    await bob.see(roomId, (v) => v.members.some((m) => m.uid === alice.uid && m.presence === "offline"));
    // Nobody writes anything when the Focus ends: Bob's own clock rolls it into her Break.
    advance(endsAt - now() + 200);
    const v = await bob.see(roomId, (v) => v.invitations.some((i) => i.host === alice.uid));
    expect(v.invitations.find((i) => i.host === alice.uid)!.endsAt).toBe(endsAt + 5 * MIN);
    await bob.client.joinBreak(roomId, alice.uid);
    const joined = await bob.see(roomId, (v) => timerOf(v, bob.uid).phase === "break");
    expect(timerOf(joined, bob.uid)).toMatchObject({ endsAt: endsAt + 5 * MIN, joinedBreakOf: alice.uid });
  });
});
