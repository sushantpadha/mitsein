import { describe, expect, it } from "vitest";
import { follower } from "../src/follow";
import { PANTRY_CAP } from "../src/garden/growth";
import { FISHING_SPOTS } from "../src/garden/layout";
import { signText } from "../src/garden/names";
import { roomView, type RoomView } from "../src/view-model";
import { advance, now, roomWith, type Person } from "./memory-people";
import { waitFor } from "./shared-people";

const MIN = 60_000;
const of = (v: RoomView, who: Person) => v.members.find((m) => m.uid === who.uid)!;
const look = (viewer: Person, roomId: string) => waitFor(viewer.client, roomId, (s) => roomView(s, viewer.uid, now()));

/** Two Online Members, both on a Break at the Pond. */
async function anglers(activity: "fish" | "couch" = "fish") {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  for (const p of people) await p.client.connect(roomId, "desktop").markActive();
  await alice.client.startBreak(roomId, activity);
  await bob.client.startBreak(roomId, activity);
  return { roomId, alice, bob };
}
/** How `viewer` sees `who` at the Pond. */
const seen = async (viewer: Person, roomId: string, who: Person) => of(await look(viewer, roomId), who);
const sign = (v: RoomView) => signText(v, (uid) => v.members.find((m) => m.uid === uid)?.name ?? "?");

describe("Two anglers", () => {
  it("stand at spots of their own out in the Garden, the same for both", async () => {
    const { roomId, alice, bob } = await anglers();
    for (const viewer of [alice, bob]) {
      const v = await look(viewer, roomId);
      const where = [alice, bob].map((p) => of(v, p).where);
      expect(where.map((w) => [w.scene, w.pose])).toEqual([["garden", "fish"], ["garden", "fish"]]);
      expect(where.map((w) => w.at)).toEqual(FISHING_SPOTS.slice(0, 2));
    }
  });

  it("see each other wait, bite and hold up the catch", async () => {
    const { roomId, alice, bob } = await anglers();
    for (const pose of ["wait", "bite", "idle"] as const) {
      await alice.client.setFishing(roomId, pose);
      expect((await seen(bob, roomId, alice)).fishing?.pose).toBe(pose);
    }
    await alice.client.landed(roomId, "pike", 82);
    expect((await seen(bob, roomId, alice)).fishing).toMatchObject({ pose: "catch", kind: "pike", size: 82 });
    expect((await seen(bob, roomId, bob)).fishing?.pose).toBe("idle");
  });

  it("are two, not one, when both cast off at once", async () => {
    const { roomId, alice, bob } = await anglers("couch");
    await Promise.all([alice.client.setBreakActivity(roomId, "fish"), bob.client.setBreakActivity(roomId, "fish")]);
    const v = await look(alice, roomId);
    expect(of(v, alice).where.at).not.toEqual(of(v, bob).where.at);
  });
});

describe("A dropped connection", () => {
  /** Bob got to the Pond first (spot 0), Alice second (spot 1), though Alice comes first in the Room. */
  async function bobThenAlice() {
    const { roomId, alice, bob } = await anglers("couch");
    await bob.client.setBreakActivity(roomId, "fish");
    await alice.client.setBreakActivity(roomId, "fish");
    return { roomId, alice, bob };
  }
  for (const dropped of ["alice", "bob"] as const)
    it(`of ${dropped}'s moves nobody still fishing, gone, back and casting again`, async () => {
      const { roomId, alice, bob } = await bobThenAlice();
      const [who, other] = dropped === "alice" ? [alice, bob] : [bob, alice];
      const at = async (viewer: Person, p: Person) => (await seen(viewer, roomId, p)).where.at;
      expect([await at(bob, bob), await at(bob, alice)]).toEqual(FISHING_SPOTS.slice(0, 2));
      const mine = await at(other, other);
      who.store.goOffline();
      expect((await seen(other, roomId, who)).fishing).toBeUndefined();
      expect(await at(other, other)).toEqual(mine);
      advance(1000);
      who.store.goOnline();
      expect(await at(other, other)).toEqual(mine);
      await who.client.setFishing(roomId, "wait");
      expect((await seen(other, roomId, who)).fishing?.pose).toBe("wait");
      expect(await at(other, other)).toEqual(mine);
      expect(await at(other, who)).not.toEqual(mine);
    });
});

describe("A catch", () => {
  it("can be kept, once, and both see it in the Pantry", async () => {
    const { roomId, alice, bob } = await anglers();
    await alice.client.landed(roomId, "pike", 82);
    expect((await look(bob, roomId)).pantry).toEqual([]);
    const id = alice.client.newItemId(roomId);
    expect(await Promise.all([alice.client.keepFish(roomId, id, "pike", 82), alice.client.keepFish(roomId, id, "pike", 82)])).toEqual(["kept", "kept"]);
    expect((await look(bob, roomId)).pantry).toMatchObject([{ id, kind: "pike", size: 82, by: alice.uid }]);
  });

  it("waits when the Pantry is full", async () => {
    const { roomId, alice } = await anglers();
    for (let i = 0; i < PANTRY_CAP; i++) await alice.client.keepFish(roomId, alice.client.newItemId(roomId), "carp", 40);
    expect(await alice.client.keepFish(roomId, alice.client.newItemId(roomId), "carp", 40)).toBe("full");
    expect((await look(alice, roomId)).pantry).toHaveLength(PANTRY_CAP);
  });

  it("is found the first time only once, and the biggest only goes up", async () => {
    const { roomId, alice, bob } = await anglers();
    expect((await look(alice, roomId)).biggest).toBeUndefined();
    expect(sign(await look(alice, roomId))).toBe("Nothing caught yet.");
    expect(await alice.client.landed(roomId, "pike", 60)).toEqual({ first: true, biggest: false });
    const first = (await look(bob, roomId)).found.pike;
    expect(first).toMatchObject({ by: alice.uid, size: 60, sizeBy: alice.uid });
    advance(MIN);
    expect(await bob.client.landed(roomId, "pike", 82)).toEqual({ first: false, biggest: true });
    expect(await alice.client.landed(roomId, "pike", 70)).toEqual({ first: false, biggest: false });
    const v = await look(alice, roomId);
    expect(v.found.pike).toMatchObject({ by: alice.uid, at: first.at, size: 82, sizeBy: bob.uid });
    expect(sign(v)).toBe("Biggest catch: Pike, 82 cm, by Bob");
  });

  it("is settled when two land the same kind at once", async () => {
    const { roomId, alice, bob } = await anglers();
    const got = await Promise.all([alice.client.landed(roomId, "carp", 40), bob.client.landed(roomId, "carp", 50)]);
    expect(got.filter((r) => r.first)).toHaveLength(1);
    expect((await look(alice, roomId)).found.carp).toMatchObject({ size: 50, sizeBy: bob.uid });
  });
});

describe("It ends", () => {
  async function fishing() {
    const room = await anglers();
    await room.alice.client.setFishing(room.roomId, "wait");
    return room;
  }
  const gone = async (roomId: string, viewer: Person, who: Person) => {
    const m = await seen(viewer, roomId, who);
    expect(m.fishing).toBeUndefined();
    expect(m.where.pose).not.toBe("fish");
  };

  it("when the Angler walks off", async () => {
    const { roomId, alice, bob } = await fishing();
    advance(1000);
    await alice.client.walkTo(roomId, { scene: "garden", x: 60, y: 110 });
    await gone(roomId, bob, alice);
  });

  it("when the Break runs out", async () => {
    const { roomId, alice, bob } = await fishing();
    advance(6 * MIN);
    await gone(roomId, bob, alice);
  });

  it("when the Break is stopped, and a later one starts with the line in", async () => {
    const { roomId, alice, bob } = await fishing();
    advance(1000);
    await alice.client.stopTimer(roomId);
    await gone(roomId, bob, alice);
    advance(1000);
    await alice.client.startBreak(roomId, "fish");
    expect((await seen(bob, roomId, alice)).fishing?.pose).toBe("idle");
  });

  it("when they leave the Room", async () => {
    const { roomId, alice, bob } = await fishing();
    await alice.client.leaveRoom(roomId);
    expect((await look(bob, roomId)).members.map((m) => m.uid)).toEqual([bob.uid]);
    expect(await bob.store.get(`rooms/${roomId}/fishing/${alice.uid}`)).toBeNull();
  });
});

describe("Follow", () => {
  it("fishes beside the one followed, at another spot", async () => {
    const { roomId, alice, bob } = await anglers("couch");
    await alice.client.setBreakActivity(roomId, "fish");
    const f = follower();
    const v = await look(bob, roomId);
    f.see(of(v, alice), null);
    let step = f.step(of(v, bob), of(v, alice));
    // Their Breaks are their own, so I join first.
    if (step && "join" in step) {
      await bob.client.joinBreak(roomId, step.join);
      const next = await look(bob, roomId);
      step = f.step(of(next, bob), of(next, alice));
    }
    if (step && "activity" in step) await bob.client.setBreakActivity(roomId, step.activity);
    const after = await look(alice, roomId);
    expect(of(after, bob).where.pose).toBe("fish");
    expect(of(after, bob).where.at).not.toEqual(of(after, alice).where.at);
  });
});
