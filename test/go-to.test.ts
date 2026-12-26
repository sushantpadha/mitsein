import { describe, expect, it } from "vitest";
import { advance, now, roomWith, type Person } from "./memory-people";
import { thingUser } from "../src/use-things";
import { useClient } from "../src/client";
import { followStep } from "../src/follow";
import { roomView, type RoomView } from "../src/view-model";
import { waitFor } from "./shared-people";

const of = (v: RoomView, who: Person) => v.members.find((m) => m.uid === who.uid)!;

async function two() {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  for (const p of people) await p.client.connect(roomId, "desktop").markActive();
  return { roomId, alice, bob };
}
/** `who` as `viewer` sees them; with `activity`, once they're at it, as using a thing doesn't say when its write is in. */
const seen = async (viewer: Person, roomId: string, who: Person, activity?: string) =>
  of(await waitFor(viewer.client, roomId, (s) => ((v) => (activity && of(v, who).activity !== activity ? undefined : v))(roomView(s, viewer.uid, now()))), who);

/** `who` using things, with what the screen would do (bubbles, trips) only noted. */
async function using(who: Person, roomId: string) {
  useClient(who.client);
  const did: string[] = [];
  let take = () => {};
  let view: RoomView | null = null;
  const look = async () => (view = await waitFor(who.client, roomId, (s) => roomView(s, who.uid, now())));
  await look();
  const user = thingUser({
    roomId,
    view: () => view,
    offer: (t, start) => (did.push(`offer ${t.label}`), (take = start)),
    refill: { mug: () => did.push("mug"), bottle: () => did.push("bottle") },
    radio: () => did.push("radio"),
    arcade: () => did.push("arcade"),
    kick: () => did.push("kick"),
    onuse: () => {},
  });
  return { did, take: () => take(), use: async (id: Parameters<typeof user.use>[0]) => (await look(), user.use(id), await look()) };
}

describe("Using things", () => {
  it("taking up the Football takes one tap and the next one kicks, with nothing popping up between", async () => {
    const { roomId, alice } = await two();
    await alice.client.startBreak(roomId);
    const a = await using(alice, roomId);
    await a.use("football");
    expect(a.did).toEqual([]);
    expect((await seen(alice, roomId, alice, "football")).activity).toBe("football");
    await a.use("football");
    expect(a.did).toEqual(["kick"]);
  });

  it("each Break Activity is seen by the other Member", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.startBreak(roomId);
    for (const [activity, pose] of [["football", "play"], ["desk", "desk"], ["radio", "couch"], ["arcade", "stand"], ["stand", "stand"], ["couch", "couch"]] as const) {
      await alice.client.setBreakActivity(roomId, activity);
      expect(await seen(bob, roomId, alice), activity).toMatchObject({ activity, where: { pose, placed: false } });
    }
    await alice.client.setBreakActivity(roomId, "desk");
    const m = await seen(bob, roomId, alice);
    expect(m.where.at).toEqual(m.spot.atDesk);
  });

  it("a Break can start at a thing, else starts on the Couch", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.startBreak(roomId, "football");
    expect(await seen(bob, roomId, alice)).toMatchObject({ activity: "football", where: { pose: "play" } });
    await alice.client.startBreak(roomId);
    expect(await seen(bob, roomId, alice)).toMatchObject({ activity: "couch", where: { pose: "couch" } });
  });

  it("a Follower sits at their own Desk when the one they follow does", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.startBreak(roomId);
    await alice.client.setBreakActivity(roomId, "desk");
    await bob.client.joinBreak(roomId, alice.uid);
    const step = followStep(await seen(bob, roomId, bob), await seen(bob, roomId, alice));
    expect(step).toEqual({ activity: "desk" });
  });

  it("the Desk with no timer forgets my Place", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.walkTo(roomId, { scene: "room", x: 40, y: 80 });
    const a = await using(alice, roomId);
    await a.use("desk");
    expect(await seen(bob, roomId, alice)).toMatchObject({ where: { pose: "desk", placed: false } });
    expect(await alice.store.get(`rooms/${roomId}/places/${alice.uid}`)).toBeNull();
    expect(a.did).toEqual([]);
  });

  it("taking the offer starts the Break at that thing", async () => {
    const { roomId, alice, bob } = await two();
    const a = await using(alice, roomId);
    await a.use("football");
    a.take();
    await bob.see(roomId, (v) => of(v, alice).activity === "football");
    expect(await seen(bob, roomId, alice)).toMatchObject({ timer: { phase: "break" }, where: { pose: "play" } });
  });

  it("offers a Break, works on one, and on a Focus only refills and plays music", async () => {
    const { roomId, alice, bob } = await two();
    const a = await using(alice, roomId);
    for (const id of ["couch", "football", "radio", "arcade", "refill", "water"] as const) await a.use(id);
    expect(a.did.splice(0)).toEqual(["offer Couch", "offer Football", "radio", "offer Arcade", "mug", "bottle"]);

    await alice.client.startBreak(roomId);
    await a.use("couch"); // Already there: nothing.
    await a.use("desk");
    expect(await seen(bob, roomId, alice, "desk")).toMatchObject({ activity: "desk" });
    await a.use("football");
    expect(await seen(bob, roomId, alice, "football")).toMatchObject({ activity: "football" });
    await a.use("football"); // Playing: a kick.
    await a.use("radio");
    await a.use("arcade");
    expect(a.did.splice(0)).toEqual(["kick", "radio", "arcade"]);
    await a.use("stand");
    expect(await seen(bob, roomId, alice, "stand")).toMatchObject({ activity: "stand" });

    await alice.client.startFocus(roomId);
    advance(1);
    for (const id of ["couch", "football", "radio", "arcade", "desk", "stand", "refill", "water"] as const) await a.use(id);
    expect(a.did).toEqual(["radio", "mug", "bottle"]);
    expect(await seen(bob, roomId, alice)).toMatchObject({ timer: { phase: "focus" }, where: { pose: "desk" } });
  });
});
