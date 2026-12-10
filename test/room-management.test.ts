import { ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs } from "./people";

const centre = 5.5; // the Room is 11 tiles wide
const mid = (d: { x: number; w: number }) => d.x + d.w / 2;

describe("Desk arrangements", () => {
  it("two Desks form a V, mirrored about the centre, each Character on the outer side facing in", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const v = await people[0].see(roomId, (v) => v.members.length === 2);
    const [a, b] = v.members.map((m) => m.spot);
    expect([a.shape, b.shape]).toEqual(["backslash", "slash"]);
    expect(mid(a.desk) + mid(b.desk)).toBe(2 * centre);
    expect(a.desk.y).toBe(b.desk.y);
    expect(a.seat.x).toBeLessThan(a.desk.x);
    expect(b.seat.x).toBeGreaterThanOrEqual(b.desk.x + b.desk.w);
    expect([a.facing, b.facing]).toEqual(["right", "left"]);
  });

  it("a third Desk is a bar across the top of the V", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "carol");
    const v = await people[2].see(roomId, (v) => v.members.length === 3);
    const [a, b, c] = v.members.map((m) => m.spot);
    expect([a.shape, b.shape, c.shape]).toEqual(["backslash", "slash", "bar"]);
    expect(mid(c.desk)).toBe(centre);
    expect(c.desk.y + c.desk.h).toBeLessThanOrEqual(a.desk.y);
    expect(c.seat.y).toBeLessThan(c.desk.y);
    expect(c.facing).toBe("down");
  });

  it("four Desks form an X: the V with an inverted V below it", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "carol", "dave");
    const v = await people[3].see(roomId, (v) => v.members.length === 4);
    const spots = v.members.map((m) => m.spot);
    expect(spots.map((s) => s.shape)).toEqual(["backslash", "slash", "slash", "backslash"]);
    const [ul, ur, ll, lr] = spots;
    expect(ll.desk.y).toBeGreaterThanOrEqual(ul.desk.y + ul.desk.h);
    expect(mid(ll.desk) + mid(lr.desk)).toBe(2 * centre);
    expect(ul.desk.x).toBe(ll.desk.x);
    expect(ur.desk.x).toBe(lr.desk.x);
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
