import { ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";

const denied = /permission_denied/i;

describe("Jam link", () => {
  it("is absent on a Room that never set one", async () => {
    const { roomId, people } = await roomWith("alice");
    const v = await people[0].see(roomId, (v) => v.members.length === 1);
    expect(v.jamLink).toBeUndefined();
  });

  it("any Member can set it, change it and clear it, and the others see that", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.setJamLink(roomId, "https://example.com/jam/1");
    expect((await bob.see(roomId, (v) => v.jamLink === "https://example.com/jam/1")).jamLink).toBe("https://example.com/jam/1");
    await bob.client.setJamLink(roomId, "https://example.com/jam/2");
    await alice.see(roomId, (v) => v.jamLink === "https://example.com/jam/2");
    await bob.client.setJamLink(roomId, null);
    expect((await alice.see(roomId, (v) => v.jamLink === undefined)).jamLink).toBeUndefined();
  });

  it("accepts https only", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    for (const bad of ["http://example.com", "javascript:alert(1)", "ftp://example.com", "example.com", "https://", "https://a b", 42, "https://" + "a".repeat(500)])
      await expect(set(ref(alice.db, `rooms/${roomId}/meta/jamLink`), bad)).rejects.toThrow(denied);
  });

  it("cannot be set by someone outside the Room", async () => {
    const { roomId } = await roomWith("alice");
    const { signInAs } = await import("./people");
    const eve = await signInAs("eve");
    await expect(set(ref(eve.db, `rooms/${roomId}/meta/jamLink`), "https://example.com")).rejects.toThrow(denied);
  });
});
