import { describe, expect, it } from "vitest";
import { physicalSentence } from "../src/inbox";
import type { MemoryStore } from "../src/memory-store";
import type { Store } from "../src/store";
import { roomView, type RoomView } from "../src/view-model";
import { advance, now, roomWith, signInAs, signInVia, type Person } from "./memory-people";
import { roomOf, waitFor } from "./shared-people";

const look = (who: Person, roomId: string) => waitFor(who.client, roomId, (s) => roomView(s, who.uid, now()));
const member = (v: RoomView, who: Person) => v.members.find((m) => m.uid === who.uid)!;

/** A cooked Dish in the Pantry; returns its item id. */
async function cook(who: Person, roomId: string, kinds: [string, string] = ["minnow", "perch"]) {
  const ids: string[] = [];
  for (const kind of kinds) {
    const id = who.client.newItemId(roomId);
    await who.client.keepFish(roomId, id, kind, 20);
    ids.push(id);
  }
  await who.client.cook(roomId, ids);
  advance(1);
  return (await look(who, roomId)).pantry.find((x) => x.kind.startsWith("dish-"))!.id;
}

async function online(roomId: string, p: Person) {
  const presence = p.client.connect(roomId, "desktop");
  await presence.markActive();
  return presence;
}

describe("Serving a Dish", () => {
  for (const presence of ["online", "away", "offline"] as const)
    it(`puts it on the Desk and in the Inbox of someone ${presence}`, async () => {
      const { roomId, people } = await roomWith("alice", "bob");
      const [alice, bob] = people;
      await online(roomId, alice);
      if (presence !== "offline") await online(roomId, bob);
      if (presence === "away") await bob.client.setManualAway(roomId, true);
      const dish = await cook(alice, roomId);
      expect(member(await look(alice, roomId), bob).presence).toBe(presence);
      expect(await alice.client.serve(roomId, bob.uid, dish)).toBe("served");
      for (const who of [alice, bob]) {
        const v = await look(who, roomId);
        expect(member(v, bob).dish).toMatchObject({ kind: "dish-skewers", bites: 3, from: alice.uid });
        expect(v.pantry).toEqual([]);
      }
      const [line] = (await look(bob, roomId)).physical;
      expect(line).toMatchObject({ fromName: "Alice", kind: "serve", count: 1 });
      expect(physicalSentence(line.fromName, line.kind, line.drink, line.dish)).toBe("Alice served you Fish skewers");
      expect((await look(alice, roomId)).physical).toEqual([]);
    });

  it("works during a Focus, on either side", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const dish = await cook(alice, roomId);
    await alice.client.startFocus(roomId);
    await bob.client.startFocus(roomId);
    expect(await alice.client.serve(roomId, bob.uid, dish)).toBe("served");
    expect(member(await look(bob, roomId), bob).dish?.bites).toBe(3);
  });

  it("to myself puts it on my Desk with no Inbox line", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const dish = await cook(alice, roomId);
    expect(await alice.client.serve(roomId, alice.uid, dish)).toBe("served");
    const v = await look(alice, roomId);
    expect(member(v, alice).dish?.from).toBe(alice.uid);
    expect(v.physical).toEqual([]);
    expect(v.events).toEqual([]);
    expect(member(await look(bob, roomId), alice).dish?.kind).toBe("dish-skewers");
  });

  it("is eaten in three bites by its owner, and then the Desk is free", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.serve(roomId, bob.uid, await cook(alice, roomId));
    const next = await cook(alice, roomId, ["carp", "trout"]);
    // Someone else's bite is of their own Desk, which has nothing.
    await alice.client.bite(roomId);
    expect(member(await look(alice, roomId), bob).dish?.bites).toBe(3);
    for (const left of [2, 1]) {
      await bob.client.bite(roomId);
      expect(member(await look(alice, roomId), bob).dish?.bites).toBe(left);
      expect(await alice.client.serve(roomId, bob.uid, next)).toBe("taken");
    }
    await bob.client.bite(roomId);
    expect(member(await look(alice, roomId), bob).dish).toBeUndefined();
    expect((await look(alice, roomId)).pantry.map((x) => x.id)).toEqual([next]);
    expect(await alice.client.serve(roomId, bob.uid, next)).toBe("served");
  });

  it("leaves the Pantry once when two serve the same Dish", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "cara");
    const [alice, bob, cara] = people;
    const dish = await cook(alice, roomId);
    const results = await Promise.all([alice.client.serve(roomId, cara.uid, dish), bob.client.serve(roomId, alice.uid, dish)]);
    expect(results.sort()).toEqual(["gone", "served"]);
    const v = await look(cara, roomId);
    expect(v.members.filter((m) => m.dish)).toHaveLength(1);
    expect(v.pantry).toEqual([]);
    expect(v.events.filter((e) => e.kind === "serve")).toHaveLength(1);
  });

  it("takes one of two Dishes served to one Desk, and keeps the other", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "cara");
    const [alice, bob, cara] = people;
    const one = await cook(alice, roomId), two = await cook(bob, roomId, ["carp", "trout"]);
    const results = await Promise.all([alice.client.serve(roomId, cara.uid, one), bob.client.serve(roomId, cara.uid, two)]);
    expect(results.sort()).toEqual(["served", "taken"]);
    const v = await look(cara, roomId);
    expect(v.pantry).toHaveLength(1);
    expect(v.pantry[0].id).not.toBe(member(v, cara).dish!.id);
    expect(v.physical).toHaveLength(1);
  });

  it("goes with a Member who leaves", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.serve(roomId, bob.uid, await cook(alice, roomId));
    await bob.client.leaveRoom(roomId);
    expect(await alice.store.get(`rooms/${roomId}/dishes`)).toBeNull();
  });

  it("keeps the Dish in the Pantry and tells nobody when the write is refused after it showed here", async () => {
    let refuse = false;
    // Firebase shows a write to its own writer first, and takes it back if refused.
    const likeFirebase = (store: MemoryStore): Store => ({
      ...store,
      async update(changes, expect) {
        if (!refuse) return store.update(changes, expect);
        refuse = false;
        const before = Object.fromEntries(await Promise.all(Object.keys(changes).map(async (p) => [p, await store.get(p)])));
        await store.update(changes);
        await store.update({ ...before, [Object.keys(changes).find((p) => p.includes("/dishes/"))!]: { id: "x", kind: "dish-leek-pie", from: "uid-bob", at: 1, bites: 3 } });
        throw new Error("PERMISSION_DENIED");
      },
    });
    const { roomId, people } = await roomOf((name) => (name === "alice" ? signInVia(name, likeFirebase) : signInAs(name)), ["alice", "bob"]);
    const [alice, bob] = people;
    const dish = await cook(alice, roomId);
    refuse = true;
    expect(await alice.client.serve(roomId, bob.uid, dish)).toBe("taken");
    expect((await look(alice, roomId)).pantry.map((x) => x.id)).toEqual([dish]);
    expect((await look(bob, roomId)).physical).toEqual([]);
  });
});
