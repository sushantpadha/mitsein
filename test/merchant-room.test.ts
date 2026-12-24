import { describe, expect, it } from "vitest";
import { addDays, dayOf, weekday } from "../src/calendar";
import { crops } from "../src/content/crops";
import { gives, type Offer } from "../src/merchant";
import type { PantryItem } from "../src/garden/growth";
import { advance, now, roomWith, type Person } from "./memory-people";

const DAY = 24 * 60 * 60_000;

/** Alice and bob on a Wednesday, with six of every crop and four fish in the Pantry. */
async function market() {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  const { tz } = await alice.see(roomId, () => true);
  while (weekday(dayOf(now(), tz)) !== "wed") advance(DAY);
  let n = 0;
  const items = [...Object.keys(crops).flatMap((kind) => [0, 1, 2, 3, 4, 5].map(() => ({ kind }))), ...[30, 8, 82, 12].map((size) => ({ kind: "perch", size }))];
  for (const item of items) await alice.store.set(`rooms/${roomId}/pantry/item${String(n++).padStart(16, "0")}`, { ...item, by: alice.uid, at: now() });
  return { roomId, alice, bob, tz };
}

const view = (who: Person, roomId: string) => who.see(roomId, () => true);
/** Ids from the Pantry that pay for `offer`, leaving out `taken`. */
function payment(pantry: PantryItem[], offer: Offer, taken: string[] = []) {
  const left = pantry.filter((x) => !taken.includes(x.id));
  return offer.wants.map((want) => left.splice(left.findIndex((x) => gives(want, x)), 1)[0].id);
}

describe("trading with the Merchant", () => {
  it("shows both Members the same three offers, and takes the items for the piece", async () => {
    const { roomId, alice, bob } = await market();
    const a = await view(alice, roomId), b = await view(bob, roomId);
    expect(a.merchant).toEqual(b.merchant);
    const [offer, ...others] = a.merchant.offers;
    const ids = payment(a.pantry, offer);
    expect(await alice.client.trade(roomId, offer.kind, ids)).toBe("traded");
    const after = await bob.see(roomId, (v) => !!v.decorations[offer.kind]);
    expect(after.pantry).toHaveLength(a.pantry.length - ids.length);
    expect(after.pantry.some((x) => ids.includes(x.id))).toBe(false);
    expect(after.merchant.offers).toEqual([{ ...offer, owner: alice.uid }, ...others]);
  });

  it("two people taking one offer: one gets it and the other loses nothing", async () => {
    const { roomId, alice, bob } = await market();
    const v = await view(alice, roomId);
    const [offer] = v.merchant.offers;
    const mine = payment(v.pantry, offer), theirs = payment(v.pantry, offer, mine);
    const results = await Promise.all([alice.client.trade(roomId, offer.kind, mine), bob.client.trade(roomId, offer.kind, theirs)]);
    expect([...results].sort()).toEqual(["sold", "traded"]);
    const after = await alice.see(roomId, (v) => !!v.decorations[offer.kind]);
    expect(after.pantry).toHaveLength(v.pantry.length - offer.wants.length);
    const kept = results[0] === "traded" ? theirs : mine;
    for (const id of kept) expect(after.pantry.map((x) => x.id)).toContain(id);
    expect(after.decorations[offer.kind].by).toBe(results[0] === "traded" ? alice.uid : bob.uid);
  });

  it("makes something of wool, which it won't take for anything else", async () => {
    const { roomId, alice, bob } = await market();
    for (const id of ["a", "b"]) await bob.store.set(`rooms/${roomId}/pantry/${id.repeat(20)}`, { kind: "wool", by: bob.uid, at: now(), from: "sheep-1" });
    const v = await view(alice, roomId), { kind, wants } = v.merchant.wool!;
    const wool = v.pantry.filter((x) => x.kind === "wool").map((x) => x.id).slice(0, wants.length);
    expect(await alice.client.trade(roomId, v.merchant.offers[0].kind, wool)).toBe("unfit");
    expect(await alice.client.trade(roomId, kind, v.pantry.filter((x) => x.kind === "carrot").map((x) => x.id).slice(0, wants.length))).toBe("unfit");
    expect(await alice.client.trade(roomId, kind, wool)).toBe("traded");
    const after = await bob.see(roomId, (v) => !!v.decorations[kind]);
    expect(after.pantry.filter((x) => x.kind === "wool")).toHaveLength(2 - wants.length);
    expect(after.merchant).toEqual({ ...v.merchant, wool: { kind, wants, owner: alice.uid } });
    expect(await bob.client.trade(roomId, kind, ["b".repeat(20)])).toBe("sold");
  });

  it("an item used meanwhile: nothing is traded", async () => {
    const { roomId, alice, bob } = await market();
    const v = await view(alice, roomId);
    const offer = v.merchant.offers[0];
    const ids = payment(v.pantry, offer);
    await bob.client.consume(roomId, [ids[0]]);
    expect(await alice.client.trade(roomId, offer.kind, ids)).toBe("gone");
    const after = await view(alice, roomId);
    expect(after.decorations).toEqual({});
    expect(after.pantry).toHaveLength(v.pantry.length - 1);
  });

  it("two offers paid with one thing at once: one lands whole", async () => {
    const { roomId, alice, bob } = await market();
    // Bob uses the very things, for something else, as Alice trades them.
    const v = await view(alice, roomId);
    const [offer] = v.merchant.offers;
    const ids = payment(v.pantry, offer);
    const results = await Promise.all([alice.client.trade(roomId, offer.kind, ids), bob.client.consume(roomId, ids)]);
    const after = await view(alice, roomId);
    expect(results[0] === "traded").toBe(!results[1]);
    expect(!!after.decorations[offer.kind]).toBe(results[0] === "traded");
    expect(after.pantry).toHaveLength(v.pantry.length - ids.length);
  });

  it("takes only what is asked", async () => {
    const { roomId, alice } = await market();
    const v = await view(alice, roomId);
    const offer = v.merchant.offers[0];
    const ids = payment(v.pantry, offer);
    const leek = v.pantry.find((x) => x.kind === "leek")!.id;
    for (const bad of [[], [leek], [...ids, leek], Array(offer.wants.length + 1).fill(ids[0])]) expect(await alice.client.trade(roomId, offer.kind, bad), `${bad}`).toBe("unfit");
    expect((await view(alice, roomId)).pantry).toHaveLength(v.pantry.length);
  });

  it("is over once the visit is: next week brings new offers without the piece", async () => {
    const { roomId, alice, tz } = await market();
    const v = await view(alice, roomId);
    const offer = v.merchant.offers[0];
    await alice.client.trade(roomId, offer.kind, payment(v.pantry, offer));
    const wed = dayOf(now(), tz);
    advance(2 * DAY);
    const friday = await view(alice, roomId);
    expect(friday.merchant).toEqual({ here: false, next: addDays(wed, 7), offers: [] });
    expect(await alice.client.trade(roomId, v.merchant.offers[1].kind, payment(friday.pantry, v.merchant.offers[1]))).toBe("away");
    advance(5 * DAY);
    const next = await view(alice, roomId);
    expect(next.merchant.offers).toHaveLength(3);
    expect(next.merchant.offers.map((o) => o.kind)).not.toContain(offer.kind);
  });
});
