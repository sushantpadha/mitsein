import { describe, expect, it } from "vitest";
import { weatherOn } from "../src/calendar";
import { choresBetween, standsAt } from "../src/garden/chores";
import { PANTRY_CAP } from "../src/garden/growth";
import { plotSpot, PLOTS } from "../src/garden/layout";
import { roomView, type RoomView } from "../src/view-model";
import { advance, now, roomWith, type Person } from "./memory-people";
import { waitFor } from "./shared-people";

const MIN = 60_000;
const look = (viewer: Person, roomId: string) => waitFor(viewer.client, roomId, (s) => roomView(s, viewer.uid, now()));

async function two() {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  return { roomId, alice, bob };
}
/** `who` logs `minutes` of Focus. */
async function focus(who: Person, roomId: string, minutes: number) {
  await who.client.setTimerLengths(roomId, minutes, 5);
  await who.client.startFocus(roomId);
  advance(minutes * MIN);
  await who.client.stopTimer(roomId);
}
const id = (v: RoomView, i = 0) => v.plots[i]!.id;
const dry = (v: RoomView) => v.weather !== "rain";
/** Moves to a day with no rain, so watering is by hand. */
async function dryDay(who: Person, roomId: string) {
  while (!dry(await look(who, roomId))) advance(24 * 60 * MIN);
}

describe("Planting and growing", () => {
  it("grows every crop with any Member's Focus, and both see it", async () => {
    const { roomId, alice, bob } = await two();
    expect(await alice.client.plant(roomId, 0, "carrot")).toBe("planted");
    expect(await bob.client.plant(roomId, 1, "tomato")).toBe("planted");
    await focus(bob, roomId, 100);
    const view = await look(alice, roomId);
    expect(view.plots[0]).toMatchObject({ kind: "carrot", by: alice.uid, stage: "ripe", left: 0 });
    expect(view.plots[1]).toMatchObject({ kind: "tomato", by: bob.uid, stage: "sprout" });
    expect(view.plots[1]!.left).toBeLessThanOrEqual(200);
  });

  it("gives one Plot to one of two planting at once", async () => {
    const { roomId, alice, bob } = await two();
    const got = await Promise.all([alice.client.plant(roomId, 2, "carrot"), bob.client.plant(roomId, 2, "tomato")]);
    expect(got.sort()).toEqual(["planted", "taken"]);
  });
});

describe("Watering", () => {
  it("works once a day, and helps more on someone else's", async () => {
    const { roomId, alice, bob } = await two();
    await dryDay(alice, roomId);
    await alice.client.plant(roomId, 0, "sunflower");
    await alice.client.plant(roomId, 1, "sunflower");
    const v = await look(alice, roomId);
    expect(await alice.client.water(roomId, 0, id(v, 0))).toBe("watered");
    expect(await bob.client.water(roomId, 1, id(v, 1))).toBe("watered");
    expect(await bob.client.water(roomId, 0, id(v, 0))).toBe("done");
    const after = await look(bob, roomId);
    expect([after.plots[0]!.left, after.plots[1]!.left]).toEqual([580, 570]);
    expect(after.plots[0]!.watered).toBe("water");
    do advance(24 * 60 * MIN);
    while (!dry(await look(alice, roomId)));
    expect((await look(alice, roomId)).plots[0]!.watered).toBeUndefined();
    expect(await alice.client.water(roomId, 0, id(v, 0))).toBe("watered");
  });

  it("counts once when two water at once", async () => {
    const { roomId, alice, bob } = await two();
    await dryDay(alice, roomId);
    await alice.client.plant(roomId, 0, "sunflower");
    const crop = id(await look(alice, roomId));
    const got = await Promise.all([alice.client.water(roomId, 0, crop), bob.client.water(roomId, 0, crop)]);
    expect(got.sort()).toEqual(["done", "watered"]);
    expect([580, 570]).toContain((await look(alice, roomId)).plots[0]!.left);
  });

  it("is done by the rain", async () => {
    const { roomId, alice } = await two();
    await alice.client.plant(roomId, 0, "sunflower");
    let view = await look(alice, roomId);
    do {
      advance(24 * 60 * MIN);
      view = await look(alice, roomId);
    } while (weatherOn(roomId, view.day) !== "rain");
    expect(view.plots[0]!.watered).toBe("rain");
    expect(await alice.client.water(roomId, 0, id(view))).toBe("done");
  });
});

describe("Harvest, the Pantry and clearing", () => {
  async function ripe() {
    const room = await two();
    await room.alice.client.plant(room.roomId, 0, "carrot");
    await focus(room.alice, room.roomId, 100);
    return { ...room, crop: id(await look(room.alice, room.roomId)) };
  }

  it("puts one item in the Pantry when two harvest at once, showing who grew it", async () => {
    const { roomId, alice, bob, crop } = await ripe();
    const got = await Promise.all([alice.client.harvest(roomId, 0, crop), bob.client.harvest(roomId, 0, crop)]);
    expect(got.sort()).toEqual(["gone", "harvested"]);
    const view = await look(bob, roomId);
    expect(view.plots[0]).toBeUndefined();
    expect(view.pantry).toMatchObject([{ id: crop, kind: "carrot", by: alice.uid }]);
  });

  it("leaves an unripe crop, and a ripe one for as long as it takes", async () => {
    const { roomId, alice } = await two();
    await alice.client.plant(roomId, 0, "carrot");
    const crop = id(await look(alice, roomId));
    expect(await alice.client.harvest(roomId, 0, crop)).toBe("unripe");
    await focus(alice, roomId, 100);
    advance(400 * 24 * 60 * MIN);
    expect((await look(alice, roomId)).plots[0]!.stage).toBe("ripe");
    expect(await alice.client.harvest(roomId, 0, crop)).toBe("harvested");
  });

  it("refuses when the Pantry is full, and loses nothing", async () => {
    const { roomId, alice, crop } = await ripe();
    const full = Object.fromEntries(Array.from({ length: PANTRY_CAP }, (_, i) => [`item-${i}`, { kind: "carrot", by: alice.uid, at: now() }]));
    await alice.store.set(`rooms/${roomId}/pantry`, full);
    expect(await alice.client.harvest(roomId, 0, crop)).toBe("full");
    const view = await look(alice, roomId);
    expect(view.plots[0]!.stage).toBe("ripe");
    expect(view.pantry).toHaveLength(PANTRY_CAP);
  });

  it("lets only one of two use an item, and uses all or none", async () => {
    const { roomId, alice, bob, crop } = await ripe();
    await alice.client.harvest(roomId, 0, crop);
    await alice.client.plant(roomId, 1, "carrot");
    await focus(alice, roomId, 100);
    const second = id(await look(alice, roomId), 1);
    await alice.client.harvest(roomId, 1, second);
    const got = await Promise.all([alice.client.consume(roomId, [crop]), bob.client.consume(roomId, [crop])]);
    expect(got.sort()).toEqual([false, true]);
    expect(await bob.client.consume(roomId, [second, crop])).toBe(false);
    expect((await look(bob, roomId)).pantry.map((x) => x.id)).toEqual([second]);
  });

  it("clears the crop asked about, not one planted since", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.plant(roomId, 0, "tomato");
    const old = id(await look(alice, roomId));
    expect(await bob.client.clearPlot(roomId, 0, old)).toBe("cleared");
    await bob.client.plant(roomId, 0, "carrot");
    expect(await alice.client.clearPlot(roomId, 0, old)).toBe("gone");
    expect(await alice.client.water(roomId, 0, old)).toBe("gone");
    expect((await look(alice, roomId)).plots[0]!.kind).toBe("carrot");
  });

  it("keeps crops and items when their Member leaves", async () => {
    const { roomId, alice, bob, crop } = await ripe();
    await alice.client.harvest(roomId, 0, crop);
    await alice.client.plant(roomId, 3, "tomato");
    await alice.client.leaveRoom(roomId);
    const view = await look(bob, roomId);
    expect(view.pantry).toMatchObject([{ kind: "carrot", by: alice.uid }]);
    expect(view.plots[3]).toMatchObject({ kind: "tomato", by: alice.uid });
    expect(await bob.client.water(roomId, 3, id(view, 3))).not.toBe("gone");
  });
});

describe("Walking to a Plot", () => {
  it("has arrived when beside a spot someone else holds, and not at the next Plot's", async () => {
    const { roomId, alice, bob } = await two();
    const presences = [alice, bob].map((p) => p.client.connect(roomId, "desktop"));
    for (const p of presences) await p.markActive();
    for (const p of [bob, alice]) {
      await p.client.walkTo(roomId, { scene: "garden", ...plotSpot(PLOTS[1]) });
      advance(1000);
    }
    const { members } = await look(alice, roomId);
    const me = members.find((m) => m.isMe)!;
    // Moved aside, yet there.
    expect(me.where.at).not.toEqual(plotSpot(PLOTS[1]));
    expect(standsAt(me, plotSpot(PLOTS[1]))).toBe(true);
    for (const i of [0, 2, 4]) expect(standsAt(me, plotSpot(PLOTS[i]))).toBe(false);
  });
});

describe("Chores others see", () => {
  it("tells who planted, watered and harvested from what changed", async () => {
    const { roomId, alice, bob } = await two();
    const presences = [alice, bob].map((p) => p.client.connect(roomId, "desktop"));
    for (const p of presences) await p.markActive();
    await dryDay(alice, roomId);
    for (const p of presences) await p.markActive();
    for (const p of [alice, bob]) await p.client.walkTo(roomId, { scene: "garden", ...plotSpot(PLOTS[0]) });
    let before = await look(bob, roomId);
    // Side by side, not on one spot.
    const [a, b] = before.members.map((m) => m.where.at);
    expect(Math.abs(a.x - b.x) >= 14 || Math.abs(a.y - b.y) >= 10).toBe(true);
    const seen = async () => {
      const after = await look(bob, roomId);
      const chores = choresBetween(before, after);
      before = after;
      return chores;
    };
    await alice.client.plant(roomId, 0, "carrot");
    expect(await seen()).toMatchObject([{ kind: "plant", plot: 0, uid: alice.uid }]);
    await bob.client.water(roomId, 0, id(before));
    expect(await seen()).toMatchObject([{ kind: "water", plot: 0, uid: bob.uid }]);
    await focus(alice, roomId, 100);
    // Back beside the Plot after the Focus.
    for (const p of presences) await p.markActive();
    await alice.client.walkTo(roomId, { scene: "garden", ...plotSpot(PLOTS[0]) });
    await seen();
    // Bob comes to the same Plot, stands aside and harvests: it's his doing, though Alice is nearer.
    await bob.client.walkTo(roomId, { scene: "garden", ...plotSpot(PLOTS[0]) });
    await seen();
    await bob.client.harvest(roomId, 0, id(before));
    expect(await seen()).toMatchObject([{ kind: "harvest", plot: 0, uid: bob.uid }]);
    await bob.client.plant(roomId, 1, "carrot");
    await seen();
    await bob.client.clearPlot(roomId, 1, id(before, 1));
    expect(await seen()).toEqual([]);
  });
});
