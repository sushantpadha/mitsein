// One day for two, in memory: through the real Room client, asserting what each of them sees.
import { expect, it } from "vitest";
import { physicalSentence } from "../src/inbox";
import { roomView, type RoomView } from "../src/view-model";
import { advance, now, roomWith, type Person } from "./memory-people";
import { waitFor } from "./shared-people";

const MIN = 60_000;

it("two people play a whole day, and a Letter opens the next morning", async () => {
  // A Wednesday morning, set before the Room is made so that its weather is the same every run.
  advance(Date.parse("2026-03-04T08:00:00Z") - now());
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  const presences = people.map((p) => p.client.connect(roomId, "desktop"));
  /** Time passes; both are still here. */
  async function pass(minutes: number) {
    advance(minutes * MIN);
    for (const p of presences) await p.markActive();
  }
  await pass(0);
  await alice.store.set(`rooms/${roomId}/meta/tz`, "UTC");
  for (const p of people) await p.store.set(`rooms/${roomId}/members/${p.uid}/tz`, "UTC");
  const sees = (who: Person) => waitFor(who.client, roomId, (s) => roomView(s, who.uid, now()));
  const of = (v: RoomView, who: Person) => v.members.find((m) => m.uid === who.uid)!;
  const both = async (check: (v: RoomView, viewer: Person) => void) => {
    for (const who of people) check(await sees(who), who);
  };

  // Morning: two carrots go in, one each.
  expect(await alice.client.plant(roomId, 0, "carrot")).toBe("planted");
  expect(await alice.client.plant(roomId, 1, "carrot")).toBe("planted");
  await both((v) => {
    expect(v.weather).not.toBe("rain");
    expect(v.plots.slice(0, 2).map((p) => [p!.kind, p!.stage])).toEqual([["carrot", "seed"], ["carrot", "seed"]]);
  });

  // They Focus together: 30 minutes each makes 60 of the 100.
  for (const p of people) await p.client.setTimerLengths(roomId, 30, 5);
  await alice.client.startFocus(roomId);
  await bob.client.joinFocus(roomId, alice.uid);
  await both((v) => {
    expect(v.members.map((m) => [m.timer.phase, m.where.pose])).toEqual([["focus", "desk"], ["focus", "desk"]]);
    expect(of(v, bob).timer.joinedFocusOf).toBe(alice.uid);
  });
  await pass(30);
  for (const p of people) await p.client.stopTimer(roomId);
  await both((v) => {
    expect(v.focusTotal).toBe(60);
    expect(v.plots[0]).toMatchObject({ stage: "sprout", left: 40 });
  });

  // Bob waters both of Alice's, 30 minutes each; ten more minutes of Focus ripens them.
  for (const i of [0, 1]) expect(await bob.client.water(roomId, i, (await sees(bob)).plots[i]!.id)).toBe("watered");
  await both((v) => expect(v.plots[0]).toMatchObject({ left: 10, watered: "water" }));
  await alice.client.startFocus(roomId);
  await pass(10);
  await alice.client.stopTimer(roomId);
  await both((v) => expect(v.plots.slice(0, 2).map((p) => p!.stage)).toEqual(["ripe", "ripe"]));
  for (const i of [0, 1]) expect(await alice.client.harvest(roomId, i, (await sees(alice)).plots[i]!.id)).toBe("harvested");
  await both((v) => {
    expect(v.plots[0]).toBeUndefined();
    expect(v.pantry.map((x) => [x.kind, x.by])).toEqual([["carrot", alice.uid], ["carrot", alice.uid]]);
    expect(v.found.carrot.by).toBe(alice.uid);
  });

  // A Break at the Pond: Bob catches two and keeps them.
  await bob.client.startBreak(roomId, "fish");
  await bob.client.setFishing(roomId, "bite");
  expect(of(await sees(alice), bob)).toMatchObject({ fishing: { pose: "bite" }, where: { scene: "garden", pose: "fish" } });
  const fish: string[] = [];
  for (const [kind, size] of [["minnow", 8], ["perch", 31]] as const) {
    await bob.client.landed(roomId, kind, size);
    expect(of(await sees(alice), bob).fishing).toMatchObject({ pose: "catch", kind, size });
    fish.push(bob.client.newItemId(roomId));
    expect(await bob.client.keepFish(roomId, fish.at(-1)!, kind, size)).toBe("kept");
  }
  await both((v) => {
    expect(v.pantry.filter((x) => x.size).map((x) => [x.kind, x.size, x.by])).toEqual([["perch", 31, bob.uid], ["minnow", 8, bob.uid]]);
    expect(v.biggest).toMatchObject({ kind: "perch", size: 31, by: bob.uid });
  });

  // Bob cooks them at the Campfire.
  await bob.client.setBreakActivity(roomId, "cook");
  expect(of(await sees(alice), bob).where).toMatchObject({ scene: "garden", pose: "cook" });
  expect(await bob.client.cook(roomId, fish)).toEqual({ result: "cooked", kind: "dish-skewers", first: true });
  await both((v) => {
    expect(v.pantry.map((x) => x.kind).sort()).toEqual(["carrot", "carrot", "dish-skewers"]);
    expect(v.found["dish-skewers"].by).toBe(bob.uid);
  });

  // He serves Alice, who is back on a Focus, and she eats it.
  await bob.client.stopTimer(roomId);
  await alice.client.startFocus(roomId);
  const dish = (await sees(bob)).pantry.find((x) => x.kind === "dish-skewers")!.id;
  expect(await bob.client.serve(roomId, alice.uid, dish)).toBe("served");
  await both((v) => expect(of(v, alice).dish).toMatchObject({ kind: "dish-skewers", from: bob.uid, bites: 3 }));
  const [line] = (await sees(alice)).physical;
  expect(physicalSentence(line.fromName, line.kind, line.drink, line.dish)).toBe("Bob served you Fish skewers");
  expect((await sees(bob)).physical).toEqual([]);
  for (const left of [2, 1]) {
    await alice.client.bite(roomId);
    await both((v) => expect(of(v, alice).dish?.bites).toBe(left));
  }
  await alice.client.bite(roomId);
  await both((v) => expect(of(v, alice).dish).toBeUndefined());
  await alice.client.stopTimer(roomId);

  // Evening: Alice writes to Bob and tucks in a carrot.
  await pass(12 * 60);
  const carrot = (await sees(alice)).pantry[0].id;
  expect(await alice.client.sendLetter(roomId, bob.uid, "Thank you for lunch.", carrot)).toBe("sent");
  const coming = await sees(bob);
  expect(coming.letters).toMatchObject([{ fromName: "Alice", arrived: false, inbox: false }]);
  expect(new Date(coming.letters[0].opensAt).toISOString()).toBe("2026-03-05T06:00:00.000Z");
  expect(JSON.stringify(coming)).not.toContain("Thank you for lunch");
  const [letter] = coming.letters;
  expect(await bob.client.readLetter(roomId, letter.id)).toBe("early");
  await both((v) => expect(v.pantry).toHaveLength(1));
  expect((await sees(alice)).letters).toEqual([]);

  // Next morning.
  advance(letter.opensAt - now() - MIN);
  expect(await bob.client.readLetter(roomId, letter.id)).toBe("early");
  await pass(2);
  expect((await sees(bob)).letters).toMatchObject([{ arrived: true, read: false, inbox: true }]);
  expect(await bob.client.readLetter(roomId, letter.id)).toMatchObject({ text: "Thank you for lunch.", item: { kind: "carrot", by: alice.uid } });
  expect((await sees(bob)).letters).toMatchObject([{ read: true, inbox: false }]);
});
