import { ref, serverTimestamp, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";
import { radioFor } from "../src/radio";

describe("Radio", () => {
  it("a track picked on a Radio Break is what everyone on that Break hears", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startBreak(roomId);
    await bob.see(roomId, (v) => v.invitations.length === 1);
    await bob.client.joinBreak(roomId, alice.uid);
    await alice.client.setBreakActivity(roomId, "radio");
    await bob.client.setBreakActivity(roomId, "radio");
    await alice.client.setRadio(roomId, 3);
    const v = await bob.see(roomId, (v) => v.radio?.track === 3);
    const me = v.members.find((m) => m.uid === bob.uid)!;
    expect(radioFor(me, v.radio)?.track).toBe(3);
  });

  it("only a listener on a Break can pick, for their own Break, and only a real track", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await expect(alice.client.setRadio(roomId, 1)).rejects.toThrow();
    await alice.client.startBreak(roomId);
    const v = await alice.see(roomId, (v) => v.members[0].timer.phase === "break");
    const endsAt = v.members.find((m) => m.uid === alice.uid)!.timer.endsAt!;
    const radio = ref(alice.db, `rooms/${roomId}/radio`);
    // On a Break, but on the Couch.
    await expect(set(radio, { track: 1, by: alice.uid, at: serverTimestamp(), endsAt })).rejects.toThrow(/permission/i);
    await alice.client.setBreakActivity(roomId, "radio");
    await expect(set(radio, { track: 5, by: alice.uid, at: serverTimestamp(), endsAt })).rejects.toThrow(/permission/i);
    await expect(set(radio, { track: 1, by: alice.uid, at: serverTimestamp(), endsAt: endsAt + 1 })).rejects.toThrow(/permission/i);
    await expect(set(ref(bob.db, `rooms/${roomId}/radio`), { track: 1, by: alice.uid, at: serverTimestamp(), endsAt })).rejects.toThrow(/permission/i);
    await set(radio, { track: 1, by: alice.uid, at: serverTimestamp(), endsAt });
  });
});
