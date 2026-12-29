// A Room exactly as `main` stores one (the `old-room` sandbox scene) opens on this code, and everything new works in it.
import { describe, expect, it } from "vitest";
import { plotSpot, PLOTS } from "../src/garden/layout";
import { fits } from "../src/merchant";
import { openScene, scenes } from "../src/sandbox/scenes";
import { increment } from "../src/store";
import { chatMessages, roomView, type RoomView } from "../src/view-model";
import { waitFor } from "./shared-people";

const HOUR = 60 * 60_000;

async function open() {
  const stage = await openScene(scenes.find((s) => s.name === "old-room")!);
  const { roomId, clock } = stage, { alice, bob } = stage.people;
  const see = (who: typeof alice) => waitFor(who.client, roomId, (s) => roomView(s, who.uid, clock.now()));
  return { stage, roomId, clock, alice, bob, see };
}
const of = (v: RoomView, who: { uid: string }) => v.members.find((m) => m.uid === who.uid)!;
/** What `main` kept, as raw data. */
const kept = async (who: Awaited<ReturnType<typeof open>>["alice"], roomId: string) =>
  Promise.all(["mugs", "bottles", "tower", "football", "chat", "focusLog", "focusTotal", "events", "timers", "radio"].map((k) => who.store.get(`rooms/${roomId}/${k}`)).concat(who.store.get(`pairChats/${roomId}`), who.store.get(`hop/${roomId}`)));

describe("a Room from before the Garden", () => {
  it("gives each Member a complete view before anything new is written", async () => {
    const { roomId, alice, bob, see } = await open();
    expect(await alice.store.get(`rooms/${roomId}/meta/tz`)).toBeNull();
    for (const who of [alice, bob]) {
      const v = await see(who);
      expect(Object.entries(v).filter(([k, x]) => x === undefined && !["light", "radio", "groupChat", "biggest", "festival"].includes(k))).toEqual([]);
      expect(v).toMatchObject({ name: "Old Room", theme: "office", tz: "UTC", day: "2026-03-04", focusTotal: 1234, pantry: [], letters: [], found: {}, decorations: {}, decorSpots: {}, deskDecor: {}, newFinds: [] });
      expect(v.plots).toEqual(Array(6).fill(undefined));
      expect(v.merchant.offers).toHaveLength(3);
      expect(v.members.map((m) => [m.name, m.where.scene, m.where.placed, m.dish])).toEqual([["Alice", "room", false, undefined], ["Bob", "room", false, undefined]]);
      expect(v.football).toMatchObject({ x: 60, y: 120 });
      expect(v.tower).toMatchObject({ seq: 4, best: 19, fell: false });
    }
    const [hers, his] = [await see(alice), await see(bob)];
    expect(of(hers, alice).mug).toMatchObject({ sips: 3, drink: "tea" });
    // A Mug with no level and a missing Water Bottle read as full.
    expect([of(hers, bob).mug.sips, of(hers, bob).bottle.sips]).toEqual([8, 5]);
    expect(of(hers, bob).timer).toMatchObject({ phase: "focus", focusMin: 50 });
    expect(of(hers, alice).workingOn).toBe("thesis");
    expect(hers.inbox).toMatchObject([{ kind: "heart", count: 1 }]);
    expect(hers.physical).toMatchObject([{ kind: "fill-mug", drink: "tea" }]);
    expect(his.inbox).toEqual([]);
    expect(chatMessages(hers.groupChat)[0].text).toBe("hello, room");
  });

  it("takes its first opener's time zone and leaves the old data as it was", async () => {
    const { roomId, alice, bob, see } = await open();
    const before = await kept(alice, roomId);
    for (const who of [alice, bob]) await who.client.connect(roomId, "phone").markActive();
    await alice.client.trimEvents(roomId);
    await alice.client.backfillFinds(roomId, (await see(alice)).pantry, {});
    expect(await kept(alice, roomId)).toEqual(before);
    expect((await see(bob)).tz).toBe(new Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect((await see(alice)).day).toMatch(/^2026-03-0[345]$/);
  });

  it("can use everything", async () => {
    const { roomId, clock, stage, alice, bob, see } = await open();
    for (const who of [alice, bob]) await who.client.connect(roomId, "desktop").markActive();
    await alice.store.set(`rooms/${roomId}/meta/tz`, "UTC");
    const raw = `rooms/${roomId}`;

    // What it already had.
    await alice.client.react(roomId, ["old-event-heart"], "thanks");
    await alice.client.sendAction(roomId, bob.uid, "kiss");
    await alice.client.sendPhysical(roomId, bob.uid, "fill-water");
    await alice.client.sip(roomId, "mug");
    await alice.client.sip(roomId, "bottle");
    await bob.client.sip(roomId, "mug");
    await alice.client.sendChat(roomId, "group", "still here");
    let v = await see(bob);
    expect([of(v, alice).mug.sips, of(v, alice).bottle.sips, of(v, bob).mug.sips]).toEqual([2, 1, 7]);
    expect(chatMessages(v.groupChat).map((m) => m.text)).toEqual(["hello, room", "still here"]);

    // Walking and the Garden.
    await alice.client.walkTo(roomId, { scene: "garden", ...plotSpot(PLOTS[0]) });
    expect(of(await see(bob), alice).where).toMatchObject({ scene: "garden", placed: true });
    expect(await alice.client.plant(roomId, 0, "carrot")).toBe("planted");
    const crop = (await see(alice)).plots[0]!;
    if (!crop.watered) expect(await alice.client.water(roomId, 0, crop.id)).toBe("watered");
    await alice.store.set(`${raw}/focusTotal`, increment(100));
    expect(await alice.client.harvest(roomId, 0, crop.id)).toBe("harvested");
    v = await see(bob);
    expect(v.pantry.map((x) => x.kind)).toEqual(["carrot"]);
    expect(v.found.carrot.by).toBe(alice.uid);

    // The Farm. Its animals grew up on the Focus the Room already had, and have something waiting.
    await alice.client.walkTo(roomId, { scene: "farm", x: 60, y: 112 });
    v = await see(bob);
    expect(of(v, alice).where).toMatchObject({ scene: "farm", placed: true });
    expect(v.animals.map((a) => [a.young, a.ready, a.n])).toEqual(Array(7).fill([false, true, 0]));
    expect(await alice.client.collect(roomId, "hen-1", 0)).toBe("collected");
    v = await see(bob);
    expect(v.pantry[0]).toMatchObject({ kind: "egg", by: alice.uid });
    expect(v.animals[0]).toMatchObject({ young: false, ready: false, n: 1, left: 100 });
    await alice.store.set(`${raw}/pantry/${v.pantry[0].id}`, null);

    // Fishing and cooking, on a Break.
    await alice.client.startBreak(roomId, "fish");
    const fish: string[] = [];
    for (const [kind, size] of [["minnow", 8], ["perch", 30]] as const) {
      await alice.client.setFishing(roomId, "wait");
      await alice.client.landed(roomId, kind, size);
      fish.push(alice.client.newItemId(roomId));
      expect(await alice.client.keepFish(roomId, fish.at(-1)!, kind, size)).toBe("kept");
    }
    expect((await see(bob)).biggest).toMatchObject({ kind: "perch", size: 30 });
    await alice.client.setBreakActivity(roomId, "cook");
    expect(await alice.client.cook(roomId, fish)).toMatchObject({ kind: "dish-skewers", first: true });
    const dish = (await see(alice)).pantry.find((x) => x.kind === "dish-skewers")!.id;
    expect(await alice.client.serve(roomId, bob.uid, dish)).toBe("served");
    await bob.client.bite(roomId);
    expect(of(await see(alice), bob).dish?.bites).toBe(2);

    // A Letter to someone with no zone of their own stored.
    const carrot = (await see(alice)).pantry[0].id;
    await alice.store.set(`${raw}/members/${bob.uid}/tz`, null);
    expect(await alice.client.sendLetter(roomId, bob.uid, "for you", carrot)).toBe("sent");
    const [letter] = (await see(bob)).letters;
    clock.advance(letter.opensAt - clock.now() + 1000);
    await stage.keepOnline();
    expect(await bob.client.readLetter(roomId, letter.id)).toMatchObject({ text: "for you", item: { kind: "carrot" } });

    // The Merchant (next visit), Decorations and a birthday.
    while (!(await see(alice)).merchant.here) clock.advance(24 * HOUR);
    await stage.keepOnline();
    const [offer] = (await see(alice)).merchant.offers;
    const paid: string[] = [];
    for (const want of offer.wants) {
      const kind = want === "crop" ? "carrot" : want === "flower" ? "sunflower" : want === "fish" ? "minnow" : want === "dish" ? "dish-skewers" : want;
      const id = alice.client.newItemId(roomId);
      await alice.store.set(`${raw}/pantry/${id}`, { kind, by: alice.uid, at: clock.now(), ...(want === "fish" ? { size: 8 } : {}) });
      paid.push(id);
    }
    v = await see(alice);
    expect(fits(offer.wants, v.pantry.filter((x) => paid.includes(x.id)))).toBe(true);
    expect(await alice.client.trade(roomId, offer.kind, paid)).toBe("traded");
    await alice.client.grantDecoration(roomId, "desk-duck");
    await alice.client.grantDecoration(roomId, "rug-daisy");
    await alice.client.placeDecorSpot(roomId, "rug-daisy", { scene: "room", x: 16, y: 96 });
    await bob.client.setDeskDecor(roomId, "desk-duck");
    await alice.client.setBirthday(roomId, (await see(alice)).day.slice(5));
    v = await see(bob);
    expect(Object.keys(v.decorations)).toContain(offer.kind);
    expect(v.decorSpots).toEqual({ "rug-daisy": { scene: "room", x: 16, y: 96 } });
    expect(v.deskDecor).toEqual({ [bob.uid]: "desk-duck" });
    expect(of(v, alice).isBirthday).toBe(true);

    // The minigames and the Room's own settings.
    await alice.client.startBreak(roomId, "radio");
    await alice.client.setRadio(roomId, 1);
    await alice.client.setBreakActivity(roomId, "football");
    await alice.client.kickFootball(roomId, 70, 110);
    await alice.client.setBreakActivity(roomId, "tower");
    await alice.client.writeTower(roomId, { layers: "7".repeat(17) + "41", seq: 5, best: 19 });
    await alice.client.startHop(roomId, 7);
    await alice.client.hopBest(roomId, 50);
    await alice.client.stopTimer(roomId);
    v = await see(bob);
    expect(v.radio?.track).toBe(1);
    expect(v.football).toMatchObject({ x: 70, y: 110 });
    expect(v.tower).toMatchObject({ seq: 5, best: 19 });
    expect(v.focusTotal).toBe(1334);
    expect(v.focusSpans[alice.uid].length).toBeGreaterThan(0);
  });
});
