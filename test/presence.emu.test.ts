import { goOffline, ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";

describe("Presence", () => {
  it("a Member who opens the Room shows as Online on their device", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    bob.client.connect(roomId, "phone");
    const v = await alice.see(roomId, (v) => v.members.find((m) => m.uid === bob.uid)?.presence === "online");
    expect(v.members.find((m) => m.uid === bob.uid)?.device).toBe("phone");
  });

  it("a crashed client is cleaned up and shows as Offline", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    bob.client.connect(roomId, "desktop");
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && m.presence === "online"));
    goOffline(bob.db);
    const v = await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && m.presence === "offline"));
    expect(v.members.find((m) => m.uid === bob.uid)?.lastSeen).toBeTypeOf("number");
  });

  it("nobody can write another Member's presence or connections", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await expect(set(ref(bob.db, `rooms/${roomId}/members/${alice.uid}/manualAway`), true)).rejects.toThrow(/permission/i);
    await expect(
      set(ref(bob.db, `rooms/${roomId}/connections/${alice.uid}/fake`), { device: "phone", lastActive: Date.now() }),
    ).rejects.toThrow(/permission/i);
  });
});

describe("Mugs", () => {
  it("leaving right after opening leaves no connection behind", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    // Leave at a spread of moments, to land inside the connect handler's awaits.
    for (let ms = 0; ms < 40; ms += 2) {
      const presence = bob.client.connect(roomId, "desktop");
      await new Promise((r) => setTimeout(r, ms));
      await presence.disconnect();
    }
    await new Promise((r) => setTimeout(r, 500));
    const v = await alice.see(roomId, () => true);
    expect(v.members.find((m) => m.uid === bob.uid)?.presence).toBe("offline");
  });
});
