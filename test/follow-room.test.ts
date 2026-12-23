import { describe, expect, it } from "vitest";
import { advance, now, roomWith, type Person } from "./memory-people";
import { follower } from "../src/follow";
import { overlaps } from "../src/places";
import { roomView, type RoomView } from "../src/view-model";
import { waitFor } from "./shared-people";

const of = (v: RoomView, who: Person) => v.members.find((m) => m.uid === who.uid)!;
const look = (viewer: Person, roomId: string) => waitFor(viewer.client, roomId, (s) => roomView(s, viewer.uid, now()));

async function room(...names: string[]) {
  const { roomId, people } = await roomWith(...names);
  for (const p of people) await p.client.connect(roomId, "desktop").markActive();
  return { roomId, people };
}
type Follow = [me: Person, them: Person, f: ReturnType<typeof follower>];
const following = (me: Person, them: Person): Follow => [me, them, follower()];
/** Takes every Follow step there is, as the screen does, and returns how many writes each Follower made. */
async function settle(roomId: string, follows: Follow[]) {
  const writes = follows.map(() => 0);
  for (let round = 0; round < 8; round++) {
    let moved = false;
    for (const [i, [me, them, f]] of follows.entries()) {
      const v = await look(me, roomId);
      f.see(of(v, them), null);
      const step = f.step(of(v, me), of(v, them));
      if (!step) continue;
      advance(10);
      if ("join" in step) await me.client.joinBreak(roomId, step.join);
      else if ("walk" in step) await me.client.walkTo(roomId, step.walk);
      else if ("activity" in step) await me.client.setBreakActivity(roomId, step.activity);
      writes[i]++;
      moved = true;
    }
    if (!moved) return writes;
  }
  throw new Error(`Follow never settled: ${writes}`);
}
const tap = async (who: Person, roomId: string, x: number, y: number) => (advance(10), who.client.walkTo(roomId, { scene: "room", x, y }));
/** Both stand at Places, side by side. */
async function beside(roomId: string, a: Person, b: Person) {
  const v = await look(a, roomId), x = of(v, a).where, y = of(v, b).where;
  expect([x.placed, y.placed]).toEqual([true, true]);
  expect(overlaps(x.at, y.at)).toBe(false);
  expect(Math.hypot(x.at.x - y.at.x, x.at.y - y.at.y)).toBeLessThan(30);
}

describe("Follow", () => {
  it("stands beside them after every tap, one write each, and goes to the same thing", async () => {
    const { roomId, people: [alice, bob] } = await room("alice", "bob");
    await bob.client.startBreak(roomId);
    const ab = following(alice, bob);
    await settle(roomId, [ab]);
    for (const [x, y] of [[40, 80], [138, 90], [141, 90]]) {
      await tap(bob, roomId, x, y);
      expect(await settle(roomId, [ab])).toEqual([1]);
      await beside(roomId, alice, bob);
      // The one followed keeps the spot.
      expect(of(await look(bob, roomId), bob).where.at).toEqual({ x, y });
    }
    await bob.client.setBreakActivity(roomId, "desk");
    expect(await settle(roomId, [ab])).toEqual([1]);
    const mine = of(await look(alice, roomId), alice);
    expect(mine.where).toMatchObject({ pose: "desk", at: mine.spot.atDesk });
    await bob.client.setBreakActivity(roomId, "football");
    expect(await settle(roomId, [ab])).toEqual([1]);
    // Back to the floor, on the spot they used before.
    await tap(bob, roomId, 40, 90);
    expect(await settle(roomId, [ab])).toEqual([1]);
    await beside(roomId, alice, bob);
  });

  it("two following each other don't chase each other, whoever taps", async () => {
    const { roomId, people: [alice, bob] } = await room("alice", "bob");
    await alice.client.startBreak(roomId);
    await bob.client.joinBreak(roomId, alice.uid);
    const both = [following(alice, bob), following(bob, alice)];
    await settle(roomId, both);
    await tap(alice, roomId, 40, 90);
    expect(await settle(roomId, both)).toEqual([0, 1]);
    await beside(roomId, alice, bob);
    await tap(bob, roomId, 120, 96);
    expect(await settle(roomId, both)).toEqual([1, 0]);
    await beside(roomId, alice, bob);
    // Both at once: the newer tap wins.
    await tap(alice, roomId, 30, 80);
    await tap(bob, roomId, 130, 80);
    expect(await settle(roomId, both)).toEqual([1, 0]);
    await beside(roomId, alice, bob);
  });

  it("goes down a chain", async () => {
    const { roomId, people: [alice, bob, cara] } = await room("alice", "bob", "cara");
    await alice.client.startBreak(roomId);
    const chain = [following(cara, bob), following(bob, alice)];
    await settle(roomId, chain);
    await tap(alice, roomId, 60, 92);
    expect(await settle(roomId, chain)).toEqual([1, 1]);
    await beside(roomId, alice, bob);
    const v = await look(alice, roomId);
    for (const [a, b] of [[alice, bob], [alice, cara], [bob, cara]]) expect(overlaps(of(v, a).where.at, of(v, b).where.at)).toBe(false);
  });

  it("starting to follow goes to where they already stand, and my own pick holds until they change", async () => {
    const { roomId, people: [alice, bob] } = await room("alice", "bob");
    await bob.client.startBreak(roomId);
    await alice.client.joinBreak(roomId, bob.uid);
    await tap(bob, roomId, 40, 90);
    await tap(alice, roomId, 120, 96);
    const ab = following(alice, bob);
    expect(await settle(roomId, [ab])).toEqual([1]);
    await beside(roomId, alice, bob);
    await alice.client.setBreakActivity(roomId, "couch");
    expect(await settle(roomId, [ab])).toEqual([0]);
  });

  it("my own pick holds while the one I follow goes Away and comes back to the same spot", async () => {
    const { roomId, people: [alice, bob] } = await room("alice", "bob");
    await bob.client.startBreak(roomId);
    const ab = following(alice, bob);
    await settle(roomId, [ab]);
    await tap(bob, roomId, 40, 80);
    expect(await settle(roomId, [ab])).toEqual([1]);
    await alice.client.setBreakActivity(roomId, "couch");
    for (const away of [true, false]) {
      await bob.client.setManualAway(roomId, away);
      expect(await settle(roomId, [ab])).toEqual([0]);
      expect(of(await look(bob, roomId), bob).where.placed).toBe(false);
    }
    await tap(bob, roomId, 138, 90);
    expect(await settle(roomId, [ab])).toEqual([1]);
  });

  it("does nothing with no timer, and doesn't send someone appearing Away", async () => {
    const { roomId, people: [alice, bob] } = await room("alice", "bob");
    const ab = following(alice, bob);
    await tap(bob, roomId, 40, 90);
    expect(await settle(roomId, [ab])).toEqual([0]);
    await bob.client.startBreak(roomId);
    await alice.client.joinBreak(roomId, bob.uid);
    await alice.client.setManualAway(roomId, true);
    await tap(bob, roomId, 120, 96);
    // Only the Activity: no Place for someone who is Away.
    expect(await settle(roomId, [ab])).toEqual([1]);
    expect(of(await look(bob, roomId), alice).where.placed).toBe(false);
  });
});
