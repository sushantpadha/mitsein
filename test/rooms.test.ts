import { get, ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs } from "./people";

describe("Rooms", () => {
  it("a created Room has a share link a second person can join, and both see two Desks", async () => {
    const alice = await signInAs("alice");
    const bob = await signInAs("bob");
    const { roomId, joinKey } = await alice.client.createRoom("Study");
    expect(joinKey).toMatch(/^[A-Za-z0-9]{8,}$/);

    expect(await bob.client.joinRoom(joinKey)).toBe(roomId);

    const view = await alice.see(roomId, (v) => v.members.length === 2);
    expect(view.name).toBe("Study");
    expect(view.members.map((m) => m.name).sort()).toEqual(["Alice", "Bob"]);
    expect(view.members.find((m) => m.isMe)?.uid).toBe(alice.uid);
    const bobView = await bob.see(roomId, (v) => v.members.length === 2);
    expect(bobView.joinKey).toBe(joinKey);
  });

  it("lists my Rooms", async () => {
    const alice = await signInAs("alice");
    const { roomId } = await alice.client.createRoom("Listed");
    const rooms = await alice.client.listMyRooms();
    expect(rooms).toContainEqual({ roomId, name: "Listed" });
  });

  it("a fifth person is told the Room is full", async () => {
    const { joinKey } = await roomWith("alice", "bob", "carol", "dave");
    const eve = await signInAs("eve");
    await expect(eve.client.joinRoom(joinKey)).rejects.toMatchObject({ code: "full" });
  });

  it("an unknown link is invalid", async () => {
    const bob = await signInAs("bob");
    await expect(bob.client.joinRoom("nopeNOPE1234")).rejects.toMatchObject({ code: "invalid-link" });
  });

  it("an existing Member opening the link is told they already belong", async () => {
    const { roomId, joinKey, people } = await roomWith("alice", "bob");
    await expect(people[1].client.joinRoom(joinKey)).rejects.toMatchObject({ code: "already-member", roomId });
    await expect(people[0].client.joinRoom(joinKey)).rejects.toMatchObject({ code: "already-member", roomId });
  });

  it("someone who is not a Member can neither read nor write the Room", async () => {
    const { roomId } = await roomWith("alice", "bob");
    const eve = await signInAs("eve");
    await expect(eve.see(roomId, () => true)).rejects.toThrow(/permission/i);
    await expect(set(ref(eve.db, `rooms/${roomId}/meta/name`), "pwned")).rejects.toThrow(/permission/i);
    await expect(set(ref(eve.db, `rooms/${roomId}/desks/2`), eve.uid)).rejects.toThrow(/permission/i);
  });

  it("a profile is readable by signed-in people but writable only by its owner", async () => {
    const alice = await signInAs("alice");
    const eve = await signInAs("eve");
    const snap = await get(ref(eve.db, `profiles/${alice.uid}/name`));
    expect(snap.val()).toBe("Alice");
    await expect(set(ref(eve.db, `profiles/${alice.uid}/name`), "Eve")).rejects.toThrow(/permission/i);
  });
});
