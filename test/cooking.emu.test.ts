import { ref, remove, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs, type Person } from "./people";

const denied = /permission/i;
const [one, two_, three, dish, other] = ["a", "b", "c", "d", "e"].map((c) => c.repeat(20));

async function two() {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  return { roomId, alice, bob, mallory: await signInAs("mallory") };
}
const at = (who: Person, roomId: string, path: string) => ref(who.db, `rooms/${roomId}/${path}`);
/** A catch of `who`'s under `id`: the one Pantry item that can be made from nothing. */
const stock = (who: Person, roomId: string, id: string) => set(at(who, roomId, `pantry/${id}`), { kind: "pike", by: who.uid, at: serverTimestamp(), size: 60 });
const made = (by: Person, over: Record<string, unknown> = {}) => ({ kind: "dish-skewers", by: by.uid, at: serverTimestamp(), used1: one, used2: two_, ...over });
/** The write cooking makes: the Dish under `id`, and the items it says it used gone. */
const cook = (who: Person, roomId: string, value: Record<string, unknown>, gone = [one, two_], id = dish) =>
  update(ref(who.db, `rooms/${roomId}`), { ...Object.fromEntries(gone.map((x) => [`pantry/${x}`, null])), [`pantry/${id}`]: value });
/** Alice on a cooking Break with three fish in the Pantry. */
async function ready() {
  const room = await two();
  const { roomId, alice } = room;
  for (const id of [one, two_, three]) await stock(alice, roomId, id);
  await alice.client.startBreak(roomId, "cook");
  return room;
}

describe("Cooking rules", () => {
  it("a round trip: cooked, seen by the other, sent in a Letter", async () => {
    const { roomId, alice, bob } = await two();
    for (const id of [one, two_]) await stock(bob, roomId, id);
    await alice.client.startBreak(roomId, "cook");
    expect(await alice.client.cook(roomId, [one, two_])).toEqual({ result: "cooked", kind: "dish-skewers", first: true });
    const v = await bob.see(roomId, (v) => v.pantry.length === 1 && v.found["dish-skewers"]?.by === alice.uid);
    expect(await alice.client.cook(roomId, [one, two_])).toEqual({ result: "gone" });
    expect(await alice.client.sendLetter(roomId, bob.uid, "Dinner", v.pantry[0].id)).toBe("sent");
    await alice.client.leaveRoom(roomId);
    await bob.client.leaveRoom(roomId);
  });

  it("take a Dish of three, and count it in the Collection from the Pantry", async () => {
    const { roomId, alice, bob } = await ready();
    await cook(alice, roomId, made(alice, { kind: "dish-mystery-stew", used3: three }), [one, two_, three]);
    const v = await bob.see(roomId, (v) => v.pantry.length === 1);
    await bob.client.backfillFinds(roomId, v.pantry, v.found);
    await bob.see(roomId, (v) => v.found["dish-mystery-stew"]?.by === alice.uid);
    await remove(at(bob, roomId, `pantry/${dish}`));
  });

  it("need what goes in to leave the Pantry in the same write", async () => {
    const { roomId, alice } = await ready();
    for (const [value, gone] of [
      [made(alice), []],
      [made(alice), [one]],
      [made(alice, { used2: one }), [one]],
      [made(alice, { used2: other }), [one]],
      [made(alice, { used3: three }), [one, two_]],
      [made(alice, { used3: one }), [one, two_]],
      [{ kind: "dish-skewers", by: alice.uid, at: serverTimestamp() }, [one, two_]],
      [{ kind: "dish-skewers", by: alice.uid, at: serverTimestamp(), used1: one }, [one]],
      // Not an item's id, though it reads the same child.
      [made(alice, { used2: `${one}/` }), [one]],
      [made(alice, { used1: `${one}/` }), [one, two_]],
      [made(alice, { used3: `${three}/` }), [one, two_, three]],
    ] as [Record<string, unknown>, string[]][])
      await expect(cook(alice, roomId, value, gone), `${JSON.stringify(value)} ${gone.length}`).rejects.toThrow(denied);
    // One item can't go into two pots.
    await cook(alice, roomId, made(alice));
    await expect(cook(alice, roomId, made(alice, { used2: three }), [one, three], other)).rejects.toThrow(denied);
  });

  it("make a Dish only as me, now, of a `dish-` kind, on a cooking Break", async () => {
    const { roomId, alice, bob, mallory } = await ready();
    for (const value of [
      made(alice, { kind: "skewers" }),
      made(alice, { kind: "dish-Bad!" }),
      made(alice, { kind: `dish-${"x".repeat(20)}` }),
      made(alice, { by: bob.uid }),
      made(alice, { at: 5 }),
      made(alice, { size: 3 }),
      made(alice, { extra: 1 }),
    ])
      await expect(cook(alice, roomId, value), JSON.stringify(value)).rejects.toThrow(denied);
    // Bob has no Break, then one doing something else.
    await expect(cook(bob, roomId, made(bob))).rejects.toThrow(denied);
    await bob.client.startBreak(roomId);
    await expect(cook(bob, roomId, made(bob))).rejects.toThrow(denied);
    await expect(cook(mallory, roomId, made(mallory))).rejects.toThrow(denied);
    await cook(alice, roomId, made(alice));
  });

  it("refuse a Dish as an ingredient, and never change one", async () => {
    const { roomId, alice } = await ready();
    await cook(alice, roomId, made(alice));
    await expect(cook(alice, roomId, made(alice, { used1: dish, used2: three }), [dish, three], other)).rejects.toThrow(denied);
    for (const [field, value] of [["kind", "dish-leek-pie"], ["used1", three], ["used3", three]]) await expect(set(at(alice, roomId, `pantry/${dish}/${field}`), value), field).rejects.toThrow(denied);
    // A catch can't carry a Dish's fields.
    await expect(set(at(alice, roomId, `pantry/${other}`), { kind: "pike", by: alice.uid, at: serverTimestamp(), size: 60, used1: one })).rejects.toThrow(denied);
    await remove(at(alice, roomId, `pantry/${dish}`));
  });

  it("take no dish with a size, as a catch has", async () => {
    const { roomId, alice } = await two();
    await expect(set(at(alice, roomId, `pantry/${one}`), { kind: "dish-skewers", by: alice.uid, at: serverTimestamp(), size: 60 })).rejects.toThrow(denied);
  });

  it("let a Member write only their own cooking spot, in shape", async () => {
    const { roomId, alice, bob, mallory } = await two();
    const mine = `cooking/${alice.uid}`;
    const spot = (over: Record<string, unknown> = {}) => ({ spot: 0, at: serverTimestamp(), ...over });
    await expect(set(at(bob, roomId, mine), spot())).rejects.toThrow(denied);
    await expect(set(at(mallory, roomId, `cooking/${mallory.uid}`), spot())).rejects.toThrow(denied);
    for (const bad of [spot({ spot: 4 }), spot({ spot: 0.5 }), spot({ at: 5 }), spot({ extra: 1 }), { spot: 0 }]) await expect(set(at(alice, roomId, mine), bad), JSON.stringify(bad)).rejects.toThrow(denied);
    await set(at(alice, roomId, mine), spot());
    await expect(remove(at(bob, roomId, mine))).rejects.toThrow(denied);
    await alice.client.leaveRoom(roomId);
  });

  it("take the cook activity only on a Break", async () => {
    const { roomId, alice } = await two();
    await alice.client.startFocus(roomId);
    await expect(set(at(alice, roomId, `timers/${alice.uid}/activity`), "cook")).rejects.toThrow(denied);
  });
});
