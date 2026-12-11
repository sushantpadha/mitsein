import { push, ref, serverTimestamp, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, type Person } from "./people";

/** Opens a connection for `p` and waits until `other` sees them not Offline. */
async function online(roomId: string, p: Person, other: Person) {
  p.client.connect(roomId, "desktop");
  await other.see(roomId, (v) => v.members.some((m) => m.uid === p.uid && m.presence !== "offline"));
}

describe("Physical Actions", () => {
  it("a Hug lands in the receiver's Inbox as one line per sender and kind, with a count", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await online(roomId, bob, alice);
    await alice.client.sendPhysical(roomId, bob.uid, "hug");
    await alice.client.sendPhysical(roomId, bob.uid, "hug");
    await alice.client.sendPhysical(roomId, bob.uid, "kiss");
    const v = await bob.see(roomId, (v) => v.physical.reduce((n, l) => n + l.count, 0) === 3);
    expect(v.physical.map((l) => [l.fromName, l.kind, l.count])).toEqual([
      ["Alice", "kiss", 1],
      ["Alice", "hug", 2],
    ]);
    // Physical Actions aren't Virtual ones: no Bundle, no bubble.
    expect(v.inbox).toEqual([]);
    expect(v.events.filter((e) => e.type === "physical")).toHaveLength(3);
  });

  it("is refused while the receiver is Offline", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await expect(alice.client.sendPhysical(roomId, bob.uid, "kiss")).rejects.toThrow(/permission/i);
  });

  it("checks kind against the Physical list, and takes no replyTo", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await online(roomId, bob, alice);
    const event = { type: "physical", from: alice.uid, to: bob.uid, kind: "hug", at: serverTimestamp() };
    const events = ref(alice.db, `rooms/${roomId}/events`);
    await expect(push(events, { ...event, kind: "smile" })).rejects.toThrow(/permission/i);
    await expect(push(events, { ...event, replyTo: "x" })).rejects.toThrow(/permission/i);
    await push(events, event);
  });

  it("can't be Reacted to", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await online(roomId, bob, alice);
    await alice.client.sendPhysical(roomId, bob.uid, "hug");
    const id = (await bob.see(roomId, (v) => v.events.length === 1)).events[0].id;
    await expect(bob.client.react(roomId, [id], "thanks")).rejects.toThrow();
    const forged = { type: "reaction", from: bob.uid, to: alice.uid, kind: "thanks", at: serverTimestamp(), replyTo: id };
    await expect(set(ref(bob.db, `rooms/${roomId}/events/${id}_r`), forged)).rejects.toThrow(/permission/i);
  });

  it("Dismiss clears them with everything else", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await online(roomId, bob, alice);
    await alice.client.sendPhysical(roomId, bob.uid, "kiss");
    await bob.see(roomId, (v) => v.physical.length === 1);
    await bob.client.dismissInbox(roomId);
    await bob.see(roomId, (v) => v.physical.length === 0);
  });
});
