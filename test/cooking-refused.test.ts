// Firebase shows a write to its own writer before the server has answered, and takes it back if refused. The memory
// store doesn't, so it is wrapped here to do the same.
import { describe, expect, it } from "vitest";
import { prune } from "../src/garden/cooking";
import type { MemoryStore } from "../src/memory-store";
import type { Store } from "../src/store";
import { roomView, type RoomView } from "../src/view-model";
import { advance, now, signInAs, signInVia, type Person } from "./memory-people";
import { roomOf, waitFor } from "./shared-people";

const look = (who: Person, roomId: string) => waitFor(who.client, roomId, (s) => roomView(s, who.uid, now()));

/** Alice, whose next `update` after `lose(other)` lets `other` land first and is then refused; and Bob. */
async function race() {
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
  /** Each view Alice gets, and the finds she would take as news in it, as the Room screen does. */
  const seen: { view: RoomView; news: string[] }[] = [];
  alice.client.subscribe(roomId, (s) => {
    const view = roomView(s, alice.uid, now());
    seen.push({ view, news: view.newFinds.filter((f) => !alice.client.findPending(roomId, f.kind)).map((f) => f.kind) });
  });
  return { roomId, alice, bob, seen, lose: (theirs: () => Promise<unknown>) => void (other = theirs) };
}

async function put(who: Person, roomId: string, kind: string) {
  const id = who.client.newItemId(roomId);
  await who.store.set(`rooms/${roomId}/pantry/${id}`, { kind, by: who.uid, at: who.client.now() });
  advance(1);
  return id;
}

describe("A write refused after it showed here", () => {
  it("leaves the picks that still exist, and celebrates no Dish", async () => {
    const { roomId, alice, bob, seen, lose } = await race();
    const shared = await put(alice, roomId, "carrot"), mine = await put(alice, roomId, "tomato"), his = await put(bob, roomId, "leek");
    const chosen = new Set([shared, mine]);
    lose(() => bob.client.cook(roomId, [shared, his]));
    let busy = true;
    const stop = alice.client.subscribe(roomId, (s) => prune(chosen, roomView(s, alice.uid, now()).pantry, busy));
    expect(await alice.client.cook(roomId, [...chosen])).toEqual({ result: "gone" });
    busy = false;
    prune(chosen, (await look(alice, roomId)).pantry, busy);
    stop();
    expect([...chosen]).toEqual([mine]);
    // It did show her the Dish for a moment.
    expect(seen.some((s) => s.view.found["dish-garden-soup"])).toBe(true);
    expect(seen.flatMap((s) => s.news)).not.toContain("dish-garden-soup");
  });

  it("celebrates a catch only as the one who got there first", async () => {
    const { roomId, alice, bob, seen, lose } = await race();
    lose(() => bob.client.foundUpdate(roomId, "pike", 90));
    expect(await alice.client.foundUpdate(roomId, "pike", 60)).toEqual({ first: false, biggest: false });
    const last = await look(alice, roomId);
    expect(last.found.pike.by).toBe(bob.uid);
    for (const s of seen) if (s.news.includes("pike")) expect(s.view.found.pike.by).toBe(bob.uid);
    expect(alice.client.findPending(roomId, "pike")).toBe(false);
  });
});
