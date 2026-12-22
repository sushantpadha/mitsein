import { describe, expect, it } from "vitest";
import { now, roomWith } from "./memory-people";
import type { RoomView } from "../src/view-model";

const DAY = 24 * 60 * 60_000;
const mine = (v: RoomView) => v.members.find((m) => m.isMe)!;
const inboxTotal = (v: RoomView) => v.inbox.reduce((n, g) => n + g.count, 0);

describe("Actions", () => {
  it("repeated Actions stack", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    for (let i = 0; i < 3; i++) await alice.client.sendAction(roomId, bob.uid, "heart");
    const v = await bob.see(roomId, (v) => inboxTotal(v) === 3);
    expect(v.inbox).toHaveLength(1);
    expect(mine(v).pending).toEqual([expect.objectContaining({ kind: "heart", count: 3 })]);
  });

  it("nobody can send an Action to themselves", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    await expect(people[0].client.sendAction(roomId, people[0].uid, "smile")).rejects.toThrow();
  });

  it("a marshmallow floats in the receiver's Mug until they Refill", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.sendAction(roomId, bob.uid, "marshmallow");
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && m.mug.marshmallow));
    await bob.client.refill(roomId);
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && !m.mug.marshmallow));
  });
});

describe("Reactions", () => {
  it("return-it sends the same Action back", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.sendAction(roomId, bob.uid, "hug");
    const [group] = (await bob.see(roomId, (v) => v.inbox.length === 1)).inbox;
    await bob.client.react(roomId, group.ids, "return-it");
    const v = await alice.see(roomId, (v) => v.inbox.length === 1);
    expect(v.inbox[0]).toMatchObject({ from: bob.uid, kind: "hug", count: 1 });
  });
});

describe("Inbox", () => {
  it("groups unreacted Actions by sender and kind, newest group first", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "carol");
    const [alice, bob, carol] = people;
    await alice.client.sendAction(roomId, bob.uid, "heart");
    await alice.client.sendAction(roomId, bob.uid, "hug");
    await alice.client.sendAction(roomId, bob.uid, "heart");
    await carol.client.sendAction(roomId, bob.uid, "heart");
    const v = await bob.see(roomId, (v) => inboxTotal(v) === 4);
    expect(v.inbox.map((g) => [g.fromName, g.kind, g.count])).toEqual([
      ["Carol", "heart", 1],
      ["Alice", "heart", 2],
      ["Alice", "hug", 1],
    ]);
  });

  it("the 26th Action of one sender and kind starts a new Bundle, in the Inbox and the pending bubble", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    for (let i = 0; i < 26; i++) await alice.client.sendAction(roomId, bob.uid, "drink-water");
    const v = await bob.see(roomId, (v) => inboxTotal(v) === 26);
    expect(v.inbox.map((b) => b.count)).toEqual([1, 25]);
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && m.pending.map((p) => p.count).join() === "1,25"));
  });

  it("a Reaction to a Bundle clears only that Bundle", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    for (let i = 0; i < 26; i++) await alice.client.sendAction(roomId, bob.uid, "heart");
    const [newer] = (await bob.see(roomId, (v) => inboxTotal(v) === 26)).inbox;
    await bob.client.react(roomId, newer.ids, "thanks");
    const v = await bob.see(roomId, (v) => inboxTotal(v) === 25);
    expect(v.inbox.map((b) => [b.kind, b.count])).toEqual([["heart", 25]]);
    expect(mine(v).pending.map((p) => p.count)).toEqual([25]);
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && m.pending.map((p) => p.count).join() === "25"));
  });

  it("drops Actions older than 7 days", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.sendAction(roomId, bob.uid, "smile");
    await bob.see(roomId, (v) => v.inbox.length === 1);
    await bob.see(roomId, (v) => v.events.length === 1 && v.inbox.length === 0, () => now() + 7 * DAY + 1000);
  });

  it("reacting to everything at once clears it", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "carol");
    const [alice, bob, carol] = people;
    await alice.client.sendAction(roomId, bob.uid, "heart");
    await carol.client.sendAction(roomId, bob.uid, "smile");
    const v = await bob.see(roomId, (v) => v.inbox.length === 2);
    await bob.client.react(roomId, v.inbox.flatMap((g) => g.ids), "thanks");
    await bob.see(roomId, (v) => v.inbox.length === 0);
    await carol.see(roomId, (v) => v.events.some((e) => e.type === "reaction" && e.to === carol.uid));
  });
});

describe("Review fixes", () => {
  it("Actions from someone who has left drop out of the Inbox", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "carol");
    const [, bob, carol] = people;
    await carol.client.sendAction(roomId, bob.uid, "heart");
    await bob.see(roomId, (v) => v.inbox.length === 1);
    await carol.client.leaveRoom(roomId);
    await bob.see(roomId, (v) => v.members.length === 2 && v.inbox.length === 0);
  });
});
