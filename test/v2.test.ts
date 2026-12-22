import { describe, expect, it } from "vitest";
import { roomWith, waitFor } from "./memory-people";
import type { RawRoom } from "../src/room-client";
import { FOOTBALL_HOME, roomView, type RoomView } from "../src/view-model";
import { COUCH_BLOCK, footballFloor, footballSpot, roll } from "../src/desk-layout";

const MIN = 60_000;
const member = (v: RoomView, uid: string) => v.members.find((m) => m.uid === uid)!;

describe("Water Bottle", () => {
  it("every new Member gets a full Bottle, and leaving takes it away", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const v = await alice.see(roomId, (v) => v.members.length === 2 && v.members.every((m) => m.bottle.refilledAt !== undefined));
    for (const m of v.members) expect(m.bottle.level).toBeGreaterThan(0.95);
    await bob.client.leaveRoom(roomId);
    await waitFor(alice.client, roomId, (s) => (s.room?.members[bob.uid] || s.room?.bottles?.[bob.uid] ? undefined : true));
  });
});

describe("Break Activities", () => {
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
    expect(roll({ x: 150, y: 100 }, { x: 150, y: 80 }, floor)).toEqual([{ x: 150, y: floor.y0 }, { x: 150, y: 2 * floor.y0 - 80 }]);
  });

  it("bounces off the Couch when kicked from right against it", () => {
    const corner = { x: COUCH_BLOCK.x1, y: COUCH_BLOCK.y1 };
    expect(roll(corner, { x: 93, y: 125 }, floor)[0]).toEqual(corner);
  });

  it("stops at the third wall it hits", () => {
    // Into the right wall, back into the Couch, back into the right wall again.
    const path = roll({ x: 150, y: 110 }, { x: 300, y: 110 }, floor);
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
