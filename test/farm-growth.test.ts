// What the Farm's animals give and eat: how that is worked out, and the writes, races included.
import { describe, expect, it } from "vitest";
import { animals, foodOf, species, type AnimalId } from "../src/content/animals";
import { crops } from "../src/content/crops";
import { goods } from "../src/content/goods";
import { farmClient } from "../src/farm/client";
import { feeds, mealFor, raise, type RawAnimal } from "../src/farm/growth";
import { PANTRY_CAP } from "../src/garden/growth";
import { increment } from "../src/store";
import { roomView } from "../src/view-model";
import { advance, now, roomWith, type Person } from "./memory-people";
import { waitFor } from "./shared-people";

const DAY = 86_400_000;
const of = (id: AnimalId) => animals.find((a) => a.id === id)!;
const look = (viewer: Person, roomId: string) => waitFor(viewer.client, roomId, (s) => roomView(s, viewer.uid, now()));
const animal = async (viewer: Person, roomId: string, id: AnimalId) => (await look(viewer, roomId)).animals.find((a) => a.id === id)!;
const focus = (who: Person, roomId: string, minutes: number) => who.store.set(`rooms/${roomId}/focusTotal`, increment(minutes));

async function two() {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  for (const p of people) await p.client.connect(roomId, "desktop").markActive();
  return { roomId, alice, bob };
}
/** Puts `kind` in the Pantry, grown by `who`. */
async function stock(who: Person, roomId: string, kind: string, more: object = {}) {
  const id = who.client.newItemId(roomId);
  await who.store.set(`rooms/${roomId}/pantry/${id}`, { kind, by: who.uid, at: now(), ...more });
  return id;
}

describe("How an animal grows", () => {
  const at = (raw: RawAnimal | null, focusTotal: number, day = "2026-05-04") => raise(of("cow-1"), raw, { day, focusTotal });

  it("is the Room's Focus since it last gave something, less its feedings", () => {
    expect([0, 50, 199, 200, 5000].map((t) => at(null, t).left)).toEqual([200, 150, 1, 0, 0]);
    const raw = { n: 2, focus: 1000, last: "x" };
    expect([1000, 1199, 1200].map((t) => at(raw, t).ready)).toEqual([false, false, true]);
    expect(at({ ...raw, boost: 60 }, 1100).left).toBe(40);
    expect(at({ ...raw, boost: 60 }, 1140).ready).toBe(true);
    // A total read before the last collecting's never makes it wait longer.
    expect(at(raw, 900).left).toBe(200);
  });

  it("is young until it first has something to give, and never again", () => {
    expect([at(null, 0), at(null, 199), at(null, 200), at({ n: 0, focus: 0, boost: 40 }, 100), at({ n: 1, focus: 200, last: "x" }, 200)].map((a) => a.young)).toEqual([true, true, false, true, false]);
  });

  it("knows only the day from the date: whether it was fed", () => {
    const raw = { n: 0, focus: 0, boost: 20, fedOn: "2026-05-04", fedBy: "u" };
    expect([at(raw, 0).fed, at(raw, 0, "2026-05-05").fed, at(null, 0).fed]).toEqual([true, false, false]);
    expect(at(raw, 0, "2036-05-05").left).toBe(at(raw, 0).left);
  });

  it("gives an egg, milk and wool after 100, 200 and 360 minutes", () => {
    expect(Object.values(species).map((s) => [s.gives, s.minutes])).toEqual([["egg", 100], ["milk", 200], ["wool", 360]]);
    expect(animals.map((a) => a.species).sort()).toEqual(["cow", "cow", "hen", "hen", "hen", "sheep", "sheep"]);
  });

  it("offers only what is safe: never leek, tulip or snowdrop, nor a fish, a Dish or another animal's gift", () => {
    for (const a of animals) {
      for (const never of ["leek", "tulip", "snowdrop", "dish-salad", "perch", ...Object.keys(goods)]) expect(mealFor(a, never), `${a.name} ${never}`).toBe(0);
      expect(foodOf(a).every((k) => k in crops)).toBe(true);
      expect(foodOf(a), a.name).toContain(a.favourite);
      expect(mealFor(a, a.favourite)).toBe(feeds.favourite);
      expect(foodOf(a).filter((k) => k !== a.favourite).every((k) => mealFor(a, k) === feeds.any)).toBe(true);
      // Something every season can grow, or has kept.
      expect(foodOf(a)).toContain("carrot");
    }
    expect(foodOf(of("sheep-1"))).not.toContain("corn");
    expect(feeds).toEqual({ any: 20, favourite: 40 });
  });
});

describe("Collecting", () => {
  it("puts one item in the Pantry, by whoever collected it, and starts the next", async () => {
    const { roomId, alice, bob } = await two();
    expect(await alice.client.collect(roomId, "sheep-1", 0)).toBe("unready");
    await focus(alice, roomId, 360);
    for (const [id, kind] of [["hen-1", "egg"], ["cow-1", "milk"], ["sheep-1", "wool"]] as const) {
      expect(await alice.client.collect(roomId, id, 0)).toBe("collected");
      const v = await look(bob, roomId);
      expect(v.pantry[0]).toMatchObject({ kind, by: alice.uid, from: id });
      expect(v.found[kind]).toMatchObject({ by: alice.uid });
      expect(await animal(bob, roomId, id)).toMatchObject({ n: 1, ready: false, young: false, left: species[of(id).species].minutes, last: v.pantry[0].id });
    }
    // Any of them again, only after more Focus.
    expect(await bob.client.collect(roomId, "hen-1", 1)).toBe("unready");
    await focus(alice, roomId, 100);
    expect(await bob.client.collect(roomId, "hen-1", 1)).toBe("collected");
    expect((await look(alice, roomId)).pantry).toHaveLength(4);
  });

  it("waits as long as it takes, one at a time, whatever the clock says", async () => {
    const { roomId, alice } = await two();
    const before = await animal(alice, roomId, "hen-2");
    advance(400 * DAY);
    expect(await animal(alice, roomId, "hen-2")).toMatchObject({ left: before.left, ready: false, young: true });
    await focus(alice, roomId, 1000);
    advance(400 * DAY);
    expect(await alice.client.collect(roomId, "hen-2", 0)).toBe("collected");
    expect((await look(alice, roomId)).pantry).toHaveLength(1);
    expect(await alice.client.collect(roomId, "hen-2", 1)).toBe("unready");
  });

  it("of two at once, one lands and the other is told", async () => {
    const { roomId, alice, bob } = await two();
    await focus(alice, roomId, 200);
    const got = await Promise.all([alice.client.collect(roomId, "cow-1", 0), bob.client.collect(roomId, "cow-1", 0)]);
    expect(got.sort()).toEqual(["collected", "gone"]);
    const v = await look(bob, roomId);
    expect(v.pantry).toHaveLength(1);
    expect(v.animals.find((a) => a.id === "cow-1")!.n).toBe(1);
    // Pressing twice, too.
    expect(await alice.client.collect(roomId, "cow-1", 0)).toBe("gone");
  });

  it("with a full Pantry leaves it waiting", async () => {
    const { roomId, alice } = await two();
    await focus(alice, roomId, 100);
    let last = "";
    for (let i = 0; i < PANTRY_CAP; i++) last = await stock(alice, roomId, "carrot");
    expect(await alice.client.collect(roomId, "hen-1", 0)).toBe("full");
    expect(await animal(alice, roomId, "hen-1")).toMatchObject({ n: 0, ready: true });
    await alice.client.consume(roomId, [last]);
    expect(await alice.client.collect(roomId, "hen-1", 0)).toBe("collected");
  });

  it("goes through though a Focus is logged while collecting", async () => {
    const { roomId, alice, bob } = await two();
    await focus(alice, roomId, 100);
    let once = true;
    // Between the read and the write, bob's Focus gets in.
    const get = async (path: string) => {
      const value = await alice.store.get(path);
      if (once && path.endsWith("/pantry")) ((once = false), await focus(bob, roomId, 25));
      return value;
    };
    expect(await farmClient({ ...alice.store, get }, () => alice.uid).collect(roomId, "hen-1", 0)).toBe("collected");
    expect(await alice.store.get(`rooms/${roomId}/farm/hen-1/focus`)).toBe(125);
  });
});

describe("Feeding", () => {
  it("uses up one item, once a day for each animal, and more for its favourite", async () => {
    const { roomId, alice, bob } = await two();
    const [corn, carrot, more] = [await stock(alice, roomId, "corn"), await stock(alice, roomId, "carrot"), await stock(alice, roomId, "carrot")];
    expect(await alice.client.feed(roomId, "cow-1", carrot)).toBe("fed");
    expect(await animal(bob, roomId, "cow-1")).toMatchObject({ left: 160, fed: true, fedBy: alice.uid, young: true, n: 0 });
    expect(await bob.client.feed(roomId, "cow-1", corn)).toBe("done");
    expect((await look(bob, roomId)).pantry.map((x) => x.id).sort()).toEqual([corn, more].sort());
    // Another animal, the same day.
    expect(await bob.client.feed(roomId, "cow-2", more)).toBe("fed");
    expect((await animal(bob, roomId, "cow-2")).left).toBe(180);
    advance(DAY);
    expect(await bob.client.feed(roomId, "cow-1", corn)).toBe("fed");
    expect(await animal(bob, roomId, "cow-1")).toMatchObject({ left: 140, fedBy: bob.uid });
    expect((await look(bob, roomId)).pantry).toEqual([]);
  });

  it("counts toward what comes next, and one feeding a day stands over a collecting", async () => {
    const { roomId, alice } = await two();
    const [one, two_, three] = [await stock(alice, roomId, "carrot"), await stock(alice, roomId, "carrot"), await stock(alice, roomId, "carrot")];
    await focus(alice, roomId, 80);
    expect(await alice.client.feed(roomId, "hen-1", one)).toBe("fed");
    // The last minutes: it is ready, so a snack would count for nothing and isn't taken.
    advance(DAY);
    expect(await alice.client.feed(roomId, "hen-1", two_)).toBe("ready");
    expect(await alice.client.collect(roomId, "hen-1", 0)).toBe("collected");
    expect((await animal(alice, roomId, "hen-1")).left).toBe(100);
    expect(await alice.client.feed(roomId, "hen-1", two_)).toBe("fed");
    await focus(alice, roomId, 80);
    expect(await alice.client.collect(roomId, "hen-1", 1)).toBe("collected");
    expect(await alice.client.feed(roomId, "hen-1", three)).toBe("done");
    expect(await animal(alice, roomId, "hen-1")).toMatchObject({ left: 100, fed: true });
  });

  it("follows a change of the Room's time zone: once more if the day moves forward, none on the way back, and growth stays", async () => {
    const { roomId, alice, bob } = await two();
    const [one, two_, three] = [await stock(alice, roomId, "carrot"), await stock(alice, roomId, "carrot"), await stock(alice, roomId, "carrot")];
    await focus(alice, roomId, 50);
    // 26 hours apart, so the second is always at least a day ahead.
    const behind = "Etc/GMT+12", ahead = "Pacific/Kiritimati";
    /** Alice changes the zone; what Bob's open screen then shows. */
    const move = async (tz: string) => (await alice.client.setTimeZone(roomId, tz), (await bob.see(roomId, (v) => v.tz === tz, now)).animals.find((a) => a.id === "sheep-1")!);
    await move(behind);
    expect(await alice.client.feed(roomId, "sheep-1", one)).toBe("fed");
    const { left } = await animal(bob, roomId, "sheep-1");
    expect(await move(ahead)).toMatchObject({ fed: false, left });
    expect(await bob.client.feed(roomId, "sheep-1", two_)).toBe("fed");
    const after = (await animal(bob, roomId, "sheep-1")).left;
    expect(after).toBeLessThan(left);
    // Back a day: it stays fed until the Room's day passes the one it was fed on.
    expect(await move(behind)).toMatchObject({ fed: true, left: after });
    expect(await bob.client.feed(roomId, "sheep-1", three)).toBe("done");
    expect(await move(ahead)).toMatchObject({ fed: true, left: after });
    await move(behind);
    advance(3 * DAY);
    expect(await animal(bob, roomId, "sheep-1")).toMatchObject({ fed: false, left: after });
    expect(await bob.client.feed(roomId, "sheep-1", three)).toBe("fed");
  });

  it("takes nothing that isn't good for it", async () => {
    const { roomId, alice } = await two();
    for (const [id, kind, more] of [["cow-1", "leek"], ["hen-1", "tulip"], ["sheep-1", "snowdrop"], ["sheep-1", "corn"], ["cow-1", "carrot", { size: 8 }]] as [AnimalId, string, object?][]) {
      const item = await stock(alice, roomId, kind, more);
      await expect(alice.client.feed(roomId, id, item), kind).rejects.toThrow("not good for it");
      expect(await alice.store.get(`rooms/${roomId}/pantry/${item}`)).not.toBeNull();
    }
    expect(await alice.store.get(`rooms/${roomId}/farm`)).toBeNull();
  });

  it("of two at once, one lands: on one animal, and with one item", async () => {
    const { roomId, alice, bob } = await two();
    const [a, b] = [await stock(alice, roomId, "carrot"), await stock(bob, roomId, "pumpkin")];
    const same = await Promise.all([alice.client.feed(roomId, "cow-1", a), bob.client.feed(roomId, "cow-1", b)]);
    expect(same.sort()).toEqual(["done", "fed"]);
    const [left] = (await look(alice, roomId)).pantry;
    const shared = await Promise.all([alice.client.feed(roomId, "sheep-1", left.id), bob.client.feed(roomId, "sheep-2", left.id)]);
    expect(shared.sort()).toEqual(["fed", "gone"]);
    const v = await look(alice, roomId);
    expect(v.pantry).toEqual([]);
    expect(v.animals.filter((x) => x.fed)).toHaveLength(2);
  });
});
