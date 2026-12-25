import { ref, remove, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs, type Person } from "./people";

const denied = /permission/i;

describe("The Farm's rules", () => {
  it("let a Member show what they do with an animal, only as themselves", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.playWith(roomId, "cow-1", "pet");
    await alice.client.playWith(roomId, "cow-1", "play");
    const mine = `rooms/${roomId}/farmPlay/${alice.uid}`;
    const good = { animal: "cow-1", kind: "pet", at: serverTimestamp() };
    await expect(set(ref(bob.db, mine), good)).rejects.toThrow(denied);
    const mallory = await signInAs("mallory");
    await expect(set(ref(mallory.db, `rooms/${roomId}/farmPlay/${mallory.uid}`), good)).rejects.toThrow(denied);
    for (const bad of [{ ...good, animal: "dragon" }, { ...good, animal: 1 }, { ...good, kind: "ride" }, { ...good, at: 5 }, { animal: "cow-1", kind: "pet" }, { ...good, extra: 1 }, "pet"])
      await expect(set(ref(alice.db, mine), bad), JSON.stringify(bad)).rejects.toThrow(denied);
    // It leaves with them.
    await alice.client.leaveRoom(roomId);
    await bob.see(roomId, (v) => !v.farmPlay[alice.uid]);
  });

  it("a throw counts once for its thrower too, with the server's time and never their own guess", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const seen = new Set<number>();
    let stop = () => {};
    await new Promise<void>((loaded) => (stop = alice.client.subscribe(roomId, (s) => (s.throws!.forEach((t) => seen.add(t.at)), loaded()))));
    await alice.client.playWith(roomId, "cow-1", "play");
    const { at } = await alice.store.get(`rooms/${roomId}/farmPlay/${alice.uid}`);
    expect([...seen]).toEqual([at]);
    stop();
    expect((await bob.see(roomId, (v) => v.throws.length === 1)).throws).toEqual([{ uid: alice.uid, animal: "cow-1", at }]);
  });

  it("let a Member name an animal for the Room, and count a day toward their own bond once, never downward", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const mallory = await signInAs("mallory");
    const room = `rooms/${roomId}`;
    await alice.client.nameAnimal(roomId, "cow-1", "Biscuit");
    await bob.client.nameAnimal(roomId, "cow-1", "");
    await expect(set(ref(mallory.db, `${room}/petNames/cow-1`), "Mine")).rejects.toThrow(denied);
    for (const bad of ["", "x".repeat(17), 7, { first: "a" }]) await expect(set(ref(alice.db, `${room}/petNames/cow-1`), bad), JSON.stringify(bad)).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `${room}/petNames/dragon`), "Smaug")).rejects.toThrow(denied);

    await alice.client.playWith(roomId, "cow-1", "pet");
    await alice.client.playWith(roomId, "cow-1", "pet");
    const mine = `${room}/bonds/${alice.uid}/cow-1`;
    const today = (await alice.store.get(mine)).day as number;
    expect((await alice.store.get(mine)).days).toBe(1);
    for (const bad of [{ days: 2, day: today }, { days: 3, day: today + 1 }, { days: 2, day: today + 9 }, { days: 1, day: today + 1 }, { days: 2 }])
      await expect(set(ref(alice.db, mine), bad), JSON.stringify(bad)).rejects.toThrow(denied);
    await expect(remove(ref(alice.db, mine))).rejects.toThrow(denied);
    await expect(set(ref(bob.db, mine), { days: 2, day: today + 1 })).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `${room}/bonds/${alice.uid}/cow-2`), { days: 1, day: today - 9 })).rejects.toThrow(denied);
  });

  it("let a Member pick what those on the Couch do, only in their own name", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const mallory = await signInAs("mallory");
    const path = `rooms/${roomId}/cuddle`;
    await alice.client.setCuddle(roomId, "blanket");
    await bob.client.setCuddle(roomId, "hands");
    const good = { kind: "lean", by: alice.uid, at: serverTimestamp() };
    await expect(set(ref(mallory.db, path), { ...good, by: mallory.uid })).rejects.toThrow(denied);
    for (const bad of [{ ...good, kind: "wrestle" }, { ...good, by: bob.uid }, { ...good, at: 5 }, { ...good, extra: 1 }, { kind: "lean" }, "lean"])
      await expect(set(ref(alice.db, path), bad), JSON.stringify(bad)).rejects.toThrow(denied);
    await alice.client.setCuddle(roomId, null);
    expect(await bob.store.get(path)).toBeNull();
  });

  const id = (c: string) => c.repeat(20);
  async function farm() {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    return { roomId, alice, bob, mallory: await signInAs("mallory"), room: ref(alice.db, `rooms/${roomId}`) };
  }
  /** `who` logs `minutes` of Focus by writing the total, which the rules let a Member raise by 180 at most. */
  const grow = async (who: Person, roomId: string, minutes: number) => {
    const from = (await who.store.get(`rooms/${roomId}/focusTotal`)) ?? 0;
    for (let t = from; t < from + minutes; ) await set(ref(who.db, `rooms/${roomId}/focusTotal`), (t = Math.min(from + minutes, t + 180)));
  };
  /** A carrot from a Plot into the Pantry, under its own id. */
  async function carrot(who: Person, roomId: string, i = 0) {
    await who.client.plant(roomId, i, "carrot");
    const crop = (await who.store.get(`rooms/${roomId}/plots/${i}`)).id;
    await grow(who, roomId, 100);
    expect(await who.client.harvest(roomId, i, crop)).toBe("harvested");
    return crop as string;
  }

  it("a round trip: feed, collect, and the first find, seen by the other Member", async () => {
    const { roomId, alice, bob } = await farm();
    const item = await carrot(alice, roomId);
    expect(await bob.client.feed(roomId, "cow-1", item)).toBe("fed");
    await alice.see(roomId, (v) => v.animals.some((a) => a.id === "cow-1" && a.fedBy === bob.uid && a.left === 60) && !v.pantry.length);
    const again = await carrot(alice, roomId);
    expect(await alice.client.feed(roomId, "cow-1", again)).toBe("done");
    expect(await alice.client.collect(roomId, "cow-1", 0)).toBe("collected");
    await bob.see(roomId, (v) => v.pantry.some((x) => x.kind === "milk" && x.by === alice.uid) && v.found.milk?.by === alice.uid && v.animals.some((a) => a.id === "cow-1" && a.n === 1 && a.left === 200 && a.fed));
    expect(await bob.client.feed(roomId, "cow-1", again)).toBe("done");
    expect(await bob.client.collect(roomId, "cow-1", 0)).toBe("gone");
  });

  it("feed once more after the time zone moves the day forward, and not again on the way back", async () => {
    const { roomId, alice, bob } = await farm();
    const [a, b] = [await carrot(alice, roomId, 0), await carrot(alice, roomId, 1)];
    await alice.client.setTimeZone(roomId, "Etc/GMT+12");
    expect(await alice.client.feed(roomId, "sheep-1", a)).toBe("fed");
    // 26 hours ahead, so always a later day.
    await bob.client.setTimeZone(roomId, "Pacific/Kiritimati");
    await alice.see(roomId, (v) => v.tz === "Pacific/Kiritimati" && v.animals.some((x) => x.id === "sheep-1" && !x.fed));
    expect(await alice.client.feed(roomId, "sheep-1", b)).toBe("fed");
    await bob.client.setTimeZone(roomId, "Etc/GMT+12");
    await alice.see(roomId, (v) => v.tz === "Etc/GMT+12" && v.animals.some((x) => x.id === "sheep-1" && x.fed));
    expect(await bob.client.feed(roomId, "sheep-1", a)).toBe("done");
  });

  it("two who collect or feed at once: one lands, the other is told", async () => {
    const { roomId, alice, bob } = await farm();
    const [a, b] = [await carrot(alice, roomId, 0), await carrot(alice, roomId, 1)];
    expect((await Promise.all([alice.client.collect(roomId, "hen-1", 0), bob.client.collect(roomId, "hen-1", 0)])).sort()).toEqual(["collected", "gone"]);
    expect((await Promise.all([alice.client.feed(roomId, "sheep-1", a), bob.client.feed(roomId, "sheep-1", b)])).sort()).toEqual(["done", "fed"]);
    const v = await alice.see(roomId, (v) => v.pantry.length === 2);
    const left = v.pantry.find((x) => x.kind === "carrot")!.id;
    expect((await Promise.all([alice.client.feed(roomId, "sheep-2", left), bob.client.feed(roomId, "hen-1", left)])).sort()).toEqual(["fed", "gone"]);
  });

  it("collect only one more, from the Room's total, together with its item", async () => {
    const { roomId, alice, bob, mallory, room } = await farm();
    await grow(alice, roomId, 100);
    const item = (over: object = {}) => ({ kind: "egg", by: alice.uid, at: serverTimestamp(), from: "hen-1", ...over });
    const hen = (over: object = {}) => ({ n: 1, focus: 100, last: id("a"), ...over });
    const at = `pantry/${id("a")}`;
    for (const [why, changes] of Object.entries({
      "no item": { "farm/hen-1": hen() },
      "no animal": { [at]: item() },
      "two at once": { "farm/hen-1": hen({ n: 2 }), [at]: item() },
      "none at all": { "farm/hen-1": hen({ n: 0 }), [at]: item() },
      "an older total": { "farm/hen-1": hen({ focus: 0 }), [at]: item() },
      "a boost kept": { "farm/hen-1": hen({ boost: 20 }), [at]: item() },
      "a feeding made up": { "farm/hen-1": hen({ fedOn: "2026-05-04", fedBy: alice.uid }), [at]: item() },
      "another item": { "farm/hen-1": hen({ last: id("b") }), [at]: item() },
      "another animal's": { "farm/hen-1": hen(), [at]: item({ from: "hen-2" }) },
      "wool from a hen": { "farm/hen-1": hen(), [at]: item({ kind: "wool" }) },
      "as someone else": { "farm/hen-1": hen(), [at]: item({ by: bob.uid }) },
      "with a size": { "farm/hen-1": hen(), [at]: item({ size: 3 }) },
      "more in the record": { "farm/hen-1": hen({ gold: 1 }), [at]: item() },
      "an unknown animal": { "farm/dragon-1": hen(), [at]: item({ from: "dragon-1" }) },
    }))
      await expect(update(room, changes), why).rejects.toThrow(denied);
    await expect(update(ref(mallory.db, `rooms/${roomId}`), { "farm/hen-1": hen(), [at]: item({ by: mallory.uid }) })).rejects.toThrow(denied);
    await update(room, { "farm/hen-1": hen(), [at]: item() });
    // The item used up, the record can't make it again; nor be wiped or set back.
    await remove(ref(alice.db, `rooms/${roomId}/${at}`));
    await expect(set(ref(alice.db, `rooms/${roomId}/${at}`), item())).rejects.toThrow(denied);
    await expect(update(room, { "farm/hen-1": hen(), [at]: item() })).rejects.toThrow(denied);
    await expect(remove(ref(alice.db, `rooms/${roomId}/farm/hen-1`))).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `rooms/${roomId}/farm/hen-1/focus`), 0)).rejects.toThrow(denied);
    await update(room, { "farm/hen-1": hen({ n: 2, last: id("c") }), [`pantry/${id("c")}`]: item() });
  });

  it("eggs and milk go in the pot, and wool doesn't; wool pays the Merchant", async () => {
    const { roomId, alice, bob, room } = await farm();
    await grow(alice, roomId, 360);
    for (const animal of ["hen-1", "cow-1", "sheep-1"] as const) expect(await alice.client.collect(roomId, animal, 0)).toBe("collected");
    const { pantry } = await bob.see(roomId, (v) => v.pantry.length === 3);
    const of = (kind: string) => pantry.find((x) => x.kind === kind)!.id;
    await alice.client.startBreak(roomId, "cook");
    const dish = (a: string, b: string) => ({ [`pantry/${id("d")}`]: { kind: "dish-custard", by: alice.uid, at: serverTimestamp(), used1: a, used2: b }, [`pantry/${a}`]: null, [`pantry/${b}`]: null });
    await expect(update(room, dish(of("egg"), of("wool")))).rejects.toThrow(denied);
    await expect(update(room, dish(of("wool"), of("milk")))).rejects.toThrow(denied);
    await expect(alice.client.cook(roomId, [of("egg"), of("wool")])).rejects.toThrow("not an ingredient");
    expect(await alice.client.cook(roomId, [of("egg"), of("milk")])).toEqual({ result: "cooked", kind: "dish-custard", first: true });
    await update(room, { "decorations/desk-yarn": { at: serverTimestamp(), by: alice.uid, paid1: of("wool") }, [`pantry/${of("wool")}`]: null });
  });

  it("feed by using up a Pantry item, no more than 40, once for a day string", async () => {
    const { roomId, alice, bob, room } = await farm();
    const food = await carrot(alice, roomId), next = await carrot(alice, roomId, 1);
    const cow = (over: object = {}) => ({ n: 0, focus: 0, boost: 40, fedOn: "2026-05-04", fedBy: alice.uid, fedWith: food, ...over });
    const eaten = { [`pantry/${food}`]: null };
    for (const [why, changes] of Object.entries({
      "nothing eaten": { "farm/cow-1": cow() },
      "something that isn't there": { "farm/cow-1": cow({ fedWith: id("z") }) },
      "no item named": { "farm/cow-1": cow({ fedWith: null }), ...eaten },
      "too much": { "farm/cow-1": cow({ boost: 41 }), ...eaten },
      "nothing gained": { "farm/cow-1": cow({ boost: 0 }), ...eaten },
      "no day": { "farm/cow-1": cow({ fedOn: null }), ...eaten },
      "not a day": { "farm/cow-1": cow({ fedOn: "today" }), ...eaten },
      "as someone else": { "farm/cow-1": cow({ fedBy: bob.uid }), ...eaten },
      "a collecting too": { "farm/cow-1": cow({ n: 1 }), ...eaten },
      "a total set back": { "farm/cow-1": cow({ focus: -50 }), ...eaten },
      "an item it never gave": { "farm/cow-1": cow({ last: id("q") }), ...eaten },
    }))
      await expect(update(room, changes), why).rejects.toThrow(denied);
    await update(room, { "farm/cow-1": cow(), ...eaten });
    const more = { "farm/cow-1": cow({ boost: 60, fedWith: next }), [`pantry/${next}`]: null };
    await expect(update(room, more)).rejects.toThrow(denied);
    await expect(update(room, { ...more, "farm/cow-1": cow({ boost: 60, fedWith: next, fedOn: "2026-05-03" }) })).rejects.toThrow(denied);
    await update(room, { ...more, "farm/cow-1": cow({ boost: 60, fedWith: next, fedOn: "2026-05-05" }) });
  });
});
