import { goOffline, ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs } from "./people";

const MIN = 60_000;

describe("Presence", () => {
  it("a Member who opens the Room shows as Online on their device", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    bob.client.connect(roomId, "phone");
    const v = await alice.see(roomId, (v) => v.members.find((m) => m.uid === bob.uid)?.presence === "online");
    expect(v.members.find((m) => m.uid === bob.uid)?.device).toBe("phone");
  });

  it("a Member who never opened the Room, or closed it, shows as Offline with when they were last here", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const bobOf = (v: { members: { uid: string }[] }) => v.members.find((m) => m.uid === bob.uid) as any;
    await alice.see(roomId, (v) => bobOf(v).presence === "offline");
    const presence = bob.client.connect(roomId, "desktop");
    await alice.see(roomId, (v) => bobOf(v).presence === "online");
    const before = Date.now();
    await presence.disconnect();
    const v = await alice.see(roomId, (v) => bobOf(v).presence === "offline");
    expect(bobOf(v).lastSeen).toBeGreaterThanOrEqual(before - 1000);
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

  it("a Member can set themselves Away by hand, and back", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    bob.client.connect(roomId, "desktop");
    await bob.client.setManualAway(roomId, true);
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && m.presence === "away"));
    await bob.client.setManualAway(roomId, false);
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && m.presence === "online"));
  });

  it("a Member inactive on every connection for over 5 minutes shows as Away", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    bob.client.connect(roomId, "desktop");
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && m.presence === "online"));
    const later = () => Date.now() + 5 * MIN + 2000;
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && m.presence === "away"), later);
  });

  it("with a phone and a desktop connected, the most recently active device is shown", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bobPhone] = people;
    const bobLaptop = await signInAs("bob");
    const phone = bobPhone.client.connect(roomId, "phone");
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bobPhone.uid && m.device === "phone"));
    await new Promise((r) => setTimeout(r, 20));
    bobLaptop.client.connect(roomId, "desktop");
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bobPhone.uid && m.device === "desktop"));
    await new Promise((r) => setTimeout(r, 20));
    await phone.markActive();
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bobPhone.uid && m.device === "phone"));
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
  it("a Mug starts full, drains over 60 minutes and Refill fills it back up", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const bobMug = (now: () => number, check: (level: number) => boolean) =>
      alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && check(m.mug.level)), now);
    await bobMug(() => Date.now(), (l) => l > 0.99);
    await bobMug(() => Date.now() + 30 * MIN, (l) => Math.abs(l - 0.5) < 0.01);
    await bobMug(() => Date.now() + 61 * MIN, (l) => l === 0);

    const t = Date.now();
    await new Promise((r) => setTimeout(r, 50));
    await bob.client.refill(roomId);
    // Viewed from 30 minutes after the start: Bob's refilled Mug is fuller than half.
    await bobMug(() => t + 30 * MIN, (l) => l > 0.5);
  });

  it("an Offline Member's Mug is cold; an Online one's is not", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && m.mug.cold));
    bob.client.connect(roomId, "desktop");
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && !m.mug.cold));
  });

  it("nobody can Refill another Member's Mug", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await expect(set(ref(bob.db, `rooms/${roomId}/mugs/${alice.uid}/refilledAt`), Date.now())).rejects.toThrow(/permission/i);
  });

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
