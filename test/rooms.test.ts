import { describe, expect, it } from "vitest";
import { roomWith, signInAs } from "./memory-people";

describe("Rooms", () => {
  it("lists my Rooms", async () => {
    const alice = await signInAs("alice");
    const { roomId } = await alice.client.createRoom("Listed");
    const rooms = await alice.client.listMyRooms();
    expect(rooms).toContainEqual({ roomId, name: "Listed" });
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
});
