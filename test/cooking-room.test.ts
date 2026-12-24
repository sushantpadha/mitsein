import { describe, expect, it } from "vitest";
import { useClient } from "../src/client";
import { follower } from "../src/follow";
import { PANTRY_CAP } from "../src/garden/growth";
import { CAMPFIRE_SPOTS } from "../src/garden/layout";
import { thingUser } from "../src/use-things";
import { roomView, type RoomView } from "../src/view-model";
import { advance, now, roomWith, type Person } from "./memory-people";
import { waitFor } from "./shared-people";

const of = (v: RoomView, who: Person) => v.members.find((m) => m.uid === who.uid)!;
const look = (viewer: Person, roomId: string) => waitFor(viewer.client, roomId, (s) => roomView(s, viewer.uid, now()));

async function two() {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  for (const p of people) await p.client.connect(roomId, "desktop").markActive();
  return { roomId, alice, bob };
}
/** Puts an item of `kind` in the Pantry, caught or grown by `who`; its id. */
async function put(who: Person, roomId: string, kind: string, size?: number) {
  const id = who.client.newItemId(roomId);
  await who.store.set(`rooms/${roomId}/pantry/${id}`, { kind, by: who.uid, at: who.client.now(), ...(size ? { size } : {}) });
  advance(1);
  return id;
}
const pantry = async (who: Person, roomId: string) => (await look(who, roomId)).pantry.map((x) => x.id).sort();

describe("Cooking", () => {
  it("swaps the ingredients for a Dish of the cook's, found the first time", async () => {
    const { roomId, alice, bob } = await two();
    const used = [await put(bob, roomId, "tomato"), await put(alice, roomId, "carrot")];
    const spare = await put(alice, roomId, "leek");
    expect(await alice.client.cook(roomId, used)).toEqual({ result: "cooked", kind: "dish-garden-soup", first: true });
    const v = await look(bob, roomId);
    expect(v.pantry.map((x) => [x.kind, x.by])).toEqual([["dish-garden-soup", alice.uid], ["leek", alice.uid]]);
    expect(v.pantry[1].id).toBe(spare);
    expect(v.found["dish-garden-soup"]).toMatchObject({ by: alice.uid });
    expect(v.newFinds.map((f) => f.kind)).toEqual(["dish-garden-soup"]);

    const again = [await put(bob, roomId, "carrot"), await put(bob, roomId, "tomato")];
    expect(await bob.client.cook(roomId, again)).toEqual({ result: "cooked", kind: "dish-garden-soup", first: false });
    expect((await look(bob, roomId)).found["dish-garden-soup"].by).toBe(alice.uid);
  });

  it("makes a Mystery Stew of an unknown mix", async () => {
    const { roomId, alice } = await two();
    const ids = [await put(alice, roomId, "leek"), await put(alice, roomId, "grape"), await put(alice, roomId, "old-boot", 30)];
    expect(await alice.client.cook(roomId, ids)).toMatchObject({ kind: "dish-mystery-stew" });
  });

  it("when two use one item at once, one succeeds and the other loses nothing", async () => {
    const { roomId, alice, bob } = await two();
    const shared = await put(alice, roomId, "carrot");
    const [hers, his] = [await put(alice, roomId, "tomato"), await put(bob, roomId, "sunflower")];
    const got = await Promise.all([alice.client.cook(roomId, [shared, hers]), bob.client.cook(roomId, [shared, his])]);
    expect(got.map((r) => r.result).sort()).toEqual(["cooked", "gone"]);
    const winner = got[0].result === "cooked" ? 0 : 1;
    const v = await look(alice, roomId);
    expect(v.pantry).toHaveLength(2);
    expect(v.pantry.map((x) => x.id)).toContain([his, hers][winner]);
    // Nothing recorded for the Dish that wasn't made.
    expect(Object.keys(v.found)).toHaveLength(1);
  });

  it("is settled when two find the same Dish at once", async () => {
    const { roomId, alice, bob } = await two();
    const a = [await put(alice, roomId, "carrot"), await put(alice, roomId, "tomato")];
    const b = [await put(bob, roomId, "carrot"), await put(bob, roomId, "tomato")];
    const got = await Promise.all([alice.client.cook(roomId, a), bob.client.cook(roomId, b)]);
    expect(got.map((r) => r.result)).toEqual(["cooked", "cooked"]);
    expect(got.filter((r) => r.result === "cooked" && r.first)).toHaveLength(1);
    expect(await pantry(alice, roomId)).toHaveLength(2);
  });

  it("works with a full Pantry", async () => {
    const { roomId, alice } = await two();
    const ids: string[] = [];
    for (let i = 0; i < PANTRY_CAP; i++) ids.push(await put(alice, roomId, "carrot"));
    expect(await alice.client.cook(roomId, ids.slice(0, 2))).toMatchObject({ result: "cooked" });
    expect(await pantry(alice, roomId)).toHaveLength(PANTRY_CAP - 1);
  });

  it("refuses a Dish as an ingredient, one item twice, and one or four", async () => {
    const { roomId, alice } = await two();
    const ids = [await put(alice, roomId, "dish-flower-tea"), await put(alice, roomId, "carrot")];
    for (const bad of [ids, [ids[1], ids[1]], [ids[1]], [...ids, "c", "d"]]) await expect(alice.client.cook(roomId, bad)).rejects.toThrow();
    expect(await pantry(alice, roomId)).toEqual([...ids].sort());
  });

  it("makes a Dish a Letter can carry", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.cook(roomId, [await put(alice, roomId, "carrot"), await put(alice, roomId, "tomato")]);
    const [dish] = (await look(alice, roomId)).pantry;
    expect(await alice.client.sendLetter(roomId, bob.uid, "Soup!", dish.id)).toBe("sent");
    advance(72 * 3_600_000);
    const [letter] = (await look(bob, roomId)).letters;
    expect(await bob.client.readLetter(roomId, letter.id)).toMatchObject({ item: { kind: "dish-garden-soup", by: alice.uid } });
  });
});

describe("Cooks", () => {
  it("don't move when another stops, and come back to their own spot", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.startBreak(roomId, "cook");
    await bob.client.startBreak(roomId, "cook");
    const at = async (who: Person) => of(await look(who, roomId), who).where.at;
    await alice.client.setBreakActivity(roomId, "couch");
    expect(await at(bob)).toEqual(CAMPFIRE_SPOTS[1]);
    await alice.client.setBreakActivity(roomId, "cook");
    expect([await at(alice), await at(bob)]).toEqual(CAMPFIRE_SPOTS.slice(0, 2));
    await alice.client.leaveRoom(roomId);
    expect(await at(bob)).toEqual(CAMPFIRE_SPOTS[1]);
    expect(await bob.store.get(`rooms/${roomId}/cooking/${alice.uid}`)).toBeNull();
  });

  it("stand at spots of their own round the Campfire, the same for both", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.startBreak(roomId, "cook");
    await bob.client.startBreak(roomId, "cook");
    for (const viewer of [alice, bob]) {
      const v = await look(viewer, roomId);
      const where = [alice, bob].map((p) => of(v, p).where);
      expect(where.map((w) => [w.scene, w.pose])).toEqual([["garden", "cook"], ["garden", "cook"]]);
      expect(where.map((w) => w.at)).toEqual(CAMPFIRE_SPOTS.slice(0, 2));
    }
    await alice.client.stopTimer(roomId);
    expect(of(await look(bob, roomId), alice).where.pose).toBe("desk");
  });

  it("are joined at the fire by a Follower", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.startBreak(roomId, "cook");
    await bob.client.joinBreak(roomId, alice.uid);
    const f = follower();
    const v = await look(bob, roomId);
    f.see(of(v, alice), null);
    const step = f.step(of(v, bob), of(v, alice));
    expect(step).toEqual({ activity: "cook" });
    await bob.client.setBreakActivity(roomId, "cook");
    const after = await look(alice, roomId);
    expect(of(after, bob).where.at).not.toEqual(of(after, alice).where.at);
  });

  it("start from the Campfire: a Break is offered with no timer, and nothing happens in a Focus", async () => {
    const { roomId, alice, bob } = await two();
    useClient(alice.client);
    const did: string[] = [];
    let take = () => {};
    let view = await look(alice, roomId);
    const user = thingUser({
      roomId,
      view: () => view,
      offer: (t, start) => (did.push(`offer ${t.label}`), (take = start)),
      refill: { mug: () => {}, bottle: () => {} },
      radio: () => {},
      arcade: () => {},
      kick: () => {},
      cook: () => did.push("cook"),
      onuse: () => {},
    });
    const use = async () => ((view = await look(alice, roomId)), user.use("campfire"));
    await use();
    take();
    await bob.see(roomId, (v) => of(v, alice).activity === "cook");
    await use();
    await alice.client.setBreakActivity(roomId, "couch");
    await use();
    await bob.see(roomId, (v) => of(v, alice).activity === "cook");
    await alice.client.startFocus(roomId);
    await use();
    expect(did).toEqual(["offer Campfire", "cook", "cook", "cook"]);
    expect(of(await look(bob, roomId), alice).where.pose).toBe("desk");
  });
});
