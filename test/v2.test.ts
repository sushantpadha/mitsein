import { ref, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, waitFor } from "./people";
import type { RawRoom } from "../src/room-client";
import { FOOTBALL_HOME, roomView, type RoomView } from "../src/view-model";
import { COUCH_BLOCK, footballFloor, footballSpot, roll } from "../src/desk-layout";

const MIN = 60_000;
const member = (v: RoomView, uid: string) => v.members.find((m) => m.uid === uid)!;
const denied = /permission/i;

describe("Water Bottle", () => {
  it("every new Member gets a full Bottle, and leaving takes it away", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const v = await alice.see(roomId, (v) => v.members.length === 2 && v.members.every((m) => m.bottle.refilledAt !== undefined));
    for (const m of v.members) expect(m.bottle.level).toBeGreaterThan(0.95);
    await bob.client.leaveRoom(roomId);
    await waitFor(alice.client, roomId, (s) => (s.room?.members[bob.uid] || s.room?.bottles?.[bob.uid] ? undefined : true));
  });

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

  it("ends with the Break but survives a change of lengths", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startBreak(roomId);
    await alice.client.setBreakActivity(roomId, "stand");
    await alice.client.setTimerLengths(roomId, 30, 10);
    await bob.see(roomId, (v) => member(v, alice.uid).timer.focusMin === 30 && member(v, alice.uid).activity === "stand");
    await alice.client.startFocus(roomId);
    await alice.client.startBreak(roomId);
    await bob.see(roomId, (v) => member(v, alice.uid).timer.phase === "break" && member(v, alice.uid).activity === "couch");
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

describe("view model: Bottle and Activity", () => {
  const now = 1_000_000_000;
  const state = (activity: "stand" | undefined, phase: "break" | "focus") => ({
    profiles: {},
    room: {
      meta: { name: "R", createdAt: 0, joinKey: "k" },
      desks: { 0: "a" },
      members: { a: { desk: "0", joinedAt: 0 } },
      bottles: { a: { level: 2, refilledAt: now - MIN } },
      timers: { a: { phase, startedAt: now - MIN, endsAt: now + MIN, focusMin: 25, breakMin: 5, ...(activity ? { activity } : {}) } },
    } as RawRoom,
  });

  it("shows the Water Bottle's sips, which don't drain with time, and reads a missing level as full", () => {
    expect(roomView(state(undefined, "break"), "a", now).members[0].bottle).toEqual({ sips: 2, level: 0.4, refilledAt: now - MIN });
    expect(roomView(state(undefined, "break"), "a", now + 600 * MIN).members[0].bottle.sips).toBe(2);
    const old = state(undefined, "break");
    old.room.bottles = { a: { refilledAt: now } };
    expect(roomView(old, "a", now).members[0].bottle).toEqual({ sips: 5, level: 1, refilledAt: now });
    const noBottle = state(undefined, "break");
    delete noBottle.room.bottles;
    expect(roomView(noBottle, "a", now).members[0]).toMatchObject({ bottle: { sips: 5, level: 1 }, mug: { sips: 8, level: 1 } });
  });

  it("shows the Activity only during a Break, couch by default", () => {
    expect(roomView(state("stand", "break"), "a", now).members[0].activity).toBe("stand");
    expect(roomView(state(undefined, "break"), "a", now).members[0].activity).toBe("couch");
    expect(roomView(state("stand", "focus"), "a", now).members[0].activity).toBe("couch");
    // The Break has ended.
    expect(roomView(state("stand", "break"), "a", now + 2 * MIN).members[0].activity).toBe("couch");
  });
});

describe("Football rolls", () => {
  const floor = footballFloor(88);

  it("rolls straight when nothing is in the way", () => {
    expect(roll({ x: 150, y: 110 }, { x: 145, y: 105 }, floor)).toEqual([{ x: 145, y: 105 }]);
  });

  it("bounces off the Couch instead of rolling through it", () => {
    const path = roll({ x: 88, y: 100 }, { x: 88, y: 110 }, floor);
    expect(path).toEqual([{ x: 88, y: COUCH_BLOCK.y0 }, { x: 88, y: 2 * COUCH_BLOCK.y0 - 110 }]);
  });

  it("bounces off the invisible wall below the Desks", () => {
    expect(roll({ x: 150, y: 100 }, { x: 150, y: 90 }, floor)).toEqual([{ x: 150, y: floor.y0 }, { x: 150, y: 2 * floor.y0 - 90 }]);
  });

  it("bounces off the Couch when kicked from right against it", () => {
    const corner = { x: COUCH_BLOCK.x1, y: COUCH_BLOCK.y1 };
    expect(roll(corner, { x: 93, y: 125 }, floor)[0]).toEqual(corner);
  });

  it("stops at the third wall it hits", () => {
    // Into the right wall, back into the Couch, back into the right wall again.
    const path = roll({ x: 150, y: 110 }, { x: 250, y: 110 }, floor);
    expect(path).toEqual([{ x: floor.x1, y: 110 }, { x: COUCH_BLOCK.x1, y: 110 }, { x: floor.x1, y: 110 }]);
  });

  it("never rolls through the Couch block, whatever the kick", () => {
    const inside = (p: { x: number; y: number }) => p.x > COUCH_BLOCK.x0 + 1 && p.x < COUCH_BLOCK.x1 - 1 && p.y > COUCH_BLOCK.y0 + 1 && p.y < COUCH_BLOCK.y1 - 1;
    for (let i = 0; i < 500; i++) {
      const from = { x: 20 + ((i * 37) % 137), y: 88 + ((i * 11) % 55) };
      if (from.x > COUCH_BLOCK.x0 && from.x < COUCH_BLOCK.x1 && from.y > COUCH_BLOCK.y0 && from.y < COUCH_BLOCK.y1) continue;
      const path = [from, ...roll(from, { x: from.x + ((i * 53) % 129) - 64, y: from.y + ((i * 29) % 65) - 32 }, floor)];
      for (let j = 1; j < path.length; j++)
        for (let t = 0; t <= 1; t += 0.05) expect(inside({ x: path[j - 1].x + (path[j].x - path[j - 1].x) * t, y: path[j - 1].y + (path[j].y - path[j - 1].y) * t })).toBe(false);
    }
  });

  it("puts a player at the Football's home beside it, clear of the Couch and its Stand spots", () => {
    const p = footballSpot(FOOTBALL_HOME, 0);
    expect(p.x).toBeGreaterThanOrEqual(COUCH_BLOCK.x1 - 2);
    expect(p.face).toBe("left");
  });
});
