import { describe, expect, it } from "vitest";
import { addDays, dayOf, weekKey, type Season } from "../src/calendar";
import { festivals } from "../src/content/festivals";
import { weekFor } from "../src/festivals";
import { advance, now, roomWith, signInAs, type Person } from "./memory-people";

const HOUR = 60 * 60_000, DAY = 24 * HOUR;
const view = (who: Person, roomId: string) => who.see(roomId, () => true);
const names = async (who: Person, roomId: string) => (await view(who, roomId)).festival?.entries.map((x) => x.uid);

/** Alice and bob, moved on to the Saturday of `season`'s week. */
async function weekend(season: Season, ...more: string[]) {
  const { roomId, people } = await roomWith("alice", "bob", ...more);
  const [alice, bob] = people;
  const { tz } = await view(alice, roomId);
  const saturday = addDays(weekFor(dayOf(now(), tz), season), 5);
  while (dayOf(now(), tz) < saturday) advance(HOUR);
  return { roomId, alice, bob, people, tz };
}
const stock = async (who: Person, roomId: string, id: string, extra: object = {}) =>
  who.store.set(`rooms/${roomId}/pantry/${id}`, { kind: "carrot", by: who.uid, at: now(), ...extra });

describe("taking part in a festival", () => {
  it("once each, at different times in the weekend, and what others gave stays to be seen", async () => {
    const { roomId, alice, bob } = await weekend("summer");
    expect((await view(bob, roomId)).festival).toMatchObject({ name: "Lantern Night", entries: [] });
    expect(await alice.client.takePart(roomId, { wish: "  a calm week " })).toBe("keepsake");
    advance(DAY);
    expect((await view(bob, roomId)).festival?.entries).toMatchObject([{ uid: alice.uid, wish: "a calm week" }]);
    expect(await bob.client.takePart(roomId, { wish: "tea" })).toBe("given");
    expect(await alice.client.takePart(roomId, { wish: "another" })).toBe("already");
    expect(await names(alice, roomId)).toEqual([alice.uid, bob.uid]);
    expect(Object.keys((await view(bob, roomId)).decorations)).toEqual(["lamp-floating"]);
    advance(DAY);
    expect((await view(bob, roomId)).festival).toBeUndefined();
    expect(await bob.client.takePart(roomId, { wish: "late" })).toBe("closed");
  });

  it("takes a Pantry item out of the Pantry, a Dish or a fish too, and one item only once", async () => {
    const { roomId, alice, bob } = await weekend("autumn");
    await stock(alice, roomId, "a".repeat(20), { kind: "perch", size: 30 });
    expect(await alice.client.takePart(roomId, { item: "a".repeat(20) })).toBe("keepsake");
    expect(await bob.client.takePart(roomId, { item: "a".repeat(20) })).toBe("gone");
    const v = await view(bob, roomId);
    expect(v.pantry).toEqual([]);
    expect(v.festival?.entries).toMatchObject([{ uid: alice.uid, kind: "perch", size: 30 }]);
  });

  it("gives the snowman a part each, and not one he has", async () => {
    const { roomId, alice, bob } = await weekend("winter");
    expect(await alice.client.takePart(roomId, { part: "hat" })).toBe("keepsake");
    expect(await bob.client.takePart(roomId, { part: "hat" })).toBe("taken");
    expect(await bob.client.takePart(roomId, { part: "scarf" })).toBe("given");
    expect((await view(alice, roomId)).festival?.entries.map((x) => x.part)).toEqual(["hat", "scarf"]);
  });

  it("keeps both of two first Members at once, and gives one keepsake", async () => {
    const { roomId, alice, bob } = await weekend("spring");
    await stock(alice, roomId, "a".repeat(20));
    await stock(alice, roomId, "b".repeat(20));
    const results = await Promise.all([alice.client.takePart(roomId, { item: "a".repeat(20) }), bob.client.takePart(roomId, { item: "b".repeat(20) })]);
    expect([...results].sort()).toEqual(["given", "keepsake"]);
    const v = await view(alice, roomId);
    expect(v.festival?.entries).toHaveLength(2);
    expect(v.pantry).toEqual([]);
    expect(Object.keys(v.decorations)).toEqual(["rug-picnic"]);
    expect(v.decorations["rug-picnic"].by).toBe(results[0] === "keepsake" ? alice.uid : bob.uid);
  });

  it("starts clean next time, a year on too, with the keepsake kept and not given again", async () => {
    const { roomId, alice, bob, tz } = await weekend("winter");
    await alice.client.takePart(roomId, { part: "hat" });
    const first = (await view(alice, roomId)).decorations["desk-snowman"];
    const week = weekKey(dayOf(now(), tz));
    for (const weeks of [4, 52]) {
      while (weekKey(dayOf(now(), tz)) < addDays(week, 7 * weeks)) advance(DAY);
      while (!(await view(alice, roomId)).festival) advance(DAY);
      expect((await view(alice, roomId)).festival).toMatchObject({ name: festivals.winter.name, entries: [] });
      expect(await bob.client.takePart(roomId, { part: "hat" })).toBe("given");
      expect((await view(alice, roomId)).decorations["desk-snowman"]).toEqual(first);
    }
  });

  it("keeps a departed Member's part all weekend, and deletes it two weeks on", async () => {
    const { roomId, alice, bob } = await weekend("summer");
    await bob.client.takePart(roomId, { wish: "goodbye" });
    await bob.client.leaveRoom(roomId);
    expect((await view(alice, roomId)).festival?.entries).toMatchObject([{ uid: bob.uid, wish: "goodbye" }]);
    expect(await alice.client.profileName(bob.uid)).toBe("Bob");
    advance(13 * DAY);
    await alice.client.trimEvents(roomId);
    expect(Object.keys((await view(alice, roomId)).festivals)).toHaveLength(1);
    advance(2 * DAY);
    await (await signInAs("alice")).client.trimEvents(roomId);
    expect((await view(alice, roomId)).festivals).toEqual({});
  });
});
