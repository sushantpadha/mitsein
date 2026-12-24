import { ref, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";
import { FOOTBALL_HOME, type RoomView } from "../src/view-model";

const MIN = 60_000;
const member = (v: RoomView, uid: string) => v.members.find((m) => m.uid === uid)!;
const denied = /permission/i;

describe("Water Bottle", () => {
  it("a Member refills their own Bottle but not someone else's", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const at = (await alice.see(roomId, (v) => member(v, alice.uid).bottle.refilledAt !== undefined)).members[0].bottle.refilledAt!;
    await new Promise((r) => setTimeout(r, 20));
    await alice.client.refillBottle(roomId);
    await bob.see(roomId, (v) => member(v, alice.uid).bottle.refilledAt! > at);
    await expect(set(ref(bob.db, `rooms/${roomId}/bottles/${alice.uid}/refilledAt`), Date.now())).rejects.toThrow(denied);
  });
});

describe("Break Activities", () => {
  it("can be set on a Break and everyone sees it", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startBreak(roomId);
    await alice.client.setBreakActivity(roomId, "football");
    await bob.see(roomId, (v) => member(v, alice.uid).activity === "football");
  });

  it("can be set on a Break a Focus rolled into", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const t = Date.now();
    // A Focus that ended a minute ago: the Break it rolled into is still running.
    await set(ref(alice.db, `rooms/${roomId}/timers/${alice.uid}`), { phase: "focus", startedAt: t - 26 * MIN, endsAt: t - MIN, focusMin: 25, breakMin: 5 });
    await alice.client.setBreakActivity(roomId, "stand");
    await bob.see(roomId, (v) => member(v, alice.uid).activity === "stand" && member(v, alice.uid).timer.endsAt === t + 4 * MIN);
  });

  it("is refused when not on a Break, or when not a known Activity", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice] = people;
    const timer = ref(alice.db, `rooms/${roomId}/timers/${alice.uid}`);
    await expect(alice.client.setBreakActivity(roomId, "couch")).rejects.toThrow(/not on a Break/);
    await alice.client.startFocus(roomId);
    await expect(set(ref(alice.db, `rooms/${roomId}/timers/${alice.uid}/activity`), "football")).rejects.toThrow(denied);
    const t = Date.now();
    await expect(set(timer, { phase: "none", focusMin: 25, breakMin: 5, activity: "stand" })).rejects.toThrow(denied);
    await alice.client.startBreak(roomId);
    await expect(set(ref(alice.db, `rooms/${roomId}/timers/${alice.uid}/activity`), "dance")).rejects.toThrow(denied);
    await expect(set(timer, { phase: "break", startedAt: t, endsAt: t + MIN, focusMin: 25, breakMin: 5, activity: "dance" })).rejects.toThrow(denied);
  });

  it("nobody sets another Member's Activity", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startBreak(roomId);
    await expect(set(ref(bob.db, `rooms/${roomId}/timers/${alice.uid}/activity`), "stand")).rejects.toThrow(denied);
  });
});

describe("Football", () => {
  it("rests at home until a Member on a Break kicks it", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    expect((await bob.see(roomId, () => true)).football).toEqual(FOOTBALL_HOME);
    await alice.client.startBreak(roomId);
    await alice.client.kickFootball(roomId, 100, 120);
    const v = await bob.see(roomId, (v) => v.football.by === alice.uid);
    expect(v.football).toMatchObject({ x: 100, y: 120 });
  });

  it("everyone sees the same bounces of a kick", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startBreak(roomId);
    await alice.client.kickFootball(roomId, 30, 120, [{ x: 20, y: 110 }]);
    const v = await bob.see(roomId, (v) => v.football.by === alice.uid);
    expect(v.football).toMatchObject({ x: 30, y: 120, via: [{ x: 20, y: 110 }] });
    // At most two bounces, each on the floor.
    const ball = ref(alice.db, `rooms/${roomId}/football`);
    const three = [{ x: 20, y: 110 }, { x: 30, y: 100 }, { x: 40, y: 100 }];
    await expect(set(ball, { x: 1, y: 50, by: alice.uid, at: serverTimestamp(), via: three })).rejects.toThrow(denied);
    await expect(set(ball, { x: 1, y: 50, by: alice.uid, at: serverTimestamp(), via: [{ x: 1, y: 10 }] })).rejects.toThrow(denied);
  });

  it("can be kicked on a Break a Focus rolled into", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const t = Date.now();
    await set(ref(alice.db, `rooms/${roomId}/timers/${alice.uid}`), { phase: "focus", startedAt: t - 26 * MIN, endsAt: t - MIN, focusMin: 25, breakMin: 5 });
    await alice.client.kickFootball(roomId, 50, 60);
    await bob.see(roomId, (v) => v.football.by === alice.uid);
  });

  it("is refused when not on a Break, out of range, or in someone else's name", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const ball = ref(alice.db, `rooms/${roomId}/football`);
    const kick = (x: number, y: number, by = alice.uid) => set(ball, { x, y, by, at: serverTimestamp() });
    await expect(alice.client.kickFootball(roomId, 100, 100)).rejects.toThrow(/not on a Break/);
    await expect(kick(100, 100)).rejects.toThrow(denied);
    await alice.client.startFocus(roomId);
    await expect(kick(100, 100)).rejects.toThrow(denied);
    // A Break whose end has passed doesn't count either.
    const t = Date.now();
    await set(ref(alice.db, `rooms/${roomId}/timers/${alice.uid}`), { phase: "break", startedAt: t - 2 * MIN, endsAt: t - MIN, focusMin: 25, breakMin: 5 });
    await expect(kick(100, 100)).rejects.toThrow(denied);
    await alice.client.startBreak(roomId);
    await kick(100, 100);
    for (const [x, y] of [[-1, 100], [177, 100], [100, 39], [100, 145]]) await expect(kick(x, y)).rejects.toThrow(denied);
    await expect(kick(100, 100, bob.uid)).rejects.toThrow(denied);
    await expect(set(ball, { x: 1, y: 50, by: alice.uid, at: Date.now() + 60 * MIN })).rejects.toThrow(denied);
    await expect(set(ball, { x: 1, y: 50, by: alice.uid, at: serverTimestamp(), spin: 1 })).rejects.toThrow(denied);
    // Bob isn't on a Break.
    await expect(set(ref(bob.db, `rooms/${roomId}/football`), { x: 1, y: 50, by: bob.uid, at: serverTimestamp() })).rejects.toThrow(denied);
    await expect(update(ref(bob.db, `rooms/${roomId}`), { football: null })).rejects.toThrow(denied);
  });
});
