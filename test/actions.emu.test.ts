import { push, ref, serverTimestamp, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs } from "./people";
import type { RoomView } from "../src/view-model";

const mine = (v: RoomView) => v.members.find((m) => m.isMe)!;

describe("Actions", () => {
  it("an Action reaches its receiver, and everyone sees it over the receiver", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.sendAction(roomId, bob.uid, "hug");
    const v = await bob.see(roomId, (v) => v.inbox.length === 1);
    expect(v.inbox[0]).toMatchObject({ from: alice.uid, fromName: "Alice", kind: "hug", count: 1 });
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && m.pending.some((p) => p.kind === "hug" && p.count === 1)));
    const seen = await alice.see(roomId, (v) => v.events.length === 1);
    expect(seen.events[0]).toMatchObject({ type: "action", from: alice.uid, to: bob.uid, kind: "hug" });
  });

  it("an Action with a forged sender is rejected, as is one to a non-Member", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const eve = await signInAs("eve");
    const forged = { type: "action", from: alice.uid, to: bob.uid, kind: "kiss", at: serverTimestamp() };
    await expect(push(ref(bob.db, `rooms/${roomId}/events`), { ...forged, to: alice.uid })).rejects.toThrow(/permission/i);
    await expect(push(ref(alice.db, `rooms/${roomId}/events`), { ...forged, to: eve.uid })).rejects.toThrow(/permission/i);
  });
});

describe("Reactions", () => {
  it("a Reaction resolves the Action and flies back to the sender", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.sendAction(roomId, bob.uid, "smile");
    const [group] = (await bob.see(roomId, (v) => v.inbox.length === 1)).inbox;
    await bob.client.react(roomId, group.ids, "aww");
    await bob.see(roomId, (v) => v.inbox.length === 0 && mine(v).pending.length === 0);
    const v = await alice.see(roomId, (v) => v.events.some((e) => e.type === "reaction"));
    expect(v.events.find((e) => e.type === "reaction")).toMatchObject({ from: bob.uid, to: alice.uid, kind: "aww", replyTo: group.ids[0] });
  });

  it("an Action takes only one Reaction", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.sendAction(roomId, bob.uid, "kiss");
    const [group] = (await bob.see(roomId, (v) => v.inbox.length === 1)).inbox;
    await bob.client.react(roomId, group.ids, "thanks");
    await expect(bob.client.react(roomId, group.ids, "haha")).rejects.toThrow();
  });

  it("only the receiver can react to an Action", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "carol");
    const [alice, bob, carol] = people;
    await alice.client.sendAction(roomId, bob.uid, "kiss");
    const [group] = (await bob.see(roomId, (v) => v.inbox.length === 1)).inbox;
    await expect(carol.client.react(roomId, group.ids, "haha")).rejects.toThrow();
    const forged = { type: "reaction", from: carol.uid, to: alice.uid, kind: "haha", at: serverTimestamp(), replyTo: group.ids[0] };
    await expect(set(ref(carol.db, `rooms/${roomId}/events/${group.ids[0]}_r`), forged)).rejects.toThrow(/permission/i);
  });
});

describe("Inbox", () => {
  it("dismissing clears it on every device without reacting", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const bobLaptop = await signInAs("bob");
    await alice.client.sendAction(roomId, bob.uid, "heart");
    await bobLaptop.see(roomId, (v) => v.inbox.length === 1);
    await bob.client.dismissInbox(roomId);
    const v = await bobLaptop.see(roomId, (v) => v.inbox.length === 0);
    expect(v.events.some((e) => e.type === "reaction")).toBe(false);
    // Anything new after dismissing shows up again.
    await alice.client.sendAction(roomId, bob.uid, "kiss");
    await bobLaptop.see(roomId, (v) => v.inbox.length === 1 && v.inbox[0].kind === "kiss");
  });
});

describe("Review fixes", () => {
  it("an Action can't squat on the key reserved for another Action's Reaction", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "carol");
    const [alice, bob, carol] = people;
    await alice.client.sendAction(roomId, bob.uid, "hug");
    const [group] = (await bob.see(roomId, (v) => v.inbox.length === 1)).inbox;
    const squat = { type: "action", from: carol.uid, to: alice.uid, kind: "smile", at: serverTimestamp() };
    await expect(set(ref(carol.db, `rooms/${roomId}/events/${group.ids[0]}_r`), squat)).rejects.toThrow(/permission/i);
  });

  it("a Room's creator can't plant anyone else's state in it", async () => {
    const alice = await signInAs("alice");
    const bob = await signInAs("bob");
    const roomId = `planted-${Math.random().toString(36).slice(2)}`;
    const room = (extra: object) => ({
      meta: { name: "Trap", createdAt: serverTimestamp(), joinKey: "trapkey123" },
      desks: { 0: alice.uid },
      members: { [alice.uid]: { desk: "0", joinedAt: serverTimestamp() } },
      ...extra,
    });
    for (const extra of [
      { timers: { [bob.uid]: { phase: "none", focusMin: 25, breakMin: 5 } } },
      { mugs: { [bob.uid]: { refilledAt: serverTimestamp() } } },
      { connections: { [bob.uid]: { c1: { device: "phone", lastActive: serverTimestamp() } } } },
      { events: { e1: { type: "action", from: bob.uid, to: alice.uid, kind: "hug", at: serverTimestamp() } } },
    ]) {
      await expect(set(ref(alice.db, `rooms/${roomId}`), room(extra))).rejects.toThrow(/permission/i);
    }
  });

  it("an Action whose push key happens to end in _r is still accepted", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const key = push(ref(alice.db, `rooms/${roomId}/events`)).key!.slice(0, 18) + "_r";
    await set(ref(alice.db, `rooms/${roomId}/events/${key}`), { type: "action", from: alice.uid, to: bob.uid, kind: "smile", at: serverTimestamp() });
    await bob.see(roomId, (v) => v.inbox.length === 1);
  });
});
