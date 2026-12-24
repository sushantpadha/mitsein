// What only the in-memory store has: its clock, its refusal to stand in for the rules, and the Room client's
// raced writes, which it turns away through `expect`.
import { describe, expect, it } from "vitest";
import { memoryServer, NO_RULES } from "../src/memory-store";
import { serverTimestamp } from "../src/store";
import { advance, roomWith, signInAs } from "./memory-people";

const DAY = 24 * 60 * 60_000;

describe("In-memory store", () => {
  it("has a clock that can be set and moved on, which stamps the writes", async () => {
    const server = memoryServer();
    const store = server.connect();
    server.clock.set(1_000_000);
    await store.set("a", serverTimestamp());
    server.clock.advance(DAY);
    await store.set("b", serverTimestamp());
    expect((await store.get("a")) - 1_000_000).toBeLessThan(1000);
    expect((await store.get("b")) - (await store.get("a"))).toBeGreaterThanOrEqual(DAY);
    expect(store.now() - 1_000_000 - DAY).toBeLessThan(1000);
  });

  it("says so when a test asks it to check the security rules", async () => {
    const { people } = await roomWith("alice");
    expect(() => people[0].db).toThrow(NO_RULES);
    expect(() => people[0].store.expectDenied()).toThrow(NO_RULES);
  });
});

describe("Raced writes, in memory", () => {
  it("people joining at once take different Desks, and a fifth is told the Room is full", async () => {
    const alice = await signInAs("alice");
    const { roomId, joinKey } = await alice.client.createRoom("Race");
    const others = await Promise.all(["bob", "carol", "dave"].map(signInAs));
    await Promise.all(others.map((p) => p.client.joinRoom(joinKey)));
    const v = await alice.see(roomId, (v) => v.members.length === 4);
    expect(v.members.map((m) => m.name)).toHaveLength(4);
    const eve = await signInAs("eve");
    await expect(eve.client.joinRoom(joinKey)).rejects.toMatchObject({ code: "full" });
  });

  it("joining as the last Member leaves never brings back half a Room", async () => {
    const [alice, bob] = await Promise.all(["alice", "bob"].map(signInAs));
    const { roomId, joinKey } = await alice.client.createRoom("Race");
    await Promise.allSettled([bob.client.joinRoom(joinKey), alice.client.leaveRoom(roomId)]);
    const room = await alice.store.get(`rooms/${roomId}`);
    if (room) expect(room.meta.joinKey).toBe(joinKey);
  });

  it("an Action takes one Reaction, even from two devices at once", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const laptop = await signInAs("bob");
    await alice.client.sendAction(roomId, bob.uid, "hug");
    const [group] = (await bob.see(roomId, (v) => v.inbox.length === 1)).inbox;
    const both = await Promise.allSettled([bob.client.react(roomId, group.ids, "aww"), laptop.client.react(roomId, group.ids, "haha")]);
    expect(both.map((r) => r.status)).toEqual(["fulfilled", "rejected"]);
  });

  it("leaving, then closing the connection, leaves no trace of the Member", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const presence = bob.client.connect(roomId, "desktop");
    await alice.see(roomId, (v) => v.members.some((m) => m.uid === bob.uid && m.presence === "online"));
    await bob.client.leaveRoom(roomId);
    advance(1000);
    await presence.disconnect();
    await presence.markActive().catch(() => {});
    bob.store.goOffline();
    expect(await alice.store.get(`rooms/${roomId}/members/${bob.uid}`)).toBeNull();
    expect(await alice.store.get(`rooms/${roomId}/connections/${bob.uid}`)).toBeNull();
  });
});
