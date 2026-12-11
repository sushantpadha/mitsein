import { ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs } from "./people";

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

describe("Characters", () => {
  it("a Character change shows live in every Room its owner is in", async () => {
    const r1 = await roomWith("alice", "bob");
    const carol = await signInAs("carol");
    const alice = r1.people[0];
    const { joinKey } = await carol.client.createRoom("Second");
    const r2 = await alice.client.joinRoom(joinKey);

    await alice.client.setCharacter({ base: "octopus", tint: "#5fb7e5", head: "crown", face: "sunglasses", neck: "tie" });

    const isNew = (v: { members: { uid: string; character: { base: string; head: string } }[] }) =>
      v.members.some((m) => m.uid === alice.uid && m.character.base === "octopus" && m.character.head === "crown");
    await r1.people[1].see(r1.roomId, isNew);
    await carol.see(r2, isNew);
  });

  it("nobody can change another person's Character", async () => {
    const { people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await expect(set(ref(bob.db, `profiles/${alice.uid}/character/base`), "dog")).rejects.toThrow(/permission/i);
  });
});

describe("Room management", () => {
  it("any Member can rename the Room", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    await people[1].client.renameRoom(roomId, "Library");
    await people[0].see(roomId, (v) => v.name === "Library");
  });

  it("resetting the link makes the old one invalid and the new one work", async () => {
    const { roomId, joinKey, people } = await roomWith("alice", "bob");
    const newKey = await people[1].client.resetLink(roomId);
    expect(newKey).not.toBe(joinKey);
    await people[0].see(roomId, (v) => v.joinKey === newKey);
    const carol = await signInAs("carol");
    await expect(carol.client.joinRoom(joinKey)).rejects.toMatchObject({ code: "invalid-link" });
    expect(await carol.client.joinRoom(newKey)).toBe(roomId);
  });

  it("leaving frees the Desk and drops the Room from my list", async () => {
    const { roomId, joinKey, people } = await roomWith("alice", "bob", "carol", "dave");
    const [alice, bob] = people;
    await bob.client.leaveRoom(roomId);
    await alice.see(roomId, (v) => v.members.length === 3 && !v.members.some((m) => m.uid === bob.uid));
    expect((await bob.client.listMyRooms()).map((r) => r.roomId)).not.toContain(roomId);
    const eve = await signInAs("eve");
    expect(await eve.client.joinRoom(joinKey)).toBe(roomId);
  });

  it("when the last Member leaves, the Room and its link are gone", async () => {
    const { roomId, joinKey, people } = await roomWith("alice", "bob");
    await people[0].client.leaveRoom(roomId);
    await people[1].client.leaveRoom(roomId);
    expect((await people[1].client.listMyRooms()).map((r) => r.roomId)).not.toContain(roomId);
    const carol = await signInAs("carol");
    await expect(carol.client.joinRoom(joinKey)).rejects.toMatchObject({ code: "invalid-link" });
  });
});
