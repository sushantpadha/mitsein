import { describe, expect, it } from "vitest";
import { advance, now, roomWith, signInAs, type Person } from "./memory-people";
import { landing, overlaps } from "../src/places";
import type { MemberView, RoomView } from "../src/view-model";
import { roomView } from "../src/view-model";
import { waitFor } from "./shared-people";

const MIN = 60_000;
const SPOT = { scene: "room", x: 40, y: 80 } as const;
const of = (v: RoomView, who: Person) => v.members.find((m) => m.uid === who.uid)!;

/** Two Members, both Online. */
async function two() {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  const presences = [alice.client.connect(roomId, "desktop"), bob.client.connect(roomId, "phone")];
  for (const p of presences) await p.markActive();
  return { roomId, alice, bob, presences };
}
/** Where `who` is, as `viewer` sees it. */
const where = async (viewer: Person, roomId: string, who: Person, at = now) =>
  of(await waitFor(viewer.client, roomId, (s) => roomView(s, viewer.uid, at())), who).where;
const atDesk = { pose: "desk", placed: false };
const atSpot = { pose: "stand", placed: true, at: { x: SPOT.x, y: SPOT.y } };

describe("Walking", () => {
  it("both Members see the same destination, and a new tap replaces it", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.walkTo(roomId, SPOT);
    for (const viewer of [alice, bob]) expect(await where(viewer, roomId, alice)).toMatchObject(atSpot);
    await alice.client.walkTo(roomId, { scene: "room", x: 120, y: 90 });
    expect(await where(bob, roomId, alice)).toMatchObject({ at: { x: 120, y: 90 } });
  });

  it("two sent to one spot stand side by side; whoever got there first keeps it", async () => {
    const { roomId, alice, bob } = await two();
    await bob.client.walkTo(roomId, SPOT);
    await alice.client.walkTo(roomId, SPOT);
    for (const viewer of [alice, bob]) {
      const b = await where(viewer, roomId, bob), a = await where(viewer, roomId, alice);
      expect(b.at).toEqual({ x: SPOT.x, y: SPOT.y });
      expect(overlaps(a.at, b.at)).toBe(false);
      expect(a.at.y).toBe(b.at.y);
    }
  });

  it("starting a Focus sends them to their Desk, and stopping it leaves them there", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.walkTo(roomId, SPOT);
    await alice.client.startFocus(roomId);
    expect(await where(bob, roomId, alice)).toMatchObject(atDesk);
    await alice.client.stopTimer(roomId);
    expect(await where(bob, roomId, alice)).toMatchObject(atDesk);
  });

  it("does nothing on a Focus", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.startFocus(roomId);
    await alice.client.walkTo(roomId, SPOT);
    expect(await where(bob, roomId, alice)).toMatchObject(atDesk);
    expect(await alice.store.get(`rooms/${roomId}/places/${alice.uid}`)).toBeNull();
    const v = await alice.see(roomId, () => true);
    expect(landing(v, { x: 40, y: 100 })).toBeNull();
  });

  it("on a Break a tap means standing there; another Activity leaves the spot", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.startBreak(roomId);
    expect(await where(bob, roomId, alice)).toMatchObject({ pose: "couch" });
    await alice.client.walkTo(roomId, SPOT);
    expect(of(await bob.see(roomId, (v) => of(v, alice).activity === "stand"), alice).where).toMatchObject(atSpot);
    await alice.client.setBreakActivity(roomId, "football");
    expect(await where(bob, roomId, alice)).toMatchObject({ pose: "play" });
  });

  it("a Break ending or a Focus running out sends them home with no write", async () => {
    const { roomId, alice, bob, presences } = await two();
    await alice.client.startBreak(roomId);
    await alice.client.walkTo(roomId, SPOT);
    advance(4 * MIN);
    for (const p of presences) await p.markActive();
    expect(await where(bob, roomId, alice)).toMatchObject(atSpot);
    advance(2 * MIN);
    for (const p of presences) await p.markActive();
    expect(await where(bob, roomId, alice)).toMatchObject(atDesk);
  });

  it("walking on a Break that a Focus rolled into keeps the Place", async () => {
    const { roomId, alice, bob, presences } = await two();
    await alice.client.startFocus(roomId);
    advance(26 * MIN);
    for (const p of presences) await p.markActive();
    await alice.client.walkTo(roomId, SPOT);
    expect(await where(bob, roomId, alice)).toMatchObject(atSpot);
    // And when that Break runs out too.
    advance(5 * MIN);
    for (const p of presences) await p.markActive();
    expect(await where(bob, roomId, alice)).toMatchObject(atDesk);
  });

  it("new lengths don't send anyone home", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.startBreak(roomId);
    await alice.client.walkTo(roomId, SPOT);
    await alice.client.setTimerLengths(roomId, 30, 10);
    expect(await where(bob, roomId, alice)).toMatchObject(atSpot);
  });

  it("joining a Break or a Focus sends the joiner off their Place", async () => {
    const { roomId, alice, bob } = await two();
    for (const [start, join] of [["startBreak", "joinBreak"], ["startFocus", "joinFocus"]] as const) {
      await alice.client[start](roomId);
      await bob.client.walkTo(roomId, SPOT);
      await bob.client[join](roomId, alice.uid);
      expect(await where(alice, roomId, bob)).toMatchObject({ placed: false });
      await bob.client.stopTimer(roomId);
    }
  });

  it("appearing Away sends them home, and coming back starts at the Desk", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.walkTo(roomId, SPOT);
    await alice.client.setManualAway(roomId, true);
    expect(await where(bob, roomId, alice)).toMatchObject(atDesk);
    const v = await alice.see(roomId, () => true);
    expect(landing(v, { x: 40, y: 100 })).toBeNull();
    await alice.client.setManualAway(roomId, false);
    expect(await where(bob, roomId, alice)).toMatchObject(atDesk);
  });

  it("idling Away sends them home, coming back starts at the Desk, and a tap then walks", async () => {
    const { roomId, alice, bob, presences } = await two();
    await alice.client.walkTo(roomId, SPOT);
    advance(6 * MIN);
    await presences[1].markActive();
    expect(await where(bob, roomId, alice)).toMatchObject(atDesk);
    // The first press of a tap marks me active and the release walks: the Place must survive.
    const back = presences[0].markActive();
    await alice.client.walkTo(roomId, { scene: "room", x: 120, y: 90 });
    await back;
    expect(await where(bob, roomId, alice)).toMatchObject({ at: { x: 120, y: 90 } });
  });

  it("an idle second device doesn't send home a Member who stayed Online", async () => {
    const { roomId, alice, bob, presences } = await two();
    const other = await signInAs("alice");
    const phone = other.client.connect(roomId, "phone");
    await phone.markActive();
    await alice.client.walkTo(roomId, SPOT);
    advance(6 * MIN);
    for (const p of presences) await p.markActive().catch(() => {});
    await alice.client.walkTo(roomId, SPOT);
    await phone.markActive();
    expect(await where(bob, roomId, alice)).toMatchObject(atSpot);
  });

  it("a second device connecting, or coming back online, doesn't send home a Member who is Online", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.walkTo(roomId, SPOT);
    const phone = await signInAs("alice");
    await phone.client.connect(roomId, "phone").markActive();
    expect(await where(bob, roomId, alice)).toMatchObject(atSpot);
    phone.store.goOffline();
    phone.store.goOnline();
    await expect.poll(async () => Object.keys((await bob.store.get(`rooms/${roomId}/connections/${alice.uid}`)) ?? {}).length).toBe(2);
    expect(await where(bob, roomId, alice)).toMatchObject(atSpot);
  });

  it("going Offline sends them home, and reconnecting starts at the Desk", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.walkTo(roomId, SPOT);
    alice.store.goOffline();
    expect(await where(bob, roomId, alice)).toMatchObject(atDesk);
    alice.store.goOnline();
    await bob.see(roomId, (v) => of(v, alice).presence === "online");
    expect(await where(bob, roomId, alice)).toMatchObject(atDesk);
  });

  it("a Member who joined but isn't Online stays at their Desk", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.walkTo(roomId, SPOT);
    expect(await where(bob, roomId, alice)).toMatchObject(atDesk);
  });

  it("someone standing where a new Desk appears moves off it", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    await alice.client.connect(roomId, "desktop").markActive();
    await alice.client.walkTo(roomId, { scene: "room", x: 30, y: 40 });
    const before = (await where(alice, roomId, alice)).at;
    expect(before).toEqual({ x: 30, y: 40 });
    const joinKey = (await alice.see(roomId, () => true)).joinKey;
    for (const name of ["bob", "cara", "dev"]) await (await signInAs(name)).client.joinRoom(joinKey);
    const v = await alice.see(roomId, (v) => v.members.length === 4);
    const after = of(v, alice).where;
    expect(after.placed).toBe(true);
    expect(after.at).not.toEqual(before);
    for (const m of v.members.filter((m: MemberView) => !m.isMe)) expect(overlaps(after.at, m.where.at)).toBe(false);
  });

  it("leaving the Room takes the Place with it", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.walkTo(roomId, SPOT);
    await alice.client.leaveRoom(roomId);
    expect(await bob.store.get(`rooms/${roomId}/places`)).toBeNull();
  });
});
