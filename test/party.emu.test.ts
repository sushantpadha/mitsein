import { ref, serverTimestamp, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";

const denied = /permission/i;

describe("The tome's secret", () => {
  it("reaches the other Members, and can't be set off again at once, by anyone", async () => {
    const { roomId, people: [alice, bob] } = await roomWith("alice", "bob");
    await alice.client.startParty(roomId);
    expect((await bob.see(roomId, (v) => !!v.party)).party!.by).toBe(alice.uid);
    await expect(alice.client.startParty(roomId)).rejects.toThrow(denied);
    await expect(bob.client.startParty(roomId)).rejects.toThrow(denied);
  });

  it("is refused in a Focus, in someone else's name, at a made-up time and from outside the Room", async () => {
    const { roomId, people: [alice, bob] } = await roomWith("alice", "bob");
    const { people: [stranger] } = await roomWith("carol");
    const party = ref(bob.db, `rooms/${roomId}/party`);
    await alice.client.startFocus(roomId);
    await expect(alice.client.startParty(roomId)).rejects.toThrow(denied);
    await expect(set(party, { by: alice.uid, at: serverTimestamp() })).rejects.toThrow(denied);
    await expect(set(party, { by: bob.uid, at: 5 })).rejects.toThrow(denied);
    await expect(set(party, { by: bob.uid, at: serverTimestamp(), more: 1 })).rejects.toThrow(denied);
    await expect(stranger.client.startParty(roomId)).rejects.toThrow(denied);
    await bob.client.startParty(roomId);
  });
});
