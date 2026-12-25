import { describe, expect, it } from "vitest";
import { useClient } from "../src/client";
import { thingUser } from "../src/use-things";
import { gardenFloor, gardenSpots, GARDEN_DOOR_PORCH, GARDEN_DOOR_SPOT, PLOTS, plotBox, ROOM_DOOR_PORCH, ROOM_DOOR_SPOT } from "../src/garden/layout";
import { ROOM_W } from "../src/desk-layout";
import { findPath, nearest, standable } from "../src/paths";
import { landing, overlaps, roomFloor, spotAt } from "../src/places";
import { across, chosen, fillLegs, frames, gestureCut, gestureReturn, gestureWalk, pace, walkUpMs, type From, type Leg } from "../src/physical-walk";
import { gardenThings, pickThing, REACH, roomThings } from "../src/things";
import { followStep } from "../src/follow";
import { FOOTBALL_HOME, roomView, type MemberView, type RoomView } from "../src/view-model";
import { advance, now, roomWith, type Person } from "./memory-people";
import { waitFor } from "./shared-people";

const of = (v: RoomView, who: Person) => v.members.find((m) => m.uid === who.uid)!;
const look = (viewer: Person, roomId: string) => waitFor(viewer.client, roomId, (s) => roomView(s, viewer.uid, now()));
const shown = (m: MemberView): From => ({ pos: m.where.at, pose: m.where.pose, free: m.where.placed, scene: m.where.scene });
/** A 360px phone draws the 176px scene at about this size. */
const K = 360 / 176;

async function two() {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  const presences = people.map((p) => p.client.connect(roomId, "desktop"));
  for (const p of presences) await p.markActive();
  return { roomId, alice, bob, presences };
}
/** `bob` out in the Garden, by the Plots. */
const out = (who: Person, roomId: string) => who.client.walkTo(roomId, { scene: "garden", x: 10, y: 88 });

describe("The Garden's layout", () => {
  const f = gardenFloor();

  it("every spot can be walked to from the Door, and stood on", () => {
    for (const [name, spot] of gardenSpots()) {
      expect(standable(f, spot), name).toBe(true);
      const way = findPath(f, GARDEN_DOOR_SPOT, spot);
      expect(way[way.length - 1], name).toEqual(spot);
    }
  });

  it("has room for four Characters at every spot, side by side", () => {
    for (const [name, spot] of gardenSpots()) {
      const held: { x: number; y: number }[] = [];
      for (let i = 0; i < 4; i++) {
        const p = spotAt(f, { x: spot.x + 8, y: spot.y + 15 }, held);
        expect(held.some((o) => overlaps(o, p)), name).toBe(false);
        expect(Math.hypot(p.x - spot.x, p.y - spot.y), name).toBeLessThanOrEqual(40);
        held.push(p);
      }
    }
  });

  it("keeps six Plots apart for a thumb, each a distinct tap", () => {
    expect(PLOTS).toHaveLength(6);
    const boxes = PLOTS.map(plotBox);
    for (const [i, a] of boxes.entries())
      for (const b of boxes.slice(i + 1)) expect(Math.max(b.x0 - a.x1, a.x0 - b.x1, b.y0 - a.y1, a.y0 - b.y1), `${i}`).toBeGreaterThanOrEqual(4);
  });

  it("picks each scene's Door by a tap on it, and reaches it on foot", () => {
    const ctx = { desk: { desk: { x: 59, y: 50 }, mirror: false, atDesk: { x: 68, y: 55 }, facing: "left" as const }, ball: FOOTBALL_HOME };
    for (const things of [roomThings, gardenThings]) {
      const door = things.find((t) => t.go)!, b = door.box(ctx);
      expect(pickThing(things, ctx, "none", { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, REACH / K)?.id).toBe(door.id);
    }
    for (const count of [1, 2, 3, 4]) {
      const room = roomFloor(count, "lofi"), q = nearest(room, ROOM_DOOR_SPOT);
      // Four Desks leave no room at the Door: coming in, you stand a step in front of it.
      expect(Math.hypot(q.x - ROOM_DOOR_SPOT.x, q.y - ROOM_DOOR_SPOT.y), `${count} desks`).toBeLessThanOrEqual(count < 4 ? 2 : 17);
    }
  });

  it("a walk between scenes goes by the Door, fading out and in", () => {
    const room = roomFloor(2, "lofi");
    const legs: Leg[] = across({ at: { x: 40, y: 55 } }, { at: { x: 60, y: 110 }, scene: "garden" }, room);
    const i = legs.findIndex((l) => l.scene);
    expect(legs[i].scene).toBe("garden");
    expect(legs.slice(i - 2, i)).toEqual([nearest(room, ROOM_DOOR_PORCH), ROOM_DOOR_SPOT]);
    expect(legs[i]).toMatchObject(GARDEN_DOOR_SPOT);
    const trail = frames(legs, 3);
    expect(trail.filter((t) => t.fade).length).toBeGreaterThan(4);
    expect(trail.filter((t) => t.scene === "garden").length).toBeGreaterThan(0);
    expect(trail[trail.length - 1]).toMatchObject({ x: 60, y: 110 });
  });
});

describe("Going out and back", () => {
  it("is seen by the other Member, who can't be landed on across scenes", async () => {
    const { roomId, alice, bob } = await two();
    await out(bob, roomId);
    let view = await look(alice, roomId);
    expect(of(view, bob).where).toMatchObject({ scene: "garden", at: { x: 10, y: 88 }, placed: true, pose: "stand" });
    expect(of(view, alice).where).toMatchObject({ scene: "room", pose: "desk" });
    // A tap in my scene ignores who stands at that point of the other.
    expect(landing(view, { x: 18, y: 103 })).toEqual({ scene: "room", x: 10, y: 88 });
    expect(landing(view, { x: 18, y: 103 }, "garden")).not.toMatchObject({ x: 10, y: 88 });
    // Moving to the other scene is Bob's own choice, so it cuts a trip of his short.
    const before = chosen(of(view, bob));
    await bob.client.walkTo(roomId, { scene: "room", ...ROOM_DOOR_SPOT });
    view = await look(alice, roomId);
    expect(of(view, bob).where.scene).toBe("room");
    expect(chosen(of(view, bob))).not.toBe(before);
  });

  it("by the Door, leaves me a step inside or out", async () => {
    const { roomId, alice, bob } = await two();
    useClient(bob.client);
    let view = await look(bob, roomId);
    const things = thingUser({
      roomId, view: () => view, offer: () => {}, refill: { mug: () => {}, bottle: () => {} }, radio: () => {}, arcade: () => {}, kick: () => {}, onuse: () => {},
    });
    for (const [id, scene, at] of [["door", "garden", GARDEN_DOOR_PORCH], ["garden-door", "room", ROOM_DOOR_PORCH]] as const) {
      things.use(id);
      view = await waitFor(bob.client, roomId, (s) => {
        const v = roomView(s, bob.uid, now());
        return of(v, bob).where.scene === scene ? v : undefined;
      });
      expect(of(await look(alice, roomId), bob).where.at).toEqual(at);
    }
  });

  it("a second tap on the Door I can still see changes nothing", async () => {
    const { roomId, alice } = await two();
    useClient(alice.client);
    // The view lags behind: my Character is still walking to the Door.
    let onScreen: "room" | "garden" = "room";
    let view = await look(alice, roomId);
    const things = thingUser({
      roomId, view: () => view, scene: () => onScreen, offer: () => {}, refill: { mug: () => {}, bottle: () => {} }, radio: () => {}, arcade: () => {}, kick: () => {}, onuse: () => {},
    });
    const after = async (act: () => void) => {
      act();
      // The write lands; a moment later I tap again.
      await new Promise((r) => setTimeout(r, 20));
      advance(400);
      return of((view = await look(alice, roomId)), alice);
    };
    const first = await after(() => things.use("door"));
    expect(first.where.scene).toBe("garden");
    for (const again of [() => things.use("door"), () => things.toScene("garden")]) expect((await after(again)).place).toEqual(first.place);
    onScreen = "garden";
    expect((await after(() => things.toScene("room"))).where.scene).toBe("room");
  });

  it("Following someone who just stands doesn't send me back to where I stood outside", () => {
    const timer = { phase: "break" as const, endsAt: 1, joinedBreakOf: "bob" } as never;
    const place = { scene: "garden" as const, x: 10, y: 88, at: 1 };
    const them = { uid: "bob", timer: { phase: "break", endsAt: 1 } as never, activity: "stand" as const };
    expect(followStep({ uid: "alice", timer, activity: "couch", place }, them)).toMatchObject({ walk: { scene: "room" } });
    expect(followStep({ uid: "alice", timer, activity: "couch" }, them)).toEqual({ activity: "stand" });
  });

  it("starting a Focus, or one running out, brings me home; a Break starts on the Couch", async () => {
    const { roomId, alice, bob } = await two();
    await out(bob, roomId);
    await bob.client.startFocus(roomId);
    expect(of(await look(alice, roomId), bob).where).toMatchObject({ scene: "room", pose: "desk" });
    await bob.client.stopTimer(roomId);
    await out(bob, roomId);
    await bob.client.startBreak(roomId);
    expect(of(await look(alice, roomId), bob).where).toMatchObject({ scene: "room", pose: "couch" });
    // Out there on the Break, then it runs out.
    await out(bob, roomId);
    expect(of(await look(alice, roomId), bob)).toMatchObject({ activity: "stand", where: { scene: "garden" } });
    advance(6 * 60_000);
    expect(of(await look(alice, roomId), bob).where.scene).toBe("room");
  });

  it("someone going Offline outside is at their Desk", async () => {
    const { roomId, alice, bob, presences } = await two();
    await out(bob, roomId);
    await presences[1].disconnect();
    const m = of(await look(alice, roomId), bob);
    expect(m).toMatchObject({ presence: "offline", where: { scene: "room", pose: "desk" } });
    expect(m.where.at).toEqual(m.spot.atDesk);
  });

  it("Following someone out there goes out too", async () => {
    const { roomId, alice, bob } = await two();
    await bob.client.startBreak(roomId);
    await alice.client.joinBreak(roomId, bob.uid);
    await out(bob, roomId);
    const view = await look(alice, roomId);
    expect(followStep(of(view, alice), of(view, bob))).toMatchObject({ walk: { scene: "garden" } });
  });
});

describe("Actions across scenes", () => {
  it("Virtual Actions reach across, and a Kiss or Hug walks by the Door and back", async () => {
    const { roomId, alice, bob } = await two();
    await out(bob, roomId);
    await alice.client.sendAction(roomId, bob.uid, "heart");
    expect((await look(bob, roomId)).inbox).toMatchObject([{ from: alice.uid, kind: "heart" }]);
    const view = await look(alice, roomId), a = of(view, alice), b = of(view, bob);
    for (const kind of ["kiss", "hug"] as const) {
      const walk = gestureWalk(kind, a, b, view.members, "lofi", shown(a));
      expect(standable(gardenFloor(), walk.spot), kind).toBe(true);
      expect(Math.abs(walk.spot.x - b.where.at.x)).toBeLessThanOrEqual(22);
      expect(walk.there.filter((l) => l.scene).map((l) => l.scene)).toEqual(["garden"]);
      const back = gestureReturn(walk, roomFloor(2, "lofi"), { pos: walk.spot, pose: "stand", free: true, scene: "garden" }, a.where);
      expect(back.filter((l) => l.scene).map((l) => l.scene)).toEqual(["room"]);
      expect(back[back.length - 1]).toEqual(a.where.at);
    }
    // And from outside to a Desk.
    const walk = gestureWalk("hug", b, a, view.members, "lofi", shown(b));
    expect(walk.there.find((l) => l.scene)?.scene).toBe("room");
    expect(walk.spot).toEqual({ x: a.where.at.x + (a.where.at.x + 8 < ROOM_W / 2 ? 12 : -12), y: a.where.at.y });
    // Going back indoors cuts a Hug short.
    expect(gestureCut(view.members, alice.uid, b)).toBe(false);
    await bob.client.walkTo(roomId, { scene: "room", ...ROOM_DOOR_SPOT });
    expect(gestureCut((await look(alice, roomId)).members, alice.uid, b)).toBe(true);
  });

  it("the walk-up between scenes, fades and all, is done before the Kiss or Hug starts", () => {
    for (const count of [1, 4]) {
      const room = roomFloor(count, "lofi");
      for (const [a, b] of [[{ x: 160, y: 44 }, { x: 160, y: 117 }], [{ x: 68, y: 55 }, { x: 128, y: 122 }]]) {
        const path = across({ at: nearest(room, a) }, { at: b, scene: "garden" }, room);
        const step = pace(path, walkUpMs(true));
        expect(frames(path, step).length * 60).toBeLessThan(walkUpMs(true));
        expect(step).toBeLessThanOrEqual(8);
      }
    }
  });

  it("a Fill from the Garden goes to the Desk, and the giver goes back out", async () => {
    const { roomId, alice, bob } = await two();
    await out(alice, roomId);
    await alice.client.sendPhysical(roomId, bob.uid, "fill-mug", "tea");
    const view = await look(alice, roomId), a = of(view, alice), b = of(view, bob);
    expect(b.mug.drink).toBe("tea");
    const legs = fillLegs("mug", a, b, view.members, "lofi", shown(a));
    expect(legs.there.find((l) => l.scene)?.scene).toBe("room");
    expect(legs.there[legs.there.length - 1]).toEqual(legs.spot);
    expect(legs.home.find((l) => l.scene)?.scene).toBe("garden");
    expect(legs.home[legs.home.length - 1]).toEqual(a.where.at);
  });
});
