import { describe, expect, it } from "vitest";
import { spriteSize } from "../src/assets";
import { useClient } from "../src/client";
import { animals, fullName, species } from "../src/content/animals";
import { animalArt } from "../src/farm/animal-art";
import { herd } from "../src/farm/herd";
import { FARM_GATE_PORCH, farmFloor, farmSpots, GARDEN_GATE_PORCH, STANDS } from "../src/farm/layout";
import type { RawRoom, RoomState } from "../src/room-client";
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
import { tripOf } from "../src/farm/fetch";
import type { MemoryStore } from "../src/memory-store";
import type { Store } from "../src/store";
import { advance, now, roomWith, signInAs, signInVia, type Person } from "./memory-people";
import { roomOf, waitFor } from "./shared-people";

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

describe("The animals", () => {
  const member = (uid: string, x: number, y: number, scene: SceneId = "farm") => ({ uid, where: { scene, at: { x, y }, pose: "stand", face: "front", placed: true } }) as MemberView;
  const T = Date.parse("2026-05-04T10:00:00Z");

  it("stand in the same place for everyone, amble slowly, and never through a wall", () => {
    let last = herd("room-1", [], T);
    expect(herd("room-1", [], T)).toEqual(last);
    const seen = new Set<string>();
    for (let s = 1; s < 600; s++) {
      const now = herd("room-1", [], T + s * 1000);
      for (const a of animals) {
        const { at } = now[a.id], was = last[a.id].at, { home, roam } = STANDS[a.id];
        expect(Math.hypot(at.x - was.x, at.y - was.y), a.name).toBeLessThan(10);
        expect(Math.abs(at.x - home.x) <= roam[0] && Math.abs(at.y - home.y) <= roam[1], a.name).toBe(true);
        expect(standable(farmFloor(), { x: at.x - 8, y: at.y - 15 }), `${a.name} ${at.x},${at.y}`).toBe(true);
        seen.add(`${a.id} ${at.x},${at.y}`);
      }
      last = now;
    }
    expect(seen.size).toBeGreaterThan(animals.length * 10);
  });

  it("come over to whoever walks up, one by one, and stand clear of them and each other", () => {
    for (const a of animals) {
      const { spot, home } = STANDS[a.id];
      const got = herd("room-1", [member("u1", spot.x, spot.y)], T)[a.id];
      expect(got, a.name).toMatchObject({ with: "u1", moving: false, at: { y: home.y } });
      expect(Math.abs(got.at.x - (spot.x + 8)), a.name).toBeGreaterThanOrEqual(6 + species[a.species].size[0] / 2);
      expect(got.face).toBe(got.at.x < spot.x + 8 ? "right" : "left");
    }
    for (let x = 0; x <= 160; x += 8)
      for (let y = 45; y <= 120; y += 8) {
        const all = herd("room-1", [member("u1", x, y), member("u2", Math.min(160, x + 16), y)], T);
        const came = animals.filter((a) => all[a.id].with).map((a) => ({ at: all[a.id].at, w: species[a.species].size[0] }));
        for (const [i, p] of came.entries()) for (const q of came.slice(i + 1)) expect(Math.abs(p.at.x - q.at.x) >= (p.w + q.w) / 2 || Math.abs(p.at.y - q.at.y) >= 8).toBe(true);
      }
    // Only for someone at the Farm.
    expect(Object.values(herd("room-1", [member("u1", 40, 67, "garden")], T)).some((a) => a.with)).toBe(false);
  });

  it("each has its row in Go to and takes a tap where it stands, whenever I can walk", () => {
    for (const a of animals) {
      const t = farmThings.find((x) => x.id === `animal-${a.id}`)!;
      expect([t.label, t.when]).toEqual([fullName(a), "walk"]);
      const at = { x: 60, y: 90 }, ctx = { desk: null!, ball: { x: 0, y: 0 }, animals: { [a.id]: at } };
      for (const phase of ["none", "break"] as const) expect(pickThing(farmThings, ctx, phase, { x: 60, y: 85 }, REACH / K)?.id).toBe(t.id);
      expect(pickThing(farmThings, ctx, "focus", { x: 60, y: 85 }, REACH / K)).toBeUndefined();
    }
  });

  it("their drawings are the size their taps count on", () => {
    for (const a of animals) for (const look of ["grown", "full"] as const) expect(spriteSize(animalArt(a.id, a.species, look)), a.name).toEqual({ w: species[a.species].size[0], h: species[a.species].size[1] });
  });

  it("petting and playing are seen by the others, as often as I like, and change nothing else", async () => {
    const { roomId, alice, bob } = await two();
    await atFarm(alice, roomId);
    const { farmPlay: _, ...before } = (await alice.store.get(`rooms/${roomId}`)) as RawRoom;
    for (const kind of ["pet", "pet", "play"] as const) {
      advance(100);
      await alice.client.playWith(roomId, "sheep-1", kind);
      expect((await look(bob, roomId)).farmPlay[alice.uid]).toEqual({ animal: "sheep-1", kind, at: expect.closeTo(now(), -2) });
    }
    const { farmPlay, ...after } = (await alice.store.get(`rooms/${roomId}`)) as RawRoom;
    expect(after).toEqual(before);
    // It goes when I leave.
    await alice.client.leaveRoom(roomId);
    expect((await look(bob, roomId)).farmPlay).toEqual({});
    expect(Object.keys(farmPlay!)).toEqual([alice.uid]);
  });
});

/** A view that goes on after the first look, as a screen's does: it remembers what it has seen. */
async function watching(who: Person, roomId: string) {
  let state: RoomState | undefined;
  const stop = who.client.subscribe(roomId, (s) => (state = s));
  const later = () => new Promise((r) => setTimeout(r, 5));
  await later();
  return { stop, view: async () => (await later(), roomView(state!, who.uid, now())) };
}

describe("Throwing a ball for an animal to fetch", () => {
  it("is seen by everyone as one throw: the same animal, the same spot and the same moment", async () => {
    const { roomId, alice, bob } = await two();
    const [a, b] = [await watching(alice, roomId), await watching(bob, roomId)];
    await alice.client.playWith(roomId, "cow-1", "play");
    advance(1000);
    const [mine, theirs] = [(await a.view()).animals.find((x) => x.id === "cow-1")!, (await b.view()).animals.find((x) => x.id === "cow-1")!];
    expect(mine.fetch).toEqual({ uid: alice.uid, animal: "cow-1", at: expect.closeTo(now() - 1000, -2), trip: 6000, spot: expect.anything(), elapsed: expect.closeTo(1000, -2) });
    expect({ ...theirs.fetch, elapsed: 0 }).toEqual({ ...mine.fetch, elapsed: 0 });
    expect((await b.view()).animals.filter((x) => x.fetch).map((x) => x.id)).toEqual(["cow-1"]);
    a.stop();
    b.stop();
  });

  it("counts the first of two at once, on every screen, whichever reaches it first; the other is dropped", async () => {
    const { roomId, alice, bob } = await two();
    const [a, b] = [await watching(alice, roomId), await watching(bob, roomId)];
    await alice.client.playWith(roomId, "hen-1", "play");
    advance(300);
    await bob.client.playWith(roomId, "hen-1", "play");
    for (const w of [a, b]) {
      const v = await w.view();
      expect(v.animals.find((x) => x.id === "hen-1")!.fetch?.uid).toBe(alice.uid);
      expect(v.throws.map((t) => t.uid)).toEqual([alice.uid]);
    }
    // The dropped one doesn't extend it: a throw after the first's end counts, and Alice's own is back.
    advance(tripOf("hen-1") - 300);
    expect((await b.view()).animals.find((x) => x.id === "hen-1")!.fetch).toBeUndefined();
    await bob.client.playWith(roomId, "hen-1", "play");
    expect((await a.view()).animals.find((x) => x.id === "hen-1")!.fetch?.uid).toBe(bob.uid);
    // Opening it afresh in the middle sees only what is left.
    expect((await look(alice, roomId)).animals.find((x) => x.id === "hen-1")!.fetch?.uid).toBe(bob.uid);
    a.stop();
    b.stop();
  });

  it("goes on though the thrower pets another animal, or leaves, and ends in its time", async () => {
    const { roomId, alice, bob } = await two();
    const w = await watching(bob, roomId);
    const sheep = async () => (await w.view()).animals.find((x) => x.id === "sheep-1")!;
    await alice.client.playWith(roomId, "sheep-1", "play");
    advance(500);
    await alice.client.playWith(roomId, "cow-1", "pet");
    expect((await sheep()).fetch?.uid).toBe(alice.uid);
    // Their entry is gone, not just changed.
    await alice.client.leaveRoom(roomId);
    expect((await w.view()).farmPlay).toEqual({});
    expect((await sheep()).fetch).toMatchObject({ uid: alice.uid, elapsed: expect.closeTo(500, -2) });
    const v = await w.view();
    expect(v.throws.map((t) => t.animal)).toEqual(["sheep-1"]);
    advance(tripOf("sheep-1") - 500);
    expect((await sheep()).fetch).toBeUndefined();
    w.stop();
  });

  it("is not counted for the one who threw until the server has answered, and then with its time", async () => {
    let answer: () => void = () => {};
    const slow = (store: MemoryStore): Store => ({ ...store, set: (path, value) => store.set(path, value).then(() => (path.includes("farmPlay") ? new Promise<void>((r) => (answer = r)) : undefined)) });
    const { roomId, people } = await roomOf((name) => (name === "alice" ? signInVia(name, slow) : signInAs(name)), ["alice", "bob"]);
    const [alice, bob] = people;
    const [a, b] = [await watching(alice, roomId), await watching(bob, roomId)];
    const sent = alice.client.playWith(roomId, "hen-2", "play");
    advance(10);
    // The others have the server's time at once; the one who threw has only their own clock's guess.
    expect((await b.view()).animals.find((x) => x.id === "hen-2")!.fetch?.uid).toBe(alice.uid);
    expect((await a.view()).farmPlay[alice.uid]).toBeDefined();
    expect((await a.view()).animals.find((x) => x.id === "hen-2")!.fetch).toBeUndefined();
    expect(alice.client.playUnanswered(roomId)).toBe(true);
    answer();
    await sent;
    expect(alice.client.playUnanswered(roomId)).toBe(false);
    expect((await a.view()).animals.find((x) => x.id === "hen-2")!.fetch?.at).toBe((await b.view()).animals.find((x) => x.id === "hen-2")!.fetch?.at);
    a.stop();
    b.stop();
  });

  it("is never replayed once over: a screen opened later sees nothing, and one opened midway sees its present moment", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.playWith(roomId, "hen-1", "play");
    advance(1200);
    expect((await look(bob, roomId)).animals.find((x) => x.id === "hen-1")!.fetch).toMatchObject({ elapsed: expect.closeTo(1200, -2) });
    advance(1000);
    const v = await look(bob, roomId);
    expect(v.animals.map((x) => x.fetch)).toEqual(v.animals.map(() => undefined));
    advance(2000);
    expect((await look(bob, roomId)).throws).toEqual([]);
  });

  it("gives nothing: no growth, feeding or reward", async () => {
    const { roomId, alice } = await two();
    const before = (await alice.store.get(`rooms/${roomId}`)) as RawRoom;
    await alice.client.playWith(roomId, "cow-2", "play");
    advance(7000);
    await alice.client.playWith(roomId, "cow-2", "pet");
    const { farmPlay: _, ...after } = (await alice.store.get(`rooms/${roomId}`)) as RawRoom;
    const { farmPlay: __, ...was } = before;
    expect(after).toEqual(was);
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
