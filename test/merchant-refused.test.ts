// Firebase shows a trade to its own maker before the server has answered, and takes it back if refused. The memory
// store doesn't, so it is wrapped here to do the same.
import { describe, expect, it } from "vitest";
import { dayOf, weekday } from "../src/calendar";
import type { MemoryStore } from "../src/memory-store";
import { gives } from "../src/merchant";
import type { Store } from "../src/store";
import { roomView } from "../src/view-model";
import { advance, now, signInAs, signInVia, type Person } from "./memory-people";
import { roomOf, waitFor } from "./shared-people";

const look = (who: Person, roomId: string) => waitFor(who.client, roomId, (s) => roomView(s, who.uid, now()));

describe("A trade refused after it showed here", () => {
  it("says someone got there first, and the items are still there", async () => {
    let other: (() => Promise<unknown>) | undefined;
    const likeFirebase = (store: MemoryStore): Store => ({
      ...store,
      async update(changes, expect) {
        const theirs = other;
        if (!theirs) return store.update(changes, expect);
        other = undefined;
        await theirs();
        const before = Object.fromEntries(await Promise.all(Object.keys(changes).map(async (p) => [p, await store.get(p)])));
        await store.update(changes);
        await new Promise((r) => setTimeout(r));
        await store.update(before);
        throw new Error("PERMISSION_DENIED");
      },
    });
    const { roomId, people } = await roomOf((name) => (name === "alice" ? signInVia(name, likeFirebase) : signInAs(name)), ["alice", "bob"]);
    const [alice, bob] = people;
    const { tz } = await look(alice, roomId);
    while (weekday(dayOf(now(), tz)) !== "wed") advance(24 * 60 * 60_000);
    // Enough of each year-round crop to pay the first ask twice.
    const stock = ["carrot", "tomato", "sunflower"].flatMap((kind) => Array<string>(6).fill(kind));
    for (const [i, kind] of stock.entries()) await alice.store.set(`rooms/${roomId}/pantry/item${String(i).padStart(16, "0")}`, { kind, by: alice.uid, at: now() });
    const [offer] = (await look(alice, roomId)).merchant.offers;
    const pick = (pantry: { id: string; kind: string }[]) => {
      const left = [...pantry];
      return offer.wants.map((want) => left.splice(left.findIndex((x) => gives(want, x)), 1)[0].id);
    };
    const before = (await look(alice, roomId)).pantry;
    const mine = pick(before), theirs = pick(before.filter((x) => !mine.includes(x.id)));
    other = () => bob.client.trade(roomId, offer.kind, theirs);
    expect(await alice.client.trade(roomId, offer.kind, mine)).toBe("sold");
    const after = await look(alice, roomId);
    expect(after.decorations[offer.kind].by).toBe(bob.uid);
    for (const id of mine) expect(after.pantry.map((x) => x.id)).toContain(id);
  });
});
