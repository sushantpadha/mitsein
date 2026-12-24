import { describe, expect, it } from "vitest";
import { advance, now, roomWith, signInAs } from "./memory-people";

const MIN = 60_000;

describe("Presence", () => {
  it("a Member who never opened the Room, or closed it, shows as Offline with when they were last here", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const bobOf = (v: { members: { uid: string }[] }) => v.members.find((m) => m.uid === bob.uid) as any;
    await alice.see(roomId, (v) => bobOf(v).presence === "offline");
    const presence = bob.client.connect(roomId, "desktop");
    await alice.see(roomId, (v) => bobOf(v).presence === "online");
    const before = now();
    await presence.disconnect();
    const v = await alice.see(roomId, (v) => bobOf(v).presence === "offline");
    expect(bobOf(v).lastSeen).toBeGreaterThanOrEqual(before - 1000);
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
    const later = () => now() + 5 * MIN + 2000;
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && m.presence === "away"), later);
  });

  it("with a phone and a desktop connected, the most recently active device is shown", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bobPhone] = people;
    const bobLaptop = await signInAs("bob");
    const phone = bobPhone.client.connect(roomId, "phone");
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bobPhone.uid && m.device === "phone"));
    advance(20);
    bobLaptop.client.connect(roomId, "desktop");
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bobPhone.uid && m.device === "desktop"));
    advance(20);
    await phone.markActive();
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bobPhone.uid && m.device === "phone"));
  });
});

describe("Mugs", () => {
  it("an Offline Member's Mug is cooled; an Online one's is not", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && m.mug.cooled));
    bob.client.connect(roomId, "desktop");
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && !m.mug.cooled));
  });
});
