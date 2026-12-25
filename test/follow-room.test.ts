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
      if ("join" in step) await me.client.joinBreak(roomId, step.join, step.at);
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

const MIN = 60_000;
const timerOf = (who: Person, roomId: string) => who.store.get(`rooms/${roomId}/timers/${who.uid}`);
const add = async (who: Person, roomId: string) => (advance(10), who.client.addBreakTime(roomId, "pool"));
const activity = async (who: Person, roomId: string) => of(await look(who, roomId), who).activity;
/** Alice hosts, Bob joins, both at Pool and in step. `mutual` has them follow each other, `first` taking the first step. */
async function atPool(mutual: boolean, first: "alice" | "bob" = "alice") {
  const { roomId, people: [alice, bob] } = await room("alice", "bob");
  await alice.client.startBreak(roomId, "pool");
  await bob.client.joinBreak(roomId, alice.uid, "pool");
  const ab = following(alice, bob), ba = following(bob, alice);
  // One-way: Bob, who joined, follows Alice.
  const follows = !mutual ? [ba] : first === "alice" ? [ab, ba] : [ba, ab];
  await settle(roomId, follows);
  return { roomId, alice, bob, follows, still: follows.map(() => 0) };
}

describe("Follow and \"Add 5 minutes\"", () => {
  for (const first of ["alice", "bob"] as const)
    for (const presser of ["alice", "bob"] as const)
      it(`two following each other: ${presser} adds time, ${first} looks first, and only ${presser}'s timer moves`, async () => {
        const t = await atPool(true, first);
        const [me, other] = presser === "alice" ? [t.alice, t.bob] : [t.bob, t.alice];
        const [mine, theirs] = [await timerOf(me, t.roomId), await timerOf(other, t.roomId)];
        await add(me, t.roomId);
        expect(await settle(t.roomId, t.follows)).toEqual(t.still);
        expect((await timerOf(me, t.roomId)).endsAt).toBe(mine.endsAt + 5 * MIN);
        expect(await timerOf(other, t.roomId)).toEqual(theirs);
        expect([await activity(t.alice, t.roomId), await activity(t.bob, t.roomId)]).toEqual(["pool", "pool"]);
      });

  it("two following each other both add time, and each gets their own 5 minutes", async () => {
    const t = await atPool(true);
    const before = (await timerOf(t.alice, t.roomId)).endsAt;
    for (const who of [t.alice, t.bob]) {
      await add(who, t.roomId);
      expect(await settle(t.roomId, t.follows)).toEqual(t.still);
    }
    for (const who of [t.alice, t.bob]) {
      expect((await timerOf(who, t.roomId)).endsAt).toBe(before + 5 * MIN);
      expect(await activity(who, t.roomId)).toBe("pool");
    }
  });

  it("a follower's added time stays when the one they follow picks something else", async () => {
    const t = await atPool(false);
    await add(t.bob, t.roomId);
    const end = (await timerOf(t.bob, t.roomId)).endsAt;
    await t.alice.client.setBreakActivity(t.roomId, "tower");
    expect(await settle(t.roomId, t.follows)).toEqual([1]);
    expect(await timerOf(t.bob, t.roomId)).toMatchObject({ endsAt: end, activity: "tower" });
  });

  it("time added by the one followed stays theirs, also after they pick something else", async () => {
    const t = await atPool(false);
    const mine = await timerOf(t.bob, t.roomId);
    await add(t.alice, t.roomId);
    expect(await settle(t.roomId, t.follows)).toEqual([0]);
    await t.alice.client.setBreakActivity(t.roomId, "tower");
    expect(await settle(t.roomId, t.follows)).toEqual([1]);
    expect(await timerOf(t.bob, t.roomId)).toMatchObject({ endsAt: mine.endsAt, activity: "tower" });
  });

  it("once both Breaks ran out, one adding time puts only them back on a Break", async () => {
    const t = await atPool(true);
    advance(6 * MIN);
    await settle(t.roomId, t.follows);
    const theirs = await timerOf(t.bob, t.roomId);
    await add(t.alice, t.roomId);
    expect(await settle(t.roomId, t.follows)).toEqual(t.still);
    expect(await timerOf(t.bob, t.roomId)).toEqual(theirs);
    // Bob's own press then: each on their own added time.
    const hers = await timerOf(t.alice, t.roomId);
    await add(t.bob, t.roomId);
    expect(await settle(t.roomId, t.follows)).toEqual(t.still);
    expect(await timerOf(t.alice, t.roomId)).toEqual(hers);
  });

  it("a follower whose Break ran out joins again when the one followed picks something else", async () => {
    const t = await atPool(false);
    await add(t.alice, t.roomId);
    await settle(t.roomId, t.follows);
    advance(6 * MIN);
    await t.alice.client.setBreakActivity(t.roomId, "tower");
    await settle(t.roomId, t.follows);
    expect(await timerOf(t.bob, t.roomId)).toMatchObject({ endsAt: (await timerOf(t.alice, t.roomId)).endsAt, activity: "tower" });
  });

  it("changing the Break length is not a new Break to whoever follows", async () => {
    const t = await atPool(false);
    await t.bob.client.setBreakActivity(t.roomId, "couch");
    await t.alice.client.setTimerLengths(t.roomId, 25, 10);
    expect(await settle(t.roomId, t.follows)).toEqual([0]);
  });

  it("joins a new Break at the same game in one write, so the game never closes", async () => {
    const t = await atPool(false);
    advance(10);
    await t.alice.client.startBreak(t.roomId, "pool");
    expect(await settle(t.roomId, t.follows)).toEqual([1]);
    expect(await timerOf(t.bob, t.roomId)).toMatchObject({ activity: "pool", joinedBreakOf: t.alice.uid, endsAt: (await timerOf(t.alice, t.roomId)).endsAt });
  });
});
