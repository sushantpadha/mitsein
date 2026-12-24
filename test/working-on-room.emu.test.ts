import { ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";
import type { RoomView } from "../src/view-model";

const lineOf = (v: RoomView, uid: string) => v.members.find((m) => m.uid === uid)!.workingOn;

describe("Working on", () => {
  it("a Member's line reaches the others, and clearing it removes it", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.setWorkingOn(roomId, "  thesis   chapter 2 ");
    await bob.see(roomId, (v) => lineOf(v, alice.uid) === "thesis chapter 2");
    await alice.client.setWorkingOn(roomId, " ");
    await bob.see(roomId, (v) => lineOf(v, alice.uid) === undefined);
  });

  it("nobody writes another Member's line, and a line over 40 characters is refused", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await expect(set(ref(bob.db, `rooms/${roomId}/members/${alice.uid}/workingOn`), "slacking")).rejects.toThrow(/permission/i);
    await expect(set(ref(alice.db, `rooms/${roomId}/members/${alice.uid}/workingOn`), "x".repeat(41))).rejects.toThrow(/permission/i);
    await expect(set(ref(alice.db, `rooms/${roomId}/members/${alice.uid}/workingOn`), "")).rejects.toThrow(/permission/i);
  });
});
