import { describe, expect, it } from "vitest";
import { useClient } from "../src/client";
import { FARM_GATE_PORCH, farmFloor, farmSpots, GARDEN_GATE_PORCH } from "../src/farm/layout";
import { followStep } from "../src/follow";
import { GARDEN_DOOR_PORCH, ROOM_DOOR_PORCH } from "../src/garden/layout";
import type { SceneId } from "../src/layout-registry";
import { findPath, nearest, standable } from "../src/paths";
import { across, fillLegs, frames, gestureReturn, gestureWalk, pace, walkUpMs, type From, type Leg } from "../src/physical-walk";
import { roomFloor, sceneFloor } from "../src/places";
import { WALK_STEP } from "../src/motion";
import { farmThings, gardenThings, leadsTo, pickThing, REACH } from "../src/things";
import { thingUser } from "../src/use-things";
import { roomView, type MemberView, type RoomView } from "../src/view-model";
import { arrival, crossings } from "../src/ways";
import { advance, now, roomWith, type Person } from "./memory-people";
import { waitFor } from "./shared-people";

const of = (v: RoomView, who: Person) => v.members.find((m) => m.uid === who.uid)!;
const look = (viewer: Person, roomId: string) => waitFor(viewer.client, roomId, (s) => roomView(s, viewer.uid, now()));
const shown = (m: MemberView): From => ({ pos: m.where.at, pose: m.where.pose, free: m.where.placed, scene: m.where.scene });
const scenesOf = (legs: Leg[]) => legs.flatMap((l) => l.scene ?? []);
/** A 360px phone draws the 176px scene at about this size. */
const K = 360 / 176;

async function two() {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  for (const p of people) await p.client.connect(roomId, "desktop").markActive();
  return { roomId, alice, bob };
}
const atFarm = (who: Person, roomId: string) => who.client.walkTo(roomId, { scene: "farm", ...FARM_GATE_PORCH });

describe("The Farm's layout", () => {
  it("every spot can be walked to from the Gate, and stood on", () => {
    const f = farmFloor();
    for (const [name, spot] of farmSpots()) {
      expect(standable(f, spot), name).toBe(true);
      expect(findPath(f, FARM_GATE_PORCH, spot).at(-1), name).toEqual(spot);
    }
  });

  it("a tap on the Gate picks it from either side", () => {
    for (const [things, id] of [[gardenThings, "farm-gate"], [farmThings, "garden-gate"]] as const) {
      const b = things.find((t) => t.id === id)!.box(null!);
      // The Farm's own things need nothing of the Room's but the animals.
      const fixed = things.filter((t) => t.id.endsWith("gate") || t.scene === "garden");
      expect(pickThing(fixed, null!, "none", { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, REACH / K)?.id).toBe(id);
      expect(pickThing(fixed, null!, "focus", { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, REACH / K)).toBeUndefined();
    }
  });
});

describe("Walking between the Room, the Garden and the Farm", () => {
  it("goes through the Garden, by the Door and the Gate, and back", () => {
    const room = roomFloor(2, "lofi");
    const there = across({ at: { x: 40, y: 80 } }, { at: { x: 110, y: 90 }, scene: "farm" }, room);
    expect(scenesOf(there)).toEqual(["garden", "farm"]);
    expect(there.at(-1)).toEqual({ x: 110, y: 90 });
    const back = across({ at: { x: 110, y: 90 }, scene: "farm" }, { at: { x: 40, y: 80 } }, room);
    expect(scenesOf(back)).toEqual(["garden", "room"]);
    expect(back.at(-1)).toEqual({ x: 40, y: 80 });
    // Every step on the way can be stood on in the scene it is in.
    let scene: SceneId = "room";
    for (const f of frames(there, WALK_STEP)) {
      scene = f.scene ?? scene;
      if (scene !== "room") expect(standable(sceneFloor(scene, 2, "lofi"), nearest(sceneFloor(scene, 2, "lofi"), f)), `${scene} ${f.x},${f.y}`).toBe(true);
    }
  });

  it("the furthest walk is done before a popup waiting for it gives up", () => {
    for (const count of [1, 4]) {
      const room = roomFloor(count, "lofi");
      for (const [x, y] of [[168, 90], [150, 97], [0, 100]]) {
        const path = across({ at: nearest(room, { x: 160, y: 124 }) }, { at: nearest(farmFloor(), { x, y }), scene: "farm" }, room);
        expect(frames(path, WALK_STEP).length * 60).toBeLessThan(20_000);
      }
    }
  });

  it("each Door, Gate and Go to row leaves me a step in from the way I came, and others see me there", async () => {
    const { roomId, alice, bob } = await two();
    useClient(bob.client);
    let view = await look(bob, roomId);
    const things = thingUser({
      roomId, view: () => view, offer: () => {}, refill: { mug: () => {}, bottle: () => {} }, radio: () => {}, arcade: () => {}, kick: () => {}, onuse: () => {},
    });
    const to = async (scene: SceneId, at: { x: number; y: number }, act: () => void) => {
      act();
      view = await bob.see(roomId, (v) => of(v, bob).where.scene === scene, now);
      expect(of(await look(alice, roomId), bob).where).toMatchObject({ scene, at });
      advance(1000);
    };
    await to("garden", GARDEN_DOOR_PORCH, () => things.use("door"));
    await to("farm", FARM_GATE_PORCH, () => things.use("farm-gate"));
    await to("garden", GARDEN_GATE_PORCH, () => things.use("garden-gate"));
    await to("room", ROOM_DOOR_PORCH, () => things.use("garden-door"));
    // The list: Garden and Farm from the Room, Room and Farm from the Garden, Room and Garden from the Farm.
    await to("farm", FARM_GATE_PORCH, () => things.go("gate"));
    await to("room", ROOM_DOOR_PORCH, () => things.go("door"));
    await to("garden", GARDEN_DOOR_PORCH, () => things.go("door"));
    await to("farm", FARM_GATE_PORCH, () => things.go("gate"));
    await to("garden", GARDEN_GATE_PORCH, () => things.go("gate"));
    expect((["room", "garden", "farm"] as const).map((s) => [leadsTo("door", s), leadsTo("gate", s)])).toEqual([["garden", "farm"], ["room", "farm"], ["room", "garden"]]);
    // In a Focus none of them does anything.
    await bob.client.startFocus(roomId);
    view = await look(bob, roomId);
    things.go("gate");
    things.use("farm-gate");
    expect(of(await look(alice, roomId), bob).where).toMatchObject({ scene: "room", pose: "desk" });
  });

  it("starting a Focus there brings me home, and Following goes there and back", async () => {
    const { roomId, alice, bob } = await two();
    await bob.client.startBreak(roomId);
    await alice.client.joinBreak(roomId, bob.uid);
    await atFarm(bob, roomId);
    let view = await look(alice, roomId);
    const step = followStep(of(view, alice), of(view, bob));
    expect(step).toMatchObject({ walk: { scene: "farm" } });
    await alice.client.walkTo(roomId, (step as { walk: { scene: SceneId; x: number; y: number } }).walk);
    view = await look(bob, roomId);
    expect(of(view, alice).where).toMatchObject({ scene: "farm", placed: true });
    expect(of(view, alice).where.at).not.toEqual(of(view, bob).where.at);
    // They stand by the Couch again: my Place at the Farm doesn't keep me.
    const them = { uid: bob.uid, timer: of(view, bob).timer, activity: "stand" as const };
    expect(followStep({ ...of(view, alice), activity: "couch" }, them)).toMatchObject({ walk: { scene: "room" } });
    await bob.client.startFocus(roomId);
    expect(of(await look(alice, roomId), bob).where).toMatchObject({ scene: "room", pose: "desk" });
  });
});

describe("Physical Actions across three scenes", () => {
  it("a Kiss or Hug walks to and from the Farm, in the time it has", async () => {
    const { roomId, alice, bob } = await two();
    await atFarm(bob, roomId);
    const view = await look(alice, roomId), a = of(view, alice), b = of(view, bob);
    for (const kind of ["kiss", "hug"] as const) {
      const walk = gestureWalk(kind, a, b, view.members, "lofi", shown(a));
      expect(scenesOf(walk.there)).toEqual(["garden", "farm"]);
      expect(standable(farmFloor(), walk.spot)).toBe(true);
      const back = gestureReturn(walk, roomFloor(2, "lofi"), { pos: walk.spot, pose: "stand", free: true, scene: "farm" }, a.where);
      expect(scenesOf(back)).toEqual(["garden", "room"]);
      expect(back.at(-1)).toEqual(a.where.at);
    }
    expect([crossings("room", "farm"), crossings("farm", "garden"), crossings("farm", "farm")]).toEqual([2, 1, 0]);
    for (const [x, y] of [[160, 44], [160, 120], [40, 90]]) {
      const path = across({ at: nearest(roomFloor(4, "lofi"), { x, y }) }, { at: nearest(farmFloor(), { x: 160, y: 70 }), scene: "farm" }, roomFloor(4, "lofi"));
      const step = pace(path, walkUpMs(2));
      expect(frames(path, step).length * 60).toBeLessThan(walkUpMs(2));
      expect(step).toBeLessThanOrEqual(8);
    }
  });

  it("a Fill from the Farm goes to the Desk, and the giver goes back", async () => {
    const { roomId, alice, bob } = await two();
    await atFarm(alice, roomId);
    await alice.client.sendPhysical(roomId, bob.uid, "fill-water");
    const view = await look(alice, roomId), a = of(view, alice), b = of(view, bob);
    const legs = fillLegs("bottle", a, b, view.members, "lofi", shown(a));
    expect([scenesOf(legs.there), scenesOf(legs.home)]).toEqual([["garden", "room"], ["garden", "farm"]]);
    expect(legs.there.at(-1)).toEqual(legs.spot);
    expect(legs.home.at(-1)).toEqual(a.where.at);
  });

  it("arriving is by the way I came", () => {
    expect([arrival("room", "garden"), arrival("farm", "garden"), arrival("room", "farm"), arrival("garden", "farm"), arrival("farm", "room")]).toEqual([
      GARDEN_DOOR_PORCH, GARDEN_GATE_PORCH, FARM_GATE_PORCH, FARM_GATE_PORCH, ROOM_DOOR_PORCH,
    ]);
  });
});
