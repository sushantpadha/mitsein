import { ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs } from "./people";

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
