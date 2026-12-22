import { describe, expect, it } from "vitest";
import { roomWith } from "./memory-people";

import { DESK_W, ROOM_H, ROOM_W, type DeskSpot } from "../src/desk-layout";

const mid = (s: DeskSpot) => s.desk.x + DESK_W / 2;
const inRoom = (s: DeskSpot) => s.desk.x >= 0 && s.desk.x + DESK_W <= ROOM_W && s.desk.y >= 0 && s.desk.y <= ROOM_H;
const distinctSpots = (spots: DeskSpot[]) => new Set(spots.map((s) => `${s.atDesk.x},${s.atDesk.y}`)).size === spots.length;

describe("Desk arrangements", () => {
  it("one Desk sits centred", async () => {
    const { roomId, people } = await roomWith("alice");
    const v = await people[0].see(roomId, (v) => v.members.length === 1);
    const [a] = v.members.map((m) => m.spot);
    expect(mid(a)).toBe(ROOM_W / 2);
    expect(inRoom(a)).toBe(true);
  });

  it("two Desks form a V, the right one the left mirrored about the centre", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const v = await people[0].see(roomId, (v) => v.members.length === 2);
    const [a, b] = v.members.map((m) => m.spot);
    expect([a.mirror, b.mirror]).toEqual([false, true]);
    expect(mid(a) + mid(b)).toBe(ROOM_W);
    expect(a.desk.y).toBe(b.desk.y);
    expect(a.atDesk.y).toBe(b.atDesk.y);
    expect(a.atDesk.x + 8 + (b.atDesk.x + 8)).toBe(ROOM_W);
    expect([a.facing, b.facing]).toEqual(["left", "right"]);
    expect([a, b].every(inRoom)).toBe(true);
    expect(distinctSpots([a, b])).toBe(true);
  });

  it("a third Desk sits centred above the V", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "carol");
    const v = await people[2].see(roomId, (v) => v.members.length === 3);
    const [a, b, c] = v.members.map((m) => m.spot);
    expect(mid(a) + mid(b)).toBe(ROOM_W);
    expect(mid(c)).toBe(ROOM_W / 2);
    expect(c.desk.y).toBeLessThan(a.desk.y);
    expect([a, b, c].every(inRoom)).toBe(true);
    expect(distinctSpots([a, b, c])).toBe(true);
  });

  it("four Desks form an X: the V with an inverted V below it", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "carol", "dave");
    const v = await people[3].see(roomId, (v) => v.members.length === 4);
    const spots = v.members.map((m) => m.spot);
    const [ul, ur, ll, lr] = spots;
    expect(spots.map((s) => s.mirror)).toEqual([false, true, true, false]);
    expect(ll.desk.y).toBeGreaterThan(ul.desk.y);
    expect(ll.desk.y).toBe(lr.desk.y);
    expect(mid(ul) + mid(ur)).toBe(ROOM_W);
    expect(mid(ll) + mid(lr)).toBe(ROOM_W);
    expect(ul.desk.x).toBe(ll.desk.x);
    expect(ur.desk.x).toBe(lr.desk.x);
    expect(spots.every(inRoom)).toBe(true);
    expect(distinctSpots(spots)).toBe(true);
  });
});

describe("Room management", () => {
  it("any Member can rename the Room", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    await people[1].client.renameRoom(roomId, "Library");
    await people[0].see(roomId, (v) => v.name === "Library");
  });
});
