import { ref, remove, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs, type Person } from "./people";

const denied = /permission/i;
const [one, two_, dish, event, other] = ["a", "b", "c", "d", "e"].map((c) => c.repeat(20));

const at = (who: Person, roomId: string, path: string) => ref(who.db, `rooms/${roomId}/${path}`);
const stock = (who: Person, roomId: string, id: string) => set(at(who, roomId, `pantry/${id}`), { kind: "pike", by: who.uid, at: serverTimestamp(), size: 60 });
/** A Room with a cooked Dish under `dish`. Nobody is connected. */
async function ready() {
  const { roomId, people } = await roomWith("alice", "bob", "cara");
  const [alice, bob, cara] = people;
  for (const id of [one, two_]) await stock(alice, roomId, id);
  await alice.client.startBreak(roomId, "cook");
  await update(ref(alice.db, `rooms/${roomId}`), { [`pantry/${one}`]: null, [`pantry/${two_}`]: null, [`pantry/${dish}`]: { kind: "dish-skewers", by: alice.uid, at: serverTimestamp(), used1: one, used2: two_ } });
  return { roomId, alice, bob, cara, mallory: await signInAs("mallory") };
}
const onDesk = (by: Person, over: Record<string, unknown> = {}) => ({ id: dish, kind: "dish-skewers", from: by.uid, at: serverTimestamp(), bites: 3, ...over });
const told = (by: Person, to: Person, over: Record<string, unknown> = {}) =>
  Object.fromEntries(Object.entries({ type: "physical", from: by.uid, to: to.uid, kind: "serve", dish: "dish-skewers", at: serverTimestamp(), ...over }).filter(([, v]) => v !== undefined));
/** The write serving makes; `over` changes or drops parts of it. */
const serve = (by: Person, to: Person, roomId: string, over: Record<string, unknown> = {}) => {
  const changes: Record<string, unknown> = { [`pantry/${dish}`]: null, [`dishes/${to.uid}`]: onDesk(by), [`events/${event}`]: told(by, to), ...over };
  for (const k of Object.keys(changes)) if (changes[k] === undefined) delete changes[k];
  return update(ref(by.db, `rooms/${roomId}`), changes);
};

describe("Serve rules", () => {
  it("a round trip: served to someone Offline, eaten in three bites", async () => {
    const { roomId, alice, bob } = await ready();
    expect(await alice.client.serve(roomId, bob.uid, dish)).toBe("served");
    await bob.see(roomId, (v) => v.physical[0]?.kind === "serve" && v.members.some((m) => m.uid === bob.uid && m.dish?.bites === 3) && !v.pantry.length);
    for (const left of [2, 1, 0]) {
      await bob.client.bite(roomId);
      await alice.see(roomId, (v) => (v.members.find((m) => m.uid === bob.uid)!.dish?.bites ?? 0) === left);
    }
    // With nothing on the Desk, a bite is nothing.
    await bob.client.bite(roomId);
    await bob.client.leaveRoom(roomId);
    await alice.client.leaveRoom(roomId);
  });

  it("serve myself, with no event", async () => {
    const { roomId, alice } = await ready();
    expect(await alice.client.serve(roomId, alice.uid, dish)).toBe("served");
    await alice.client.leaveRoom(roomId);
  });

  it("refuse the second of two for one Dish, and for one Desk, leaving the Pantry as it was", async () => {
    const { roomId, alice, bob, cara } = await ready();
    await serve(alice, bob, roomId);
    await expect(serve(cara, alice, roomId, { [`events/${event}`]: undefined, [`events/${other}`]: told(cara, alice) })).rejects.toThrow(denied);
    await stock(cara, roomId, one);
    await stock(cara, roomId, two_);
    await cara.client.startBreak(roomId, "cook");
    await update(ref(cara.db, `rooms/${roomId}`), { [`pantry/${one}`]: null, [`pantry/${two_}`]: null, [`pantry/${other}`]: { kind: "dish-skewers", by: cara.uid, at: serverTimestamp(), used1: one, used2: two_ } });
    expect(await cara.client.serve(roomId, bob.uid, other)).toBe("taken");
    await expect(serve(cara, bob, roomId, { [`pantry/${dish}`]: undefined, [`pantry/${other}`]: null, [`dishes/${bob.uid}`]: onDesk(cara, { id: other }), [`events/${event}`]: undefined })).rejects.toThrow(denied);
    await cara.see(roomId, (v) => v.pantry.length === 1);
  });

  it("need the Dish to leave the Pantry, whole and unchanged, in the same write", async () => {
    const { roomId, alice, bob, mallory } = await ready();
    const desk = `dishes/${bob.uid}`;
    for (const over of [
      { [`pantry/${dish}`]: undefined },
      { [desk]: onDesk(alice, { id: other }) },
      { [desk]: onDesk(alice, { id: `${dish}/` }) },
      { [desk]: onDesk(alice, { kind: "dish-leek-pie" }), [`events/${event}`]: told(alice, bob, { dish: "dish-leek-pie" }) },
      { [desk]: onDesk(alice, { bites: 9 }) },
      { [desk]: onDesk(alice, { bites: 2 }) },
      { [desk]: onDesk(alice, { from: bob.uid }) },
      { [desk]: onDesk(alice, { at: 5 }) },
      { [desk]: onDesk(alice, { extra: 1 }) },
      { [`events/${event}`]: told(alice, bob, { dish: "dish-leek-pie" }) },
      { [`events/${event}`]: told(alice, bob, { dish: undefined }) },
      { [desk]: undefined },
    ])
      await expect(serve(alice, bob, roomId, over), JSON.stringify(over)).rejects.toThrow(denied);
    // Not a Dish, not a Member, not from one.
    await stock(alice, roomId, one);
    await expect(update(ref(alice.db, `rooms/${roomId}`), { [`pantry/${one}`]: null, [desk]: onDesk(alice, { id: one, kind: "pike" }) })).rejects.toThrow(denied);
    await expect(serve(alice, mallory, roomId, { [`events/${event}`]: undefined })).rejects.toThrow(denied);
    await expect(serve(mallory, bob, roomId)).rejects.toThrow(denied);
    await serve(alice, bob, roomId);
  });

  it("let only the owner eat it, a bite at a time", async () => {
    const { roomId, alice, bob, cara } = await ready();
    await serve(alice, bob, roomId);
    const bites = `dishes/${bob.uid}/bites`;
    for (const who of [alice, cara]) {
      await expect(set(at(who, roomId, bites), 2)).rejects.toThrow(denied);
      await expect(remove(at(who, roomId, `dishes/${bob.uid}`))).rejects.toThrow(denied);
    }
    for (const bad of [3, 1, 0, 4]) await expect(set(at(bob, roomId, bites), bad), String(bad)).rejects.toThrow(denied);
    await expect(set(at(bob, roomId, `dishes/${bob.uid}/kind`), "dish-leek-pie")).rejects.toThrow(denied);
    await set(at(bob, roomId, bites), 2);
  });
});
