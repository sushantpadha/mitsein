import { ref, serverTimestamp, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs } from "./people";

const denied = /permission/i;

describe("The Farm's rules", () => {
  it("let a Member show what they do with an animal, only as themselves", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.playWith(roomId, "cow-1", "pet");
    await alice.client.playWith(roomId, "cow-1", "play");
    const mine = `rooms/${roomId}/farmPlay/${alice.uid}`;
    const good = { animal: "cow-1", kind: "pet", at: serverTimestamp() };
    await expect(set(ref(bob.db, mine), good)).rejects.toThrow(denied);
    const mallory = await signInAs("mallory");
    await expect(set(ref(mallory.db, `rooms/${roomId}/farmPlay/${mallory.uid}`), good)).rejects.toThrow(denied);
    for (const bad of [{ ...good, animal: "dragon" }, { ...good, animal: 1 }, { ...good, kind: "ride" }, { ...good, at: 5 }, { animal: "cow-1", kind: "pet" }, { ...good, extra: 1 }, "pet"])
      await expect(set(ref(alice.db, mine), bad), JSON.stringify(bad)).rejects.toThrow(denied);
    // It leaves with them.
    await alice.client.leaveRoom(roomId);
    await bob.see(roomId, (v) => !v.farmPlay[alice.uid]);
  });
});
